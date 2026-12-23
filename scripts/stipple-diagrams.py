# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93", "scipy==1.17.0"]
# ///
"""Redraw the shared sky diagrams in dots for the Stippling edition. Local, free and repeatable.

Weighted Voronoi stippling: every dot settles at the centre of an equal share of the ink, so dots
line up along contours and crowd together in shadow. All dots are round and nearly one size.

uv run scripts/stipple-diagrams.py            # all five
uv run scripts/stipple-diagrams.py moon

Writes public/sketches/stipple/<name>.webp and the dot positions that draw-figure-video.py animates
to ~/.local/share/Andrews-Portfolio/stipple-61/diagrams/<name>.npz.
"""

import argparse
from pathlib import Path

import cv2
import numpy as np
from scipy.spatial import cKDTree

SKY = Path(__file__).resolve().parents[1] / "public/sketches/sky"
OUT = SKY.parent / "stipple"
DOTS = Path.home() / ".local/share/Andrews-Portfolio/stipple-61/diagrams"
GRID = 1254  # twice the source plates

# Output size, dot radius in output pixels, ink per dot, and how far pale hairlines are lifted.
# The radii print at the size of Icarus's dots: about 1 CSS pixel across on a laptop.
DIAGRAMS = {
    "sphere": ("sphere", 800, 1.55, 1.0, 0.62),
    "orbit": ("orbit", 800, 1.55, 1.0, 0.5),
    "moon": ("moon", 800, 1.55, 1.0, 0.62),
    "sun": ("sun", 800, 1.55, 1.0, 0.6),
    # The small sun beside Icarus is drawn at half the scale, so its dots are twice as large.
    "solar": ("sun", 640, 2.1, 1.0, 0.7),
}


# The moon's small stars are too fine to settle into. Place their dots by hand: (x, y, arm) of 1.
STARS = ((0.4805, 0.3245, 0.046), (0.1935, 0.1945, 0.026), (0.7615, 0.1955, 0.026), (0.1035, 0.5935, 0.026),
         (0.8365, 0.5935, 0.026), (0.4735, 0.8895, 0.026))


def star(cx, cy, arm):
    """Four arms whose dots shrink and spread towards the tip."""
    steps = np.array((0.24, 0.5, 0.78, 1.08)) if arm > 0.03 else np.array((0.36, 0.72, 1.08))
    out = [(cx, cy, 1.25)]
    for i, (dx, dy) in enumerate(((1, 0), (0, 1), (-1, 0), (0, -1))):
        out += [(cx + dx * arm * s, cy + dy * arm * s, 1.12 - 0.42 * s) for s in steps]
        if arm > 0.03:
            out.append((cx + (dx - dy) * arm * 0.24, cy + (dy + dx) * arm * 0.24, 0.8))
    return out


def settle(ink, radius, share, rng, rounds=45):
    """Return dot centres in grid pixels."""
    ys, xs = np.nonzero(ink > 0.02)
    weight = ink[ys, xs]
    spots = np.c_[xs, ys].astype(float)
    # One dot covers the ink of its own disc, plus the paper that shows between dots.
    count = int(weight.sum() / (np.pi * radius**2 * share))
    dots = spots[rng.choice(len(spots), count, replace=False, p=weight / weight.sum())]
    dots += rng.uniform(-0.5, 0.5, dots.shape)
    for _ in range(rounds):
        who = cKDTree(dots).query(spots, workers=4)[1]
        mass = np.bincount(who, weight, count)
        used = mass > 0
        centre = np.c_[np.bincount(who, weight * xs, count), np.bincount(who, weight * ys, count)]
        dots[used] = centre[used] / mass[used, None]
        # Move idle dots into the most crowded cells.
        idle = np.flatnonzero(mass < 0.3 * weight.sum() / count)
        busy = np.argsort(mass)[::-1][: len(idle)]
        dots[idle] = dots[busy] + rng.normal(0, radius, (len(idle), 2))
    return dots


def stamp(x, y, r, size):
    """Draw round dots with smooth edges."""
    sheet = np.zeros((size, size))
    reach = int(np.ceil(r.max())) + 1
    for ox in range(-reach, reach + 1):
        for oy in range(-reach, reach + 1):
            px, py = np.floor(x).astype(int) + ox, np.floor(y).astype(int) + oy
            cover = np.clip(r + 0.5 - np.hypot(px + 0.5 - x, py + 0.5 - y), 0, 1)
            ok = (px >= 0) & (px < size) & (py >= 0) & (py < size)
            np.maximum.at(sheet, (py[ok], px[ok]), cover[ok])
    return sheet


def draw(name):
    source, size, radius, share, gamma = DIAGRAMS[name]
    rng = np.random.default_rng(61)
    gray = cv2.imread(str(SKY / f"{source}.webp"), cv2.IMREAD_GRAYSCALE)
    gray = cv2.resize(gray, (GRID, GRID), interpolation=cv2.INTER_CUBIC)
    ink = np.clip((250 - gray.astype(np.float32)) / 235, 0, 1)
    ink = np.where(ink > 0.035, ink**gamma, 0)
    k = size / GRID
    if name == "moon":
        ink[ink < 0.17**gamma] = 0  # the construction arc behind the phases
        for sx, sy, arm in STARS:
            cv2.circle(ink, (round(sx * GRID), round(sy * GRID)), round(arm * 1.45 * GRID), 0, -1)
        # The ticks where that arc meets the horizon.
        ink[int(0.44 * GRID) : int(0.51 * GRID), np.r_[: int(0.13 * GRID), int(0.82 * GRID) : GRID]] = 0
    dots = settle(ink, radius / k, share, rng) * k
    x, y = dots.T + 0.5 * k
    # A hand never presses exactly the same twice.
    r = radius * np.clip(rng.normal(1, 0.09, len(x)), 0.78, 1.22)
    if name == "moon":
        sx, sy, sr = np.array([dot for one in STARS for dot in star(*one)]).T
        x, y, r = np.r_[x, sx * size], np.r_[y, sy * size], np.r_[r, sr * radius]
    page = np.rint(255 * (1 - 0.93 * stamp(x, y, r, size))).astype(np.uint8)
    edges = np.concatenate([page[0], page[-1], page[:, 0], page[:, -1]])
    assert edges.min() == 255, "Ink on the edge"
    OUT.mkdir(exist_ok=True)
    target = OUT / f"{name}.webp"
    target.write_bytes(cv2.imencode(".webp", page, [cv2.IMWRITE_WEBP_QUALITY, 82])[1].tobytes())
    DOTS.mkdir(parents=True, exist_ok=True)
    np.savez(DOTS / f"{name}.npz", x=x / size, y=y / size, r=r / size)
    print(f"{name}: {len(x)} dots, {size}px, {target.stat().st_size} bytes, ink {1 - page.mean() / 255:.3f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*", metavar="name")
    for one in parser.parse_args().names or DIAGRAMS:
        draw(one)
