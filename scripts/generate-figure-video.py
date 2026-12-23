# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93"]
# ///
"""Generate one approved #48 figure. Requires FFmpeg with libx264 and ffprobe.

Place the unpadded start.png and motion.txt in /tmp/motion-48/<figure>-<style>/.
The end plate comes from public/sketches/<style>/<figure>.webp. Example:

s FAL_API_KEY -- uv run scripts/generate-figure-video.py submit --figure odysseus --style ink

quote uploads the drawings but does not submit. submit always obtains a fresh quote.
resume polls an existing receipt. finish runs offline. Neither submits a new job.
If ink crosses a crop edge, run finish with --bleed 0.2 and inspect the new proof.
A value of 1 retains the entire white border until the last second.
Never remove a reservation. If the response was lost, reconcile it with fal manually.
Only use --take 2 or higher for a separately approved creative retry after review.
The illustrator reviews take-N.mp4 and its contact/proof sheets before publication.
"""

import argparse
import fcntl
import hashlib
import json
import os
import subprocess
import time
from contextlib import contextmanager
from decimal import Decimal
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import cv2
import numpy as np

WORK = Path("/tmp/motion-48")
# Keep a second copy of the spend guard across /tmp cleanup and reboots.
STATE = Path.home() / ".local/share/Andrews-Portfolio/motion-48"
ART = Path(__file__).resolve().parents[1] / "public/sketches"
FIGURES = ("icarus", "odysseus", "prometheus", "sisyphus")
STYLES = ("ink", "fineliner", "atlas", "wash", "contour")
ENDPOINT = "fal-ai/kling-video/v3/pro/image-to-video"
QUEUE = "https://queue.fal.run/"
ESTIMATE = "https://api.fal.ai/v1/models/pricing/estimate"
UPLOAD = "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3"
CAP = Decimal("7.80")
MAX_PRICE = Decimal("0.336")
LIMIT = 600 * 1024


class Stop(Exception):
    """Safe diagnostic. Never include request data, credentials or media URLs."""


class BillingStop(Stop):
    pass


def private(path):
    path.mkdir(exist_ok=True, parents=True, mode=0o700)
    if path.is_symlink() or path.stat().st_uid != os.getuid() or path.stat().st_mode & 0o077:
        raise Stop(f"Expected a private directory owned by you: {path}")


def atomic(path, data):
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)
    fd = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def record(path, value):
    atomic(path, (json.dumps(value, indent=2) + "\n").encode())


def save(ledger):
    record(STATE / "ledger.json", ledger)
    record(WORK / "ledger.json", ledger)


@contextmanager
def locked():
    # Never lock ledger.json itself: os.replace changes its inode.
    private(STATE)
    with (STATE / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        disk, local = STATE / "ledger.json", WORK / "ledger.json"
        if not disk.exists() and not local.exists() and not any(WORK.glob("*/take-*")):
            save({"cap_usd": str(CAP), "reserved_usd": "0", "halt": None, "takes": {}})
        if not disk.exists() or not local.exists() or disk.read_bytes() != local.read_bytes():
            raise Stop("Missing or inconsistent spend ledger. Reconcile before submitting.")
        ledger = json.loads(local.read_bytes())
        costs = [Decimal(t["usd"]) for t in ledger["takes"].values()]
        if (
            any(not 0 < cost <= MAX_PRICE for cost in costs)
            or sum(costs) != Decimal(ledger["reserved_usd"])
            or ledger["cap_usd"] != str(CAP)
        ):
            raise Stop("Invalid spend ledger. Reconcile before submitting.")
        try:
            yield ledger
        except BillingStop as error:
            ledger["halt"] = str(error)
            save(ledger)
            raise


def check_slot(ledger, prefix, style, take):
    if ledger["halt"]:
        raise Stop(ledger["halt"])
    slug = prefix.parent.name
    if slug == "icarus-ink":
        raise Stop("The approved pilot is not a sprint take.")
    if str(prefix.relative_to(WORK)) in ledger["takes"] or any(prefix.parent.glob(prefix.name + "[.-]*")):
        raise Stop("Already reserved. Use resume, not submit.")
    if take > 1:
        previous = prefix.with_name(f"take-{take - 1}")
        if (
            not previous.with_suffix(".mp4").exists()
            or str(previous.relative_to(WORK)) not in ledger["takes"]
        ):
            raise Stop("Finish and review the previous take first.")
        if sum(not slot.endswith("/take-1") for slot in ledger["takes"]) >= 4:
            raise Stop("All four creative retries are reserved.")
    for earlier in STYLES[: STYLES.index(style)]:
        for figure in FIGURES:
            name = f"{figure}-{earlier}"
            if name != "icarus-ink" and not (WORK / name / "take-1.mp4").is_file():
                raise Stop(f"Finish the earlier wave first: {name}")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


http = build_opener(NoRedirect)


def check_balance(data):
    text = str(data).lower()
    if (
        ("insufficient" in text and any(word in text for word in ("balance", "credit", "fund")))
        or "out of balance" in text
        or "exhausted balance" in text
    ):
        raise BillingStop("Insufficient fal balance. Submissions halted.")


def request(req, limit=2**20):
    try:
        with http.open(req, timeout=120) as response:
            data = response.read(limit + 1)
    except HTTPError as exc:
        if exc.code in (402, 403):
            raise BillingStop(f"HTTP {exc.code}. Submissions halted.") from None
        check_balance(exc.read(65536))
        raise Stop(f"HTTP {exc.code}. Check receipts. Never repeat an uncertain submission.") from None
    if len(data) > limit:
        raise Stop("Response exceeds the size limit")
    return data


def api(url, key, payload=None):
    if not (url in (ESTIMATE, UPLOAD) or url.startswith(QUEUE)):
        raise Stop("Unexpected fal origin")
    headers = {"Authorization": f"Key {key}", "Content-Type": "application/json", "X-Fal-No-Retry": "1"}
    if url == UPLOAD:
        headers["X-Fal-Object-Lifecycle-Preference"] = '{"expiration_duration_seconds":86400}'
    data = json.dumps(payload).encode() if payload is not None else None
    response = request(Request(url, data, headers))
    check_balance(response)
    return json.loads(response, parse_float=Decimal)


def media_url(url):
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if parsed.scheme != "https" or not (host == "fal.media" or host.endswith(".fal.media")):
        raise Stop("Unexpected media origin")
    return url


def upload(name, image, key):
    ok, png = cv2.imencode(".png", image)
    if not ok:
        raise Stop("PNG conversion failed")
    ticket = api(UPLOAD, key, {"file_name": name, "content_type": "image/png"})
    request(
        Request(media_url(ticket["upload_url"]), png.tobytes(), {"Content-Type": "image/png"}, method="PUT")
    )
    return media_url(ticket["file_url"])


def load(path):
    data = path.read_bytes()
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None or img.dtype != np.uint8:
        raise Stop(f"Invalid drawing: {path}")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    if img.shape[2] != 3:
        raise Stop(f"Flatten transparency onto white paper: {path}")
    return img, hashlib.sha256(data).hexdigest()


def dimensions(plate, width=640):
    h, w = plate.shape[:2]
    if h != w and 2 * h != 3 * w:
        raise Stop("Expected square or 2:3 art")
    return width, width * h // w


def pad(img):
    # Normalise the canvas before adding exactly 3/32 on each side, even for odd plates.
    w, h = dimensions(img, 1024)
    bx, by = 3 * w // 32, 3 * h // 32
    drawing = cv2.resize(img, (w, h), interpolation=cv2.INTER_LANCZOS4)
    return cv2.copyMakeBorder(drawing, by, by, bx, bx, cv2.BORDER_CONSTANT, value=(255,) * 3)


def submit(key, prefix, style, take, plate, end_hash, quote_only):
    start, start_hash = load(prefix.parent / "start.png")
    prompt = (prefix.parent / "motion.txt").read_text().strip()
    if not prompt or dimensions(start) != dimensions(plate):
        raise Stop("Check the prompt and start plate aspect ratio")
    # Serialize quote, reservation and POST. Polling and encoding run outside the lock.
    with locked() as ledger:
        check_slot(ledger, prefix, style, take)
        payload = {
            "duration": "3",
            "generate_audio": False,
            "prompt": prompt,
            "start_image_url": upload("start.png", pad(start), key),
            "end_image_url": upload("end.png", pad(plate), key),
        }
        quote = api(ESTIMATE, key, {"items": [{"endpoint_id": ENDPOINT, "input": payload}]})
        if (quote.get("currency"), quote.get("status"), quote.get("confidence")) != (
            "USD",
            "complete",
            "exact",
        ):
            raise Stop("No exact USD quote. No submission.")
        cost = Decimal(quote["cost_subtotal"])
        if not 0 < cost <= MAX_PRICE:
            raise Stop("Price outside the approved range. No submission.")
        total = Decimal(ledger["reserved_usd"]) + cost
        print(f"{prefix}: USD {cost:f} quoted", flush=True)
        if total > CAP:
            raise BillingStop("USD 7.80 sprint cap would be exceeded. Submissions halted.")
        if quote_only:
            return
        receipt = {
            "usd": str(cost),
            "model": ENDPOINT,
            "start": start_hash,
            "end": end_hash,
            "prompt": hashlib.sha256(prompt.encode()).hexdigest(),
        }
        ledger["takes"][str(prefix.relative_to(WORK))] = receipt
        ledger["reserved_usd"] = str(total)
        save(ledger)  # Never release an ambiguous charge, even after a timeout or crash.
        record(prefix.with_suffix(".reserved"), receipt)
        job = api(QUEUE + ENDPOINT, key, payload)
        record(prefix.with_suffix(".json"), {k: job[k] for k in ("request_id", "status_url", "response_url")})
        print(f"Submitted. Sprint reserved: USD {total:f} / {CAP}", flush=True)


def download(key, prefix, raw):
    if raw.is_file():
        return
    if not prefix.with_suffix(".json").exists():
        raise Stop("No queue receipt. Check the fal dashboard. Do not resubmit.")
    job = json.loads(prefix.with_suffix(".json").read_bytes())
    deadline = time.monotonic() + 20 * 60
    previous = None
    try:
        while time.monotonic() < deadline:
            status = api(job["status_url"], key)["status"]
            if status == "COMPLETED":
                break
            if status not in ("IN_QUEUE", "IN_PROGRESS"):
                raise Stop("Unexpected queue state. Check the dashboard.")
            if status != previous:
                print(status, flush=True)
                previous = status
            time.sleep(5)
        else:
            raise Stop("Still pending. Use resume, not submit.")
        url = media_url(api(job["response_url"], key)["video"]["url"])
        data = request(Request(url), 100 * 1024**2)
        if data[4:8] != b"ftyp":
            raise Stop("Not a supported MP4 download")
        atomic(raw, data)
        print(f"Raw: {raw}", flush=True)
    except BillingStop as error:
        with locked() as ledger:
            ledger["halt"] = str(error)
            save(ledger)
        raise


def probe(path):
    return json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_streams", "-of", "json", path]
        )
    )["streams"]


def decode(path, w, h):
    data = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-protocol_whitelist",
            "file",
            "-i",
            path,
            "-map",
            "0:v:0",
            "-frames:v",
            "100",
            "-an",
            "-pix_fmt",
            "bgr24",
            "-fps_mode",
            "passthrough",
            "-f",
            "rawvideo",
            "pipe:1",
        ]
    )
    return np.frombuffer(data, np.uint8).reshape(-1, h, w, 3)


def clean(frame, colour):
    if not colour:
        frame = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    bg = np.median(np.concatenate([f.ravel() for f in (frame[:8], frame[-8:], frame[:, :8], frame[:, -8:])]))
    if bg < 239:
        raise Stop("Dark paper. Inspect the raw take.")
    lut = np.rint(np.interp(np.arange(256), [0, 219, bg - 1, 255], [0, 219, 255, 255])).astype(np.uint8)
    a = cv2.LUT(frame, lut)
    blank = cv2.erode(a.min(axis=2) if colour else a, np.ones((7, 7), np.uint8)) > 247
    a[blank] = 255
    a = cv2.addWeighted(a, 1.13, cv2.GaussianBlur(a, (5, 5), 0.95), -0.13, 0)
    return a if colour else cv2.cvtColor(a, cv2.COLOR_GRAY2BGR)


def prepare(raw, plate, colour, bleed):
    video = next(s for s in probe(raw) if s["codec_type"] == "video")
    w, h = video["width"], video["height"]
    width, height = dimensions(plate)
    if abs(w / h - width / height) > 0.012 or max(w, h) > 2048 or not 2.5 <= float(video["duration"]) <= 3.5:
        raise Stop("Unexpected source framing or timing")
    # Inverse sample at pixel centres. Rounding the bleed to integer pixels shifts the landing.
    cw, ch = dimensions(plate, 1024)
    source = decode(raw, w, h)
    if not 60 <= len(source) <= 96:
        raise Stop("Unexpected source frame count")

    def crop(frame, t):
        # For an excursion into the bleed, ease back to the exact crop over the last second.
        u = max(0, 3 * t - 2)
        scale = (16 + 3 * bleed * (1 - u * u * (3 - 2 * u))) / 19
        sx, sy = w * scale / cw, h * scale / ch
        matrix = np.array(
            [[sx, 0, (w - 1 - (cw - 1) * sx) / 2], [0, sy, (h - 1 - (ch - 1) * sy) / 2]], np.float32
        )
        art = cv2.warpAffine(frame, matrix, (cw, ch), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP)
        return clean(cv2.resize(art, (width, height), interpolation=cv2.INTER_AREA), colour)

    frames = [crop(f, i / (len(source) - 1)) for i, f in enumerate(source)]
    del source
    ref = cv2.resize(
        plate, (width, height), interpolation=cv2.INTER_AREA if len(plate) >= height else cv2.INTER_LANCZOS4
    )
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    grid = np.dstack(np.meshgrid(np.arange(width), np.arange(height))).astype(np.float32)

    def tween(a, b, t):
        if t < 0.001:
            return a
        if t > 0.999:
            return b
        ga, gb = (cv2.cvtColor(g, cv2.COLOR_BGR2GRAY) for g in (a, b))
        left = cv2.remap(a, grid - flow.calc(ga, gb, None) * t, None, cv2.INTER_CUBIC, borderValue=(255,) * 3)
        right = cv2.remap(
            b, grid - flow.calc(gb, ga, None) * (1 - t), None, cv2.INTER_CUBIC, borderValue=(255,) * 3
        )
        return cv2.addWeighted(left, 1 - t, right, t, 0)

    # Retain the first two seconds at source cadence. Ease to the exact WebP, not a generated still.
    frames[-1] = ref
    output = []
    for i in range(69):
        u = max(0, (i - 48) / 21)
        t = (i + 3 * u * u * (3 - 2 * u)) * (len(frames) - 1) / 72
        j = int(t)
        pose = tween(frames[j], frames[j + 1], t - j)
        if i > 63:
            a = (i - 63) / 6
            pose = tween(pose, ref, a * a * (3 - 2 * a))
        output.append(pose)
    result = np.stack(output + [ref] * 3)
    for y in (slice(0, 24), slice(-24, None)):
        for x in (slice(0, 24), slice(-24, None)):
            if result[:, y, x].min() < 220:
                raise Stop("Ink at corner. Review framing and use finish --bleed locally.")
            result[:, y, x] = 255
    return result


def encode(frames, crf, target, fps=24):
    count, h, w = frames.shape[:3]
    # Explicit studio-range I420 keeps white at (235,128,128) on all FFmpeg builds.
    yuv = np.stack([cv2.cvtColor(frame, cv2.COLOR_BGR2YUV_I420) for frame in frames])
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "yuv420p",
            "-s",
            f"{w}x{h}",
            "-framerate",
            str(fps),
            "-i",
            "pipe:0",
            "-an",
            "-vf",
            "setsar=1",
            "-c:v",
            "libx264",
            "-threads",
            "4",
            "-preset",
            "slow",
            "-crf",
            str(crf),
            "-pix_fmt",
            "yuv420p",
            "-force_key_frames",
            f"expr:eq(n,{count - 3})",
            "-x264-params",
            f"zones={count - 3},{count - 1},q=15",
            "-color_range",
            "tv",
            "-movflags",
            "+faststart",
            target,
        ],
        input=yuv.tobytes(),
        check=True,
    )


def verify(path, frames, fps=24):
    count, h, w = frames.shape[:3]
    (video,) = probe(path)
    data = path.read_bytes()
    if (
        video["codec_name"] != "h264"
        or video["pix_fmt"] != "yuv420p"
        or video["sample_aspect_ratio"] != "1:1"
        or (video["width"], video["height"]) != (w, h)
        or w != 640
        or abs(float(video["duration"]) - count / fps) > 1e-3
        or not 0 < data.find(b"moov") < data.find(b"mdat")
        or len(data) > LIMIT
    ):
        raise Stop("Invalid MP4 structure or size")
    actual = decode(path, w, h)
    if len(actual) != count:
        raise Stop("Dropped frames")
    corners = np.r_[0:8, -8:0]
    minimum = actual[:, corners[:, None], corners].min()
    error = cv2.absdiff(actual[-1], frames[-1]).mean()
    print(f"{count} frames, {w}x{h}, RGB corner minimum {minimum}, landing MAE {error:.3f}/255", flush=True)
    if minimum == 255 and error <= 3:
        edges = (actual[:, :2], actual[:, -2:], actual[:, :, :2], actual[:, :, -2:])
        if any(edge.min() < 180 for edge in edges):
            print("Ink at crop edge. Review framing and use finish --bleed locally.")
        return actual
    return None


def sheets(prefix, actual, ref):
    def small(frame):
        return cv2.resize(frame, dimensions(frame, 240), interpolation=cv2.INTER_AREA)

    last = len(actual) - 1
    tiles = [small(actual[i]) for i in np.linspace(0, last, 12, dtype=int)]
    contact = np.vstack([np.hstack(tiles[:6]), np.hstack(tiles[6:])])
    poses = np.hstack([small(actual[i]) for i in (0, last // 3, 2 * last // 3, last - 4, last)] + [small(ref)]).astype(np.float32) / 255
    light = poses * [215, 230, 237]
    dark = 255 - poses * [217, 218, 218]
    proof = np.rint(np.vstack([light, dark])).astype(np.uint8)
    for label, img in (("contact", contact), ("proof", proof)):
        if not cv2.imwrite(str(prefix.with_name(f"{prefix.name}-{label}.png")), img):
            raise Stop("Failed to write proof")


def finish(prefix, raw, plate, style, bleed=0):
    frames = prepare(raw, plate, style in ("atlas", "wash"), bleed)
    with TemporaryDirectory(dir=prefix.parent) as folder:
        candidate = Path(folder) / "candidate.mp4"
        for crf in (19, 22, 25, 27, 29, 31, 33):
            encode(frames, crf, candidate)
            size = candidate.stat().st_size
            print(f"CRF {crf}: {size} bytes", flush=True)
            if size <= LIMIT:
                actual = verify(candidate, frames)
                if actual is not None:
                    sheets(prefix, actual, frames[-1])
                    candidate.replace(prefix.with_suffix(".mp4"))
                    return
    raise Stop("No encode passed. Inspect the raw take; do not resubmit.")


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("action", choices=("quote", "submit", "resume", "finish"))
    parser.add_argument("--figure", choices=FIGURES, required=True)
    parser.add_argument("--style", choices=STYLES, required=True)
    parser.add_argument("--take", type=int, choices=range(1, 6), default=1)
    parser.add_argument(
        "--bleed",
        type=float,
        default=0,
        help="Local finish only: retain 0–1 of the overscan until the final second",
    )
    args = parser.parse_args()
    if not 0 <= args.bleed <= 1 or (args.bleed and args.action != "finish"):
        parser.error("Use --bleed between 0 and 1 with finish only")
    key = os.environ.pop("FAL_API_KEY", None)
    if args.action != "finish" and not key:
        parser.error("Use s FAL_API_KEY -- uv run scripts/generate-figure-video.py ...")
    os.umask(0o077)
    cv2.setNumThreads(3)
    folder = WORK / f"{args.figure}-{args.style}"
    private(WORK)
    private(folder)
    prefix = folder / f"take-{args.take}"
    raw = folder / f"take-{args.take}-raw.mp4"
    plate, end_hash = load(ART / args.style / f"{args.figure}.webp")
    if args.action in ("quote", "submit"):
        submit(key, prefix, args.style, args.take, plate, end_hash, args.action == "quote")
        if args.action == "quote":
            return
    receipt = prefix.with_suffix(".reserved")
    if receipt.exists() and json.loads(receipt.read_bytes())["end"] != end_hash:
        raise Stop("End plate changed since submission. Reconcile before finishing.")
    if args.action == "resume" and prefix.with_suffix(".mp4").exists():
        print(f"Already finished: {prefix}.mp4. Use finish for local adjustments.")
        return
    if args.action != "finish":
        download(key, prefix, raw)
    finish(prefix, raw, plate, args.style, args.bleed)
    print(f"Ready for review: {prefix}.mp4")


if __name__ == "__main__":
    try:
        main()
    except Stop as exc:
        raise SystemExit(str(exc)) from None
    except (URLError, TimeoutError):
        raise SystemExit("Network failure. Check the receipt. Use resume, not submit.") from None
    except Exception as exc:  # noqa: BLE001 - suppress signed URLs in third-party errors
        raise SystemExit(f"{type(exc).__name__}. Check inputs and receipts before proceeding.") from None
