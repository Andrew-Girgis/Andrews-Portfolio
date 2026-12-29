# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93", "scikit-image==0.26.0", "scipy==1.17.0"]
# ///
"""Export compact binary dot assets for the Home live Stippling prototype.

Reads:
  - ~/.local/share/Andrews-Portfolio/stipple-61/diagrams/sphere.npz
  - public/sketches/stipple/icarus.webp

Writes:
  - public/sketches/stipple/dots/sphere.bin
  - public/sketches/stipple/dots/icarus.bin

Run with:
  uv run scripts/export-stipple-dots.py
"""

import gzip
import importlib.util
import shutil
import struct
import subprocess
from pathlib import Path

import cv2
import numpy as np
from skimage.feature import peak_local_max
from skimage.segmentation import watershed

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public/sketches/stipple/dots"
SPHERE_NPZ = Path.home() / ".local/share/Andrews-Portfolio/stipple-61/diagrams/sphere.npz"
ICARUS_WEBP = ROOT / "public/sketches/stipple/icarus.webp"
SEED = 61
W, H = 1024, 1536


def load_draw_module():
    spec = importlib.util.spec_from_file_location("draw_figure_video", ROOT / "scripts/draw-figure-video.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def brotli_size(data: bytes) -> int | None:
    try:
        import brotli  # type: ignore

        return len(brotli.compress(data, quality=11))
    except ImportError:
        pass
    exe = shutil.which("brotli")
    if exe:
        res = subprocess.run([exe, "-q", "11", "-c"], input=data, capture_output=True, check=True)
        return len(res.stdout)
    return None


def report_sizes(label: str, count: int, path: Path, raw: bytes) -> None:
    gz = len(gzip.compress(raw, compresslevel=9))
    br = brotli_size(raw)
    br_str = f", brotli {br:,} B ({br / 1024:.1f} KiB)" if br is not None else ""
    print(
        f"{label}: {count:,} dots -> {path.relative_to(ROOT)} | "
        f"raw {len(raw):,} B ({len(raw) / 1024:.1f} KiB), "
        f"gzip {gz:,} B ({gz / 1024:.1f} KiB){br_str}"
    )


def quant_u8(values: np.ndarray, steps: int = 255) -> np.ndarray:
    """Quantize [0, 1] values onto an evenly spaced subset of 0..255."""
    assert 255 % steps == 0, "steps must divide 255"
    stride = 255 // steps
    return (np.rint(np.clip(values, 0.0, 1.0) * steps).astype(np.int32) * stride).astype("u1")


def export_sphere() -> bytes:
    """Export sphere.npz as compact SDOT v1 binary.

    Header (24 bytes, <4sHHIHHff):
      magic="SDOT", version=1, coordMax=4095, count=N, size=800, reserved=0, rMin, rMax
    Payload (SoA, dots sorted by quantized y then x):
      - qx: N x uint16 in [0, coordMax]
      - dy: N x uint16 delta-encoded qy (cumsum gives qy in [0, coordMax])
      - qr: N x uint8 in [0, 255] mapped linearly to [rMin, rMax]
    """
    if not SPHERE_NPZ.is_file():
        raise FileNotFoundError(f"Missing sphere dot data: {SPHERE_NPZ}")
    dots = np.load(SPHERE_NPZ)
    x = dots["x"].astype(np.float64)
    y = dots["y"].astype(np.float64)
    r = dots["r"].astype(np.float64)
    n = len(x)
    size = 800
    coord_max = 4095  # ~0.195 px precision on 800px plate
    r_min = float(r.min())
    r_max = float(r.max())
    r_span = max(r_max - r_min, 1e-9)

    qx = np.rint(np.clip(x, 0.0, 1.0) * coord_max).astype(np.int32)
    qy = np.rint(np.clip(y, 0.0, 1.0) * coord_max).astype(np.int32)
    qr = quant_u8((r - r_min) / r_span, steps=51)  # 52 levels (~0.013 px step)

    # Sort by (qy, qx) so y deltas are mostly 0 or 1 for tight gzip/brotli compression.
    order = np.lexsort((qx, qy))
    qx = qx[order].astype("<u2")
    qy_sorted = qy[order]
    dy = np.diff(qy_sorted, prepend=0).astype("<u2")
    qr = qr[order]

    header = struct.pack("<4sHHIHHff", b"SDOT", 1, coord_max, n, size, 0, r_min, r_max)
    payload = header + qx.tobytes() + dy.tobytes() + qr.tobytes()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUT_DIR / "sphere.bin"
    target.write_bytes(payload)
    report_sizes("sphere", n, target, payload)
    return payload


def render_dots_check(cx: np.ndarray, cy: np.ndarray, r: np.ndarray, alpha: np.ndarray, gray: np.ndarray) -> None:
    """Verify fitted Icarus dots against the source plate for ink conservation and alignment."""
    sheet = np.ones((H, W), dtype=np.float32)
    reach = int(np.ceil(r.max() + 1.0))
    for ox in range(-reach, reach + 1):
        for oy in range(-reach, reach + 1):
            px = np.floor(cx).astype(int) + ox
            py = np.floor(cy).astype(int) + oy
            ok = (px >= 0) & (px < W) & (py >= 0) & (py < H)
            dx = (px[ok] + 0.5) - cx[ok]
            dy = (py[ok] + 0.5) - cy[ok]
            d = np.hypot(dx, dy)
            ro = r[ok]
            t = np.clip((ro + 0.5 - d) / 1.0, 0.0, 1.0)
            cov = t * t * (3.0 - 2.0 * t)
            ink = cov * alpha[ok]
            np.multiply.at(sheet, (py[ok], px[ok]), 1.0 - ink)
    src_ink = (255.0 - gray.astype(np.float32)) / 255.0
    ren_ink = 1.0 - sheet
    mae_full = float(np.abs(src_ink - ren_ink).mean() * 255.0)
    src_disp = cv2.resize(src_ink, (420, 630), interpolation=cv2.INTER_AREA)
    ren_disp = cv2.resize(ren_ink, (420, 630), interpolation=cv2.INTER_AREA)
    mae_disp = float(np.abs(src_disp - ren_disp).mean() * 255.0)
    src_sum = float(src_ink.sum())
    ren_sum = float(ren_ink.sum())
    ratio = ren_sum / max(src_sum, 1e-9)
    print(
        f"icarus check: total ink ratio = {ratio:.4f} (src={src_sum:,.0f}, rendered={ren_sum:,.0f}), "
        f"MAE full={mae_full:.2f}/255, display(420x630)={mae_disp:.2f}/255, "
        f"r=[{r.min():.2f}, {r.max():.2f}]px, alpha=[{alpha.min():.2f}, {alpha.max():.2f}]"
    )


def export_icarus() -> bytes:
    """Extract Icarus watershed cells and export compact IDOT v1 binary.

    Header (36 bytes, <4sHHIHHfffff):
      magic="IDOT", version=1, flags=0, count=N, width=1024, height=1536,
      rMax, arriveMax, flightMin, flightMax, driftScale
    Payload (SoA, sorted by quantized cy then cx; coord grid is 4x source pixels):
      - qx: N x uint16 in [0, W*4] (cx = qx / 4)
      - dy: N x uint16 delta-encoded qy (cy = cumsum(dy) / 4)
      - qdx, qdy: N x int16 (dx = qdx / driftScale)
      - qr, qalpha, qwing, qfar, qarm, qlegs, qcloth, qflags, qarrive, qflight: N x uint8
    """
    draw_mod = load_draw_module()
    plate = cv2.imread(str(ICARUS_WEBP), cv2.IMREAD_UNCHANGED)
    if plate is None:
        raise FileNotFoundError(f"Missing Icarus plate: {ICARUS_WEBP}")
    if plate.ndim == 3:
        gray = cv2.cvtColor(plate[:, :, :3], cv2.COLOR_BGR2GRAY)
    else:
        gray = plate
    assert gray.shape == (H, W), f"Expected {(H, W)}, got {gray.shape}"

    # Exact watershed segmentation from scripts/draw-figure-video.py
    ink = 255.0 - gray.astype(np.float64)
    mask = ink > 40
    depth = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), 0.9)
    gy, gx = np.mgrid[:H, :W]
    ripple = np.cos(gx * 1.25 + 2 * np.sin(gy / 31)) * np.cos(gy * 1.25 + 2 * np.sin(gx / 37))
    depth += 9 * ripple.astype(np.float32) * (depth > 190)
    peaks = peak_local_max(depth, min_distance=2, labels=mask.astype(int), exclude_border=False)
    markers = np.zeros(gray.shape, int)
    markers[tuple(peaks.T)] = np.arange(1, len(peaks) + 1)
    cell = watershed(-depth, markers)

    n = len(peaks)
    ys, xs = np.nonzero((ink > 0) & (cell > 0))
    who = cell[ys, xs] - 1
    w = ink[ys, xs] / 255.0

    # Per-dot ink mass and ink-weighted centre in continuous pixel coordinates (pixel center = idx + 0.5)
    mass = np.bincount(who, weights=w, minlength=n)
    safe_mass = np.maximum(mass, 1e-9)
    cx = np.bincount(who, weights=w * (xs + 0.5), minlength=n) / safe_mass
    cy = np.bincount(who, weights=w * (ys + 0.5), minlength=n) / safe_mass

    peak_ink = np.zeros(n, dtype=np.float64)
    np.maximum.at(peak_ink, who, w)

    dist2 = (xs + 0.5 - cx[who]) ** 2 + (ys + 0.5 - cy[who]) ** 2
    var = np.bincount(who, weights=w * dist2, minlength=n) / safe_mass
    r_moment = np.sqrt(2.0 * (var + 1.0 / 12.0))

    # Fit radius and opacity to preserve total ink mass cleanly (small 1.02x boost offsets overlap loss).
    alpha = np.clip(peak_ink, 0.15, 1.0)
    r = np.sqrt((mass * 1.02) / (np.pi * alpha))
    r_cap = np.maximum(r_moment * 1.18, 1.1)
    over = r > r_cap
    if np.any(over):
        r = np.where(over, r_cap, r)
        alpha = np.where(over, np.clip((mass * 1.02) / (np.pi * r * r), 0.15, 1.0), alpha)
    tiny = r < 0.55
    if np.any(tiny):
        r = np.where(tiny, 0.55, r)
        alpha = np.where(tiny, np.clip(mass / (np.pi * r * r), 0.05, 1.0), alpha)

    # Precompute Icarus rig weights and seeded motion attributes matching draw-figure-video.py exactly
    pose = draw_mod.Icarus(cx - 0.5, cy - 0.5)
    rng = np.random.default_rng(SEED)
    first = rng.random(n) < 0.34
    arrive = np.where(first, 0.0, 0.1 + 1.75 * np.clip(pose.order() + rng.normal(0, 0.13, n), 0.0, 1.0))
    flight = rng.uniform(0.45, 0.8, n)
    dx, dy = pose.drift(rng)

    # Quarter-pixel coordinates (0.25 px precision on 1024x1536 plate)
    q_cx = np.rint(np.clip(cx, 0.0, W) * 4.0).astype(np.int32)
    q_cy = np.rint(np.clip(cy, 0.0, H) * 4.0).astype(np.int32)

    # Sort by (q_cy, q_cx) for tight delta-encoding of y without affecting any dot's attributes
    order = np.lexsort((q_cx, q_cy))
    q_cx = q_cx[order].astype("<u2")
    q_cy_sorted = q_cy[order]
    q_cy_delta = np.diff(q_cy_sorted, prepend=0).astype("<u2")

    r = r[order]
    alpha = alpha[order]
    wing = pose.wing[order]
    far = pose.far[order]
    arm = pose.arm[order]
    legs = pose.legs[order]
    cloth = pose.cloth[order]
    feather = pose.feather[order]
    first = first[order]
    arrive = arrive[order]
    flight = flight[order]
    dx = dx[order]
    dy = dy[order]

    r_max = float(r.max())
    arrive_max = float(max(arrive.max(), 1e-6))
    flight_min = float(flight.min())
    flight_max = float(max(flight.max(), flight_min + 1e-6))
    drift_scale = 1.0  # 1 px precision for scatter drift

    q_dx = np.rint(np.clip(dx * drift_scale, -32768.0, 32767.0)).astype("<i2")
    q_dy = np.rint(np.clip(dy * drift_scale, -32768.0, 32767.0)).astype("<i2")

    q_r = quant_u8(r / r_max, steps=85)
    q_alpha = quant_u8(alpha, steps=51)
    q_wing = quant_u8(wing, steps=51)
    q_far = quant_u8(far, steps=51)
    q_arm = quant_u8(arm, steps=51)
    q_legs = quant_u8(legs, steps=51)
    q_cloth = quant_u8(cloth, steps=51)
    q_flags = (feather.astype("u1") & 1) | ((first.astype("u1") & 1) << 1)
    q_arrive = quant_u8(arrive / arrive_max, steps=85)
    q_flight = quant_u8((flight - flight_min) / (flight_max - flight_min), steps=51)

    # Verify quantized dots against source plate
    dec_cx = q_cx.astype(np.float64) / 4.0
    dec_cy = np.cumsum(q_cy_delta, dtype=np.int64).astype(np.float64) / 4.0
    dec_r = q_r.astype(np.float64) / 255.0 * r_max
    dec_a = q_alpha.astype(np.float64) / 255.0
    render_dots_check(dec_cx, dec_cy, dec_r, dec_a, gray)

    # Header: 36 bytes (<4sHHIHHfffff), flags=1 indicates delta-encoded quarter-pixel cy
    header = struct.pack(
        "<4sHHIHHfffff",
        b"IDOT",
        1,
        1,
        n,
        W,
        H,
        r_max,
        arrive_max,
        flight_min,
        flight_max,
        drift_scale,
    )
    payload = b"".join(
        [
            header,
            q_cx.tobytes(),
            q_cy_delta.tobytes(),
            q_dx.tobytes(),
            q_dy.tobytes(),
            q_r.tobytes(),
            q_alpha.tobytes(),
            q_wing.tobytes(),
            q_far.tobytes(),
            q_arm.tobytes(),
            q_legs.tobytes(),
            q_cloth.tobytes(),
            q_flags.tobytes(),
            q_arrive.tobytes(),
            q_flight.tobytes(),
        ]
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUT_DIR / "icarus.bin"
    target.write_bytes(payload)
    report_sizes("icarus", n, target, payload)
    return payload


def main() -> None:
    export_sphere()
    export_icarus()


if __name__ == "__main__":
    main()
