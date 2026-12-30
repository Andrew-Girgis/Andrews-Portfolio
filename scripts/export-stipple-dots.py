# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93", "scikit-image==0.26.0", "scipy==1.17.0"]
# ///
"""Export compact binary dot assets for all four live Stippling pages.

Reads:
  - ~/.local/share/Andrews-Portfolio/stipple-61/diagrams/{sphere,orbit,moon,sun}.npz
  - public/sketches/stipple/{icarus,odysseus,prometheus,sisyphus}.webp

Writes:
  - public/sketches/stipple/dots/{sphere,orbit,moon,sun}.bin
  - public/sketches/stipple/dots/{icarus,odysseus,prometheus,sisyphus}.bin

Run with:
  uv run scripts/export-stipple-dots.py
  uv run scripts/export-stipple-dots.py icarus sphere
"""

import argparse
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
DIAGRAMS_DIR = Path.home() / ".local/share/Andrews-Portfolio/stipple-61/diagrams"
STIPPLE_DIR = ROOT / "public/sketches/stipple"
SEED = 61
W, H = 1024, 1536

DIAGRAM_NAMES = ("sphere", "orbit", "moon", "sun")
FIGURE_NAMES = ("icarus", "odysseus", "prometheus", "sisyphus")


def smooth(a: float | np.ndarray, b: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    u = np.clip((x - a) / (b - a), 0.0, 1.0)
    return u * u * (3.0 - 2.0 * u)


def _capsule(
    x: np.ndarray, y: np.ndarray, ax: float, ay: float, bx: float, by: float, r: float
) -> np.ndarray:
    abx, aby = bx - ax, by - ay
    denom = max(abx * abx + aby * aby, 1e-9)
    along = np.clip(((x - ax) * abx + (y - ay) * aby) / denom, 0.0, 1.0)
    return np.hypot(x - (ax + along * abx), y - (ay + along * aby)) < r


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


def report_sizes(label: str, count: int, path: Path, raw: bytes) -> tuple[int, int, int | None]:
    gz = len(gzip.compress(raw, compresslevel=9))
    br = brotli_size(raw)
    br_str = f", brotli {br:,} B ({br / 1024:.1f} KiB)" if br is not None else ""
    print(
        f"{label:10s}: {count:6,d} dots -> {path.relative_to(ROOT)} | "
        f"raw {len(raw):7,d} B ({len(raw) / 1024:5.1f} KiB), "
        f"gzip {gz:6,d} B ({gz / 1024:5.1f} KiB){br_str}"
    )
    return len(raw), gz, br


def quant_u8(values: np.ndarray, steps: int = 255) -> np.ndarray:
    """Quantize [0, 1] values onto an evenly spaced subset of 0..255."""
    assert 255 % steps == 0, "steps must divide 255"
    stride = 255 // steps
    return (np.rint(np.clip(values, 0.0, 1.0) * steps).astype(np.int32) * stride).astype("u1")


def export_diagram(name: str) -> tuple[int, int, int | None]:
    """Export <name>.npz as compact SDOT v1 binary.

    Header (24 bytes, <4sHHIHHff):
      magic="SDOT", version=1, coordMax=4095, count=N, size=800, reserved=0, rMin, rMax
    Payload (SoA, dots sorted by quantized y then x):
      - qx: N x uint16 in [0, coordMax]
      - dy: N x uint16 delta-encoded qy (cumsum gives qy in [0, coordMax])
      - qr: N x uint8 in [0, 255] mapped linearly to [rMin, rMax]
    """
    npz_path = DIAGRAMS_DIR / f"{name}.npz"
    if not npz_path.is_file():
        raise FileNotFoundError(f"Missing diagram dot data: {npz_path}")
    dots = np.load(npz_path)
    x = dots["x"].astype(np.float64)
    y = dots["y"].astype(np.float64)
    r = dots["r"].astype(np.float64)
    n = len(x)
    size = 800
    coord_max = 4095
    r_min = float(r.min())
    r_max = float(r.max())
    r_span = max(r_max - r_min, 1e-9)

    qx = np.rint(np.clip(x, 0.0, 1.0) * coord_max).astype(np.int32)
    qy = np.rint(np.clip(y, 0.0, 1.0) * coord_max).astype(np.int32)
    qr = quant_u8((r - r_min) / r_span, steps=51)

    order = np.lexsort((qx, qy))
    qx = qx[order].astype("<u2")
    qy_sorted = qy[order]
    dy = np.diff(qy_sorted, prepend=0).astype("<u2")
    qr = qr[order]

    header = struct.pack("<4sHHIHHff", b"SDOT", 1, coord_max, n, size, 0, r_min, r_max)
    payload = header + qx.tobytes() + dy.tobytes() + qr.tobytes()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUT_DIR / f"{name}.bin"
    target.write_bytes(payload)
    return report_sizes(name, n, target, payload)


# --- Per-figure anatomical masks & emergence (all pack cleanly into IDOT v1's 6 slots) ---
# Each mask function returns (w0, w1, w2, w3, w4, flag0_bool).
# Slot mapping:
#   icarus:     w0=wing,  w1=far,   w2=arm,       w3=legs,     w4=cloth, flag0=feather
#   odysseus:   w0=sail,  w1=cloth, w2=foam,      w3=gaze,     w4=tunic, flag0=stars
#   prometheus: w0=fire,  w1=cloth, w2=torch_arm, w3=shield_arm, w4=upper, flag0=ground
#   sisyphus:   w0=stone, w1=upper, w2=backLeg,   w3=frontLeg, w4=cloth, flag0=ground


def icarus_rig(x: np.ndarray, y: np.ndarray, rng: np.random.Generator):
    sx, sy = 530.0, 535.0
    dx0, dy0 = x - sx, y - sy
    bearing = np.degrees(np.arctan2(-dy0, -dx0))
    dist_sh = np.hypot(dx0, dy0)

    not_head = smooth(94.0, 118.0, np.hypot(x - 562.0, y - 418.0))
    wing = (
        smooth(-26.0, 14.0, bearing)
        * (1.0 - smooth(96.0, 118.0, bearing))
        * smooth(42.0, 185.0, dist_sh)
        * (x < 530.0)
        * not_head
    )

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
    feather = (x > 300.0 + (y < 1260.0) * 195.0 + (y < 1110.0) * 147.0) & (y > 1000.0 + (x < 700.0) * 8.0)

    n = len(x)
    core_dist = np.hypot((x - 560.0) * 0.9, (y - 540.0) * 0.65) / 680.0
    lower_bias = 0.18 * smooth(800.0, 1250.0, y)
    wing_boost = -0.14 * wing - 0.12 * far
    order_val = np.clip(core_dist + lower_bias + wing_boost, 0.0, 1.0)

    first_prob = np.where((wing > 0.25) | (core_dist < 0.35), 0.44, 0.32)
    first = rng.random(n) < first_prob
    arrive = np.where(
        first,
        0.0,
        np.clip(0.04 + 0.78 * np.clip(order_val + rng.normal(0.0, 0.11, n), 0.0, 1.0), 0.02, 0.88),
    )
    flight = rng.uniform(0.34, 0.58, n)
    angle = rng.normal(2.32, 0.36, n)
    reach = rng.gamma(2.5, 34.0, n)
    dx, dy = np.cos(angle) * reach, np.sin(angle) * reach

    return (
        (np.clip(wing, 0, 1), np.clip(far, 0, 1), np.clip(arm, 0, 1), np.clip(legs, 0, 1), np.clip(cloth, 0, 1), feather),
        (first, arrive, flight, dx, dy),
    )


def odysseus_rig(x: np.ndarray, y: np.ndarray, rng: np.random.Generator):
    stars = (x > 840.0) & (y < 235.0)

    foam_y = np.interp(
        x,
        (490.0, 500.0, 530.0, 565.0, 622.0, 646.0, 672.0, 705.0),
        (1536.0, 1430.0, 1412.0, 1405.0, 1409.0, 1380.0, 1342.0, 1295.0),
    )
    foam = ((x > 495.0) & (y > foam_y)).astype(np.float64)

    cloak_top = np.interp(
        x,
        (30.0, 62.0, 110.0, 175.0, 240.0, 295.0, 345.0),
        (458.0, 432.0, 402.0, 378.0, 372.0, 385.0, 412.0),
    )
    above_cloak = 1.0 - smooth(cloak_top - 10.0, cloak_top + 4.0, y)
    dist_spar = np.hypot(x - 125.0, y - 65.0)
    sail = smooth(45.0, 155.0, dist_spar) * (1.0 - smooth(325.0, 375.0, x)) * above_cloak

    below_sail = smooth(cloak_top - 2.0, cloak_top + 14.0, y)
    attach_x = np.interp(
        y,
        (360.0, 450.0, 560.0, 680.0, 790.0, 885.0, 960.0, 1050.0),
        (395.0, 465.0, 445.0, 355.0, 285.0, 245.0, 195.0, 130.0),
    )
    free_cloak = 1.0 - smooth(attach_x - 140.0, attach_x + 25.0, x)
    thigh_x = np.interp(y, (840.0, 895.0, 960.0, 1040.0, 1100.0), (295.0, 252.0, 208.0, 152.0, 110.0))
    left_of_thigh = 1.0 - smooth(thigh_x - 24.0, thigh_x + 8.0, x)
    cloth = below_sail * free_cloak * left_of_thigh * (1.0 - smooth(1030.0, 1090.0, y))

    collar_y = np.interp(x, (420.0, 520.0, 585.0, 685.0, 840.0), (355.0, 368.0, 392.0, 422.0, 425.0))
    gaze = smooth(410.0, 455.0, x) * (1.0 - smooth(collar_y - 45.0, collar_y + 20.0, y)) * (~stars).astype(np.float64)

    left_inner_x = np.interp(y, (750.0, 860.0, 940.0, 980.0), (335.0, 345.0, 340.0, 330.0))
    tunic = (
        smooth(745.0, 835.0, y)
        * (1.0 - smooth(948.0, 985.0, y))
        * smooth(left_inner_x - 15.0, left_inner_x + 35.0, x)
        * (1.0 - smooth(475.0, 515.0, x))
        * (1.0 - cloth)
    )

    n = len(x)
    rise = np.clip((1420.0 - y) / 1320.0, 0.0, 1.0)
    core_ship = ((y > 760.0) & (x > 460.0) & (foam < 0.5)).astype(np.float64)
    hero_core = ((x > 360.0) & (x < 780.0) & (y > 220.0) & (y < 1150.0)).astype(np.float64)
    order_val = np.clip(0.06 + 0.78 * rise - 0.14 * core_ship - 0.10 * hero_core - 0.12 * sail, 0.0, 1.0)

    first_prob = np.where((core_ship > 0.5) | (hero_core > 0.5) | (sail > 0.25), 0.45, 0.30)
    first = (rng.random(n) < first_prob) & ~stars

    arrive_body = np.clip(0.03 + 0.76 * np.clip(order_val + rng.normal(0.0, 0.09, n), 0.0, 1.0), 0.02, 0.83)
    star_rank = np.clip((y - 55.0) / 155.0, 0.0, 1.0)
    arrive_stars = 0.75 + 0.09 * star_rank
    arrive = np.where(stars, arrive_stars, np.where(first, 0.0, arrive_body))

    flight_body = rng.uniform(0.32, 0.56, n)
    flight_stars = 0.44 + 0.06 * star_rank
    flight = np.where(stars, flight_stars, flight_body)

    crest = 1380.0 - 50.0 * np.sin(x / 95.0)
    up = np.clip(crest - y, 0.0, None) * rng.uniform(0.10, 0.28, n) + rng.gamma(2.0, 16.0, n)
    bot_taper = 1.0 - smooth(1260.0, 1445.0, y)
    left_taper = smooth(60.0, 210.0, x)
    right_taper = 1.0 - smooth(860.0, 960.0, x)

    raw_dx = rng.normal(-30.0, 36.0, n)
    dx = np.where(raw_dx < 0.0, raw_dx * left_taper, raw_dx * right_taper)
    dy = up * (0.15 + 0.85 * bot_taper)
    dy = np.where(foam > 0.5, rng.uniform(-16.0, 8.0, n), dy)
    dx = np.where(foam > 0.5, rng.normal(-24.0, 18.0, n), dx)
    dx = np.where(stars, 0.0, dx)
    dy = np.where(stars, 0.0, dy)

    return (
        (np.clip(sail, 0, 1), np.clip(cloth, 0, 1), np.clip(foam, 0, 1), np.clip(gaze, 0, 1), np.clip(tunic, 0, 1), stars),
        (first, arrive, flight, dx, dy),
    )


def prometheus_rig(x: np.ndarray, y: np.ndarray, rng: np.random.Generator):
    ground_y = np.interp(
        x,
        (0, 120, 155, 185, 208, 268, 274, 340, 385, 445, 515, 545, 575, 625, 675, 705, 728, 755, 785, 865, 872, 1024),
        (1238, 1242, 1265, 1286, 1296, 1297, 1278, 1282, 1302, 1334, 1348, 1362, 1378, 1378, 1394, 1403, 1412, 1436, 1458, 1460, 1446, 1488),
    )
    ground = y > ground_y

    hand_top = np.interp(x, (685, 725, 765, 815, 860, 882), (275, 240, 224, 220, 232, 255))
    hand_bot = np.interp(x, (685, 745, 759, 768, 795, 835, 868, 882), (412, 386, 355, 315, 294, 278, 270, 255))
    hair_sep = np.interp(y, (280, 320, 360, 415), (685, 682, 695, 712))
    in_hand = (x >= hair_sep) & (x <= 880) & (y >= hand_top) & (y <= hand_bot)

    fennel_top = np.interp(x, (758, 765, 785, 825, 838, 858, 900, 1024), (400, 405, 412, 418, 405, 392, 385, 385))
    upper_loops = (y < 220) | ((y < 274) & (x >= 440) & (x < 700))
    flame_body = (x >= 758) & (y < fennel_top) & (~in_hand)
    fire_raw = (upper_loops | flame_body) & (~in_hand)
    crown_ramp = smooth(0.0, 18.0, fennel_top - y)
    fire = np.where(upper_loops & (~in_hand), 1.0, np.where(fire_raw, 0.25 + 0.75 * crown_ramp, 0.0))

    shield_proj = (x - 688.0) * 0.78 - (y - 365.0) * 0.62
    shield_arm = np.where(in_hand, smooth(0.0, 58.0, shield_proj), 0.0)

    chest_sep = np.interp(y, (385, 430, 480, 535, 585, 625, 700), (735, 725, 708, 682, 652, 608, 512))
    in_forearm_zone = (x > chest_sep) & (y > 385) & (y < 700) & (~in_hand)
    arm_proj = (x - 540.0) * 0.89 - (y - 650.0) * 0.45
    forearm_w = np.where(in_forearm_zone, smooth(10.0, 95.0, arm_proj), 0.0)
    flame_ride = np.where(fire > 0.01, 1.0 - 0.65 * smooth(240.0, 80.0, y), 0.0)
    torch_arm = np.maximum(forearm_w, flame_ride)

    cloth_inner = np.interp(y, (260, 430, 650, 940, 1050, 1140, 1210), (245, 220, 185, 165, 130, 95, 80))
    cloth_outer = np.interp(y, (260, 430, 650, 940, 1050, 1140, 1210), (395, 375, 350, 325, 220, 185, 165))
    cloth_x = 1.0 - smooth(cloth_inner, cloth_outer, x)
    cloth_y = smooth(200.0, 255.0, y) * (1.0 - smooth(1165.0, 1215.0, y))
    cloth = cloth_x * cloth_y * (~ground).astype(np.float64)

    upper = (1.0 - smooth(740.0, 980.0, y)) * (~ground).astype(np.float64)

    n = len(x)
    fx, fy = 795.0, 405.0
    is_fire = fire > 0.05
    is_torch = (torch_arm > 0.50) & (~is_fire)
    is_shield = shield_arm > 0.25
    flame_h = np.clip((420.0 - y) / 400.0, 0.0, 1.0)
    away = np.clip(np.hypot((x - fx) * 0.90, (y - fy) * 0.80) / 1060.0, 0.0, 1.0)

    first_prob = np.where(
        is_fire,
        np.where(flame_h < 0.70, 0.88, 0.62),
        np.where(is_torch, 0.28, np.where(is_shield, 0.20, np.where(away < 0.24, 0.14, 0.0))),
    )
    first = rng.random(n) < first_prob

    fire_arrive = np.clip(0.01 + 0.16 * flame_h + rng.normal(0.0, 0.02, n), 0.01, 0.20)
    torch_arrive = np.clip(0.08 + 0.24 * away + rng.normal(0.0, 0.04, n), 0.06, 0.34)
    body_arrive = np.clip(0.20 + 0.62 * np.clip(away + rng.normal(0.0, 0.065, n), 0.0, 1.0), 0.16, 0.84)
    ground_arrive = np.clip(0.38 + 0.44 * np.clip(away + rng.normal(0.0, 0.06, n), 0.0, 1.0), 0.34, 0.84)

    arrive = np.where(
        first,
        0.0,
        np.where(is_fire, fire_arrive, np.where(is_torch, torch_arrive, np.where(ground, ground_arrive, body_arrive))),
    )

    fire_flight = rng.uniform(0.14, 0.24, n)
    body_flight = rng.uniform(0.34, 0.56, n)
    flight = np.where(is_fire, fire_flight, body_flight)
    flight = np.minimum(flight, np.maximum(0.22, 1.44 - arrive))

    back = np.where(is_fire, 0.0, np.where(is_torch, rng.uniform(0.06, 0.22, n), rng.uniform(0.16, 0.44, n)))
    edge_margin = np.minimum(np.minimum(x - 18.0, 1006.0 - x), np.minimum(y - 18.0, 1518.0 - y))
    scatter_scale = np.clip(edge_margin / 80.0, 0.10, 1.0)
    dx = (fx - x) * back + rng.normal(0.0, 32.0, n) * np.where(is_fire, 0.35, 1.0) * scatter_scale
    dy_body = (fy - y) * back + rng.normal(0.0, 30.0, n) * scatter_scale - rng.gamma(2.0, 10.0, n) * scatter_scale
    dy_fire = rng.uniform(24.0, 68.0, n) * (0.35 + 0.65 * flame_h)
    dy = np.where(is_fire, dy_fire, dy_body)

    return (
        (np.clip(fire, 0, 1), np.clip(cloth, 0, 1), np.clip(torch_arm, 0, 1), np.clip(shield_arm, 0, 1), np.clip(upper, 0, 1), ground),
        (first, arrive, flight, dx, dy),
    )


def sisyphus_rig(x: np.ndarray, y: np.ndarray, rng: np.random.Generator):
    hill_top = np.interp(
        x,
        (0.0, 105.0, 220.0, 260.0, 310.0, 360.0, 510.0, 610.0, 675.0, 735.0, 805.0, 855.0, 915.0, 1024.0),
        (1365.0, 1332.0, 1285.0, 1232.0, 1212.0, 1168.0, 1074.0, 1038.0, 962.0, 898.0, 842.0, 842.0, 798.0, 735.0),
    )
    back_sole = np.interp(x, (60.0, 110.0, 132.0, 170.0, 218.0), (1320.0, 1343.0, 1354.0, 1350.0, 1330.0))
    back_foot = (x >= 60.0) & (x <= 218.0) & (y < back_sole)

    front_top = np.interp(x, (512.0, 585.0, 615.0, 680.0), (1020.0, 1025.0, 1042.0, 1042.0))
    front_sole = np.interp(x, (512.0, 526.0, 600.0, 678.0), (1095.0, 1109.0, 1087.0, 1061.0))
    front_foot = (x >= 512.0) & (x <= 680.0) & (y > front_top) & (y < front_sole)

    ground = (y > hill_top) & ~back_foot & ~front_foot

    boulder_left = np.interp(
        y,
        (80.0, 110.0, 150.0, 200.0, 250.0, 300.0, 350.0, 385.0, 440.0, 480.0, 635.0, 655.0, 690.0, 725.0, 765.0, 805.0, 835.0, 860.0),
        (880.0, 785.0, 730.0, 675.0, 630.0, 610.0, 585.0, 578.0, 588.0, 598.0, 582.0, 586.0, 612.0, 642.0, 672.0, 715.0, 785.0, 835.0),
    )

    arms = np.zeros(len(x), dtype=bool)
    for ax, ay, bx, by, rad in (
        (565.0, 548.0, 652.0, 498.0, 28.0),
        (652.0, 498.0, 686.0, 462.0, 24.0),
        (676.0, 450.0, 695.0, 430.0, 22.0),
        (670.0, 432.0, 686.0, 394.0, 13.0),
        (686.0, 428.0, 702.0, 384.0, 12.0),
        (696.0, 434.0, 715.0, 390.0, 11.0),
        (696.0, 462.0, 730.0, 439.0, 13.0),
        (560.0, 592.0, 648.0, 603.0, 29.0),
        (648.0, 603.0, 742.0, 598.0, 26.0),
        (742.0, 598.0, 782.0, 575.0, 24.0),
        (762.0, 576.0, 796.0, 558.0, 25.0),
        (753.0, 568.0, 755.0, 523.0, 11.0),
        (768.0, 545.0, 781.0, 494.0, 12.0),
        (784.0, 548.0, 807.0, 495.0, 12.0),
        (794.0, 558.0, 825.0, 505.0, 12.0),
        (798.0, 573.0, 842.0, 539.0, 11.0),
    ):
        arms |= _capsule(x, y, ax, ay, bx, by, rad)

    arms &= ~(y > np.interp(x, (580.0, 635.0, 715.0, 775.0, 815.0), (636.0, 631.0, 634.0, 608.0, 578.0)))
    far_upper_edge = np.interp(x, (595.0, 630.0, 660.0, 672.0), (504.0, 480.0, 452.0, 385.0))
    arms &= ~((x > 590.0) & (x < 670.0) & (y < far_upper_edge))

    stone_bool = (x > boulder_left) & ~arms & ~ground
    stone = stone_bool.astype(np.float64)
    body = (~stone_bool & ~ground).astype(np.float64)

    cloth_attach_x = np.interp(
        y,
        (490.0, 560.0, 700.0, 860.0, 975.0, 1080.0),
        (355.0, 345.0, 300.0, 275.0, 225.0, 165.0),
    )
    cloth = (
        body
        * (1.0 - smooth(cloth_attach_x - 140.0, cloth_attach_x, x))
        * smooth(475.0, 520.0, y)
        * (1.0 - smooth(1035.0, 1090.0, y))
    )

    waist_y = np.clip(705.0 + (x - 320.0) * 0.22, 690.0, 770.0)
    upper = body * (1.0 - smooth(waist_y - 35.0, waist_y + 95.0, y))

    leg_sep_x = np.interp(y, (740.0, 880.0, 1020.0), (455.0, 465.0, 470.0))
    front_side = smooth(leg_sep_x - 35.0, leg_sep_x + 45.0, x)
    back_side = 1.0 - smooth(leg_sep_x - 45.0, leg_sep_x + 35.0, x)

    front_leg = body * smooth(725.0, 815.0, y) * front_side
    back_leg = body * smooth(810.0, 960.0, y) * back_side * (1.0 - cloth)

    n = len(x)
    core_dist = np.hypot((x - 640.0) * 0.85, (y - 560.0) * 0.72) / 760.0
    body_order = np.clip(core_dist - 0.08 * upper + 0.10 * cloth, 0.0, 1.0)
    ground_order = np.clip(0.06 + 0.52 * (x / 1024.0), 0.0, 1.0)
    order_val = np.where(ground, ground_order, body_order)

    first_prob = np.where(ground | (core_dist < 0.34), 0.46, 0.34)
    first = rng.random(n) < first_prob
    arrive = np.where(
        first,
        0.0,
        np.clip(0.04 + 0.72 * np.clip(order_val + rng.normal(0.0, 0.10, n), 0.0, 1.0), 0.02, 0.82),
    )
    flight = rng.uniform(0.34, 0.58, n)

    angle = np.where(ground, rng.normal(2.56, 0.22, n), rng.normal(2.56, 0.30, n))
    reach = np.where(ground, rng.gamma(2.0, 16.0, n), rng.gamma(2.4, 28.0, n))
    dx, dy = np.cos(angle) * reach, np.sin(angle) * reach

    return (
        (np.clip(stone, 0, 1), np.clip(upper, 0, 1), np.clip(back_leg, 0, 1), np.clip(front_leg, 0, 1), np.clip(cloth, 0, 1), ground),
        (first, arrive, flight, dx, dy),
    )


FIGURE_RIGS = {
    "icarus": icarus_rig,
    "odysseus": odysseus_rig,
    "prometheus": prometheus_rig,
    "sisyphus": sisyphus_rig,
}


def render_dots_check(name: str, cx: np.ndarray, cy: np.ndarray, r: np.ndarray, alpha: np.ndarray, gray: np.ndarray) -> None:
    """Verify fitted figure dots against the source plate for ink conservation and alignment."""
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
        f"  {name} check: ink ratio={ratio:.4f}, MAE full={mae_full:.2f}/255, "
        f"display(420x630)={mae_disp:.2f}/255, r=[{r.min():.2f}, {r.max():.2f}]px"
    )


def export_figure(name: str) -> tuple[int, int, int | None]:
    """Extract watershed cells for <name>.webp and export compact IDOT v1 binary."""
    webp_path = STIPPLE_DIR / f"{name}.webp"
    plate = cv2.imread(str(webp_path), cv2.IMREAD_UNCHANGED)
    if plate is None:
        raise FileNotFoundError(f"Missing figure plate: {webp_path}")
    gray = cv2.cvtColor(plate[:, :, :3], cv2.COLOR_BGR2GRAY) if plate.ndim == 3 else plate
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

    rng = np.random.default_rng(SEED)
    (w0, w1, w2, w3, w4, flag0), (first, arrive, flight, dx, dy) = FIGURE_RIGS[name](cx - 0.5, cy - 0.5, rng)

    q_cx = np.rint(np.clip(cx, 0.0, W) * 4.0).astype(np.int32)
    q_cy = np.rint(np.clip(cy, 0.0, H) * 4.0).astype(np.int32)

    order = np.lexsort((q_cx, q_cy))
    q_cx = q_cx[order].astype("<u2")
    q_cy_sorted = q_cy[order]
    q_cy_delta = np.diff(q_cy_sorted, prepend=0).astype("<u2")

    r = r[order]
    alpha = alpha[order]
    w0, w1, w2, w3, w4 = w0[order], w1[order], w2[order], w3[order], w4[order]
    flag0 = flag0[order]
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
    q_w0 = quant_u8(w0, steps=51)
    q_w1 = quant_u8(w1, steps=51)
    q_w2 = quant_u8(w2, steps=51)
    q_w3 = quant_u8(w3, steps=51)
    q_w4 = quant_u8(w4, steps=51)
    q_flags = (flag0.astype("u1") & 1) | ((first.astype("u1") & 1) << 1)
    q_arrive = quant_u8(arrive / arrive_max, steps=85)
    q_flight = quant_u8((flight - flight_min) / (flight_max - flight_min), steps=51)

    dec_cx = q_cx.astype(np.float64) / 4.0
    dec_cy = np.cumsum(q_cy_delta, dtype=np.int64).astype(np.float64) / 4.0
    dec_r = q_r.astype(np.float64) / 255.0 * r_max
    dec_a = q_alpha.astype(np.float64) / 255.0
    render_dots_check(name, dec_cx, dec_cy, dec_r, dec_a, gray)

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
            q_w0.tobytes(),
            q_w1.tobytes(),
            q_w2.tobytes(),
            q_w3.tobytes(),
            q_w4.tobytes(),
            q_flags.tobytes(),
            q_arrive.tobytes(),
            q_flight.tobytes(),
        ]
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUT_DIR / f"{name}.bin"
    target.write_bytes(payload)
    return report_sizes(name, n, target, payload)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*", metavar="name", help="Optional subset of figure/diagram names")
    targets = parser.parse_args().names or [*DIAGRAM_NAMES, *FIGURE_NAMES]

    total_raw = total_gz = total_br = 0
    for name in targets:
        if name in DIAGRAM_NAMES:
            raw, gz, br = export_diagram(name)
        elif name in FIGURE_NAMES:
            raw, gz, br = export_figure(name)
        else:
            raise SystemExit(f"Unknown asset name: {name}")
        total_raw += raw
        total_gz += gz
        if br is not None:
            total_br += br

    print(
        f"\nTOTAL ({len(targets)} files): raw {total_raw:,} B ({total_raw / 1024:.1f} KiB), "
        f"gzip {total_gz:,} B ({total_gz / 1024:.1f} KiB), "
        f"brotli {total_br:,} B ({total_br / 1024:.1f} KiB)"
    )


if __name__ == "__main__":
    main()
