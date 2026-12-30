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


def smooth(a: float, b: float, x: np.ndarray) -> np.ndarray:
    u = np.clip((x - a) / (b - a), 0.0, 1.0)
    return u * u * (3.0 - 2.0 * u)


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


def icarus_masks(x: np.ndarray, y: np.ndarray) -> dict[str, np.ndarray]:
    """Compute anatomical region weights for Icarus on the 1024x1536 source plate.

    Refines scripts/draw-figure-video.py's masks to fix three boundary artifacts:
      - excludes curly hair behind the head from the near wing mask
      - separates the far wing tip from the raised arm along their diagonal gap
      - excludes the lower hip/tunic edge from the four loose falling feathers
    """
    sx, sy = 530.0, 535.0
    dx, dy = x - sx, y - sy
    bearing = np.degrees(np.arctan2(-dy, -dx))  # 0 points left, positive is up
    dist_sh = np.hypot(dx, dy)

    # Near wing: smooth radial ramp at shoulder prevents creasing; exclude head/hair circle.
    not_head = smooth(94.0, 118.0, np.hypot(x - 562.0, y - 418.0))
    wing = (
        smooth(-26.0, 14.0, bearing)
        * (1.0 - smooth(96.0, 118.0, bearing))
        * smooth(42.0, 185.0, dist_sh)
        * (x < 530.0)
        * not_head
    )

    # Diagonal boundary separating the far wing (left/upper) from the raised reaching arm (right/lower).
    x_sep = 732.0 + (435.0 - y) * 0.47
    far_side = 1.0 - smooth(x_sep - 18.0, x_sep + 18.0, x)
    arm_side = smooth(x_sep - 18.0, x_sep + 18.0, x)

    far = (
        smooth(585.0, 635.0, x)
        * far_side
        * (1.0 - smooth(415.0, 475.0, y))
        * (~((x > 480.0) & (x < 685.0) & (y > 365.0))).astype(np.float64)
    )
    arm = arm_side * (1.0 - smooth(485.0, 560.0, y))

    legs = smooth(860.0, 1250.0, y) * (x < 660.0 - (y - 1000.0) * 0.35)
    cloth = (1.0 - smooth(150.0, 470.0, x)) * smooth(740.0, 860.0, y) * (1.0 - smooth(1180.0, 1260.0, y))

    # Four isolated loose feathers below the figure (excluding the hip/tunic edge at x<=642, y<1110).
    feather = (x > 300.0 + (y < 1260.0) * 195.0 + (y < 1110.0) * 147.0) & (y > 1000.0 + (x < 700.0) * 8.0)

    return {
        "wing": np.clip(wing, 0.0, 1.0),
        "far": np.clip(far, 0.0, 1.0),
        "arm": np.clip(arm, 0.0, 1.0),
        "legs": np.clip(legs, 0.0, 1.0),
        "cloth": np.clip(cloth, 0.0, 1.0),
        "feather": feather,
    }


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
      magic="IDOT", version=1, flags=1, count=N, width=1024, height=1536,
      rMax, arriveMax, flightMin, flightMax, driftScale
    Payload (SoA, sorted by quantized cy then cx; coord grid is 4x source pixels):
      - qx: N x uint16 in [0, W*4] (cx = qx / 4)
      - dy: N x uint16 delta-encoded qy (cy = cumsum(dy) / 4)
      - qdx, qdy: N x int16 (dx = qdx / driftScale)
      - qr, qalpha, qwing, qfar, qarm, qlegs, qcloth, qflags, qarrive, qflight: N x uint8
    """
    plate = cv2.imread(str(ICARUS_WEBP), cv2.IMREAD_UNCHANGED)
    if plate is None:
        raise FileNotFoundError(f"Missing Icarus plate: {ICARUS_WEBP}")
    if plate.ndim == 3:
        gray = cv2.cvtColor(plate[:, :, :3], cv2.COLOR_BGR2GRAY)
    else:
        gray = plate
    assert gray.shape == (H, W), f"Expected {(H, W)}, got {gray.shape}"

    # Watershed segmentation matching scripts/draw-figure-video.py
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

    mass = np.bincount(who, weights=w, minlength=n)
    safe_mass = np.maximum(mass, 1e-9)
    cx = np.bincount(who, weights=w * (xs + 0.5), minlength=n) / safe_mass
    cy = np.bincount(who, weights=w * (ys + 0.5), minlength=n) / safe_mass

    peak_ink = np.zeros(n, dtype=np.float64)
    np.maximum.at(peak_ink, who, w)

    dist2 = (xs + 0.5 - cx[who]) ** 2 + (ys + 0.5 - cy[who]) ** 2
    var = np.bincount(who, weights=w * dist2, minlength=n) / safe_mass
    r_moment = np.sqrt(2.0 * (var + 1.0 / 12.0))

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

    # Refined anatomical masks
    px_orig, py_orig = cx - 0.5, cy - 0.5
    masks = icarus_masks(px_orig, py_orig)
    wing = masks["wing"]
    far = masks["far"]
    arm = masks["arm"]
    legs = masks["legs"]
    cloth = masks["cloth"]
    feather = masks["feather"]

    # Faster, wing-legible emergence: core + wing structure materialize quickly so both wingbeats read cleanly.
    rng = np.random.default_rng(SEED)
    # Distance from chest/shoulder core (560, 560), slightly prioritizing upper body & wings over lower legs/cloth.
    core_dist = np.hypot((px_orig - 560.0) * 0.9, (py_orig - 540.0) * 0.65) / 680.0
    lower_bias = 0.18 * smooth(800.0, 1250.0, py_orig)
    wing_boost = -0.14 * wing - 0.12 * far
    order_val = np.clip(core_dist + lower_bias + wing_boost, 0.0, 1.0)

    # ~40% structural core & wingbone dots lead the silhouette from t = 0.
    first_prob = np.where((wing > 0.25) | (core_dist < 0.35), 0.44, 0.32)
    first = rng.random(n) < first_prob
    arrive = np.where(
        first,
        0.0,
        np.clip(0.04 + 0.78 * np.clip(order_val + rng.normal(0.0, 0.11, n), 0.0, 1.0), 0.02, 0.88),
    )
    flight = rng.uniform(0.34, 0.58, n)

    # Wake-aligned airflow drift: trails behind his diagonal climb (-x, +y in source coords -> lower-right on screen).
    angle = rng.normal(2.32, 0.36, n)
    reach = rng.gamma(2.5, 34.0, n)
    dx = np.cos(angle) * reach
    dy = np.sin(angle) * reach

    w_sel = wing > 0.05
    print(
        f"icarus emergence: wing arrive<=0.70s={(arrive[w_sel] <= 0.70).mean() * 100:.1f}%, "
        f"max arrive={arrive.max():.2f}s, max arrive+flight={(arrive + flight).max():.2f}s"
    )

    q_cx = np.rint(np.clip(cx, 0.0, W) * 4.0).astype(np.int32)
    q_cy = np.rint(np.clip(cy, 0.0, H) * 4.0).astype(np.int32)

    order = np.lexsort((q_cx, q_cy))
    q_cx = q_cx[order].astype("<u2")
    q_cy_sorted = q_cy[order]
    q_cy_delta = np.diff(q_cy_sorted, prepend=0).astype("<u2")

    r = r[order]
    alpha = alpha[order]
    wing = wing[order]
    far = far[order]
    arm = arm[order]
    legs = legs[order]
    cloth = cloth[order]
    feather = feather[order]
    first = first[order]
    arrive = arrive[order]
    flight = flight[order]
    dx = dx[order]
    dy = dy[order]

    r_max = float(r.max())
    arrive_max = float(max(arrive.max(), 1e-6))
    flight_min = float(flight.min())
    flight_max = float(max(flight.max(), flight_min + 1e-6))
    drift_scale = 1.0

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

    dec_cx = q_cx.astype(np.float64) / 4.0
    dec_cy = np.cumsum(q_cy_delta, dtype=np.int64).astype(np.float64) / 4.0
    dec_r = q_r.astype(np.float64) / 255.0 * r_max
    dec_a = q_alpha.astype(np.float64) / 255.0
    render_dots_check(dec_cx, dec_cy, dec_r, dec_a, gray)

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
