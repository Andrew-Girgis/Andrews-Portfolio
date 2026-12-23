# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93", "scikit-image==0.26.0", "scipy==1.17.0"]
# ///
"""Animate the Gestural Pen and Stippling Icarus plates locally, with no paid calls.

Every frame moves the marks of the finished drawing itself, so the last frame is the plate.
Stippling moves whole dots: they never blur, scale or fade. Gestural Pen draws each stroke
outwards from the figure's heart, over a few searching lines, while it climbs. Needs FFmpeg with libx264 and ffprobe.

uv run scripts/draw-figure-video.py stipple
uv run scripts/draw-figure-video.py gesture

Writes <style>.mp4 with contact and proof sheets to ~/.local/share/Andrews-Portfolio/motion-61.
Review them, then copy the clip to public/sketches/motion/icarus-<style>.mp4.
"""

import argparse
import importlib.util
from pathlib import Path

import cv2
import numpy as np
from skimage.feature import peak_local_max
from skimage.graph import MCP_Geometric
from skimage.segmentation import watershed

ROOT = Path(__file__).resolve().parents[1]
WORK = Path.home() / ".local/share/Andrews-Portfolio/motion-61"
W, H, FPS, COUNT, HOLD = 1024, 1536, 24, 72, 3

# Reuse the encoder and the checks that the generated clips pass.
spec = importlib.util.spec_from_file_location("figure_video", ROOT / "scripts/generate-figure-video.py")
video = importlib.util.module_from_spec(spec)
spec.loader.exec_module(video)


def smooth(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def keys(t, *points):
    """Smooth curve through (time, value) points with a flat start and end."""
    times, values = np.array(points).T
    i = int(np.clip(np.searchsorted(times, t) - 1, 0, len(times) - 2))
    return values[i] + (values[i + 1] - values[i]) * smooth(times[i], times[i + 1], t)


def turn(x, y, pivot, degrees):
    a = np.radians(degrees)
    dx, dy = x - pivot[0], y - pivot[1]
    return pivot[0] + dx * np.cos(a) - dy * np.sin(a), pivot[1] + dx * np.sin(a) + dy * np.cos(a)


class Pose:
    """Where each mark of the finished drawing sits at time t (seconds)."""

    SHOULDER, REACH, HIP, FOOT = (530, 535), (762, 500), (650, 850), (150, 1420)

    def __init__(self, x, y):
        self.x, self.y = x, y
        # The near wing fans about the shoulder; the trailing arm marks its lower edge.
        dx, dy = x - self.SHOULDER[0], y - self.SHOULDER[1]
        bearing = np.degrees(np.arctan2(-dy, -dx))  # 0 points left, positive is up
        self.wing = smooth(-26, 14, bearing) * (1 - smooth(100, 125, bearing)) * smooth(30, 190, np.hypot(dx, dy)) * (x < 530)
        self.far = smooth(590, 640, x) * (1 - smooth(740, 790, x)) * (1 - smooth(395, 470, y))
        self.far *= ~((x > 480) & (x < 685) & (y > 365))
        self.arm = smooth(735, 830, x) * (1 - smooth(470, 560, y))
        self.legs = smooth(860, 1250, y) * (x < 660 - (y - 1000) * 0.35)
        self.cloth = (1 - smooth(150, 470, x)) * smooth(740, 860, y) * (1 - smooth(1180, 1260, y))
        self.feather = (x > 300 + (y < 1260) * 180 + (y < 1100) * 150) & (y > 960 + (x < 700) * 20)

    def at(self, t):
        x, y = self.x, self.y
        beat = keys(t, (0, 24), (0.75, -15), (1.6, 6), (2.5, 0))
        x, y = turn(x, y, self.SHOULDER, beat * self.wing)
        x, y = turn(x, y, (690, 440), -0.6 * beat * self.far)
        x, y = turn(x, y, self.REACH, keys(t, (0, 38), (1.9, 0)) * self.arm)
        x, y = turn(x, y, self.HIP, keys(t, (0, -15), (1.9, 0)) * self.legs * ~self.feather)
        ripple = keys(t, (0, 1), (2.6, 0)) * self.cloth * ~self.feather
        phase = self.x / 75 + self.y / 160 + t * 5
        x, y = x + 9 * ripple * np.sin(phase), y + 26 * ripple * np.cos(phase)
        # Loose feathers drop away from the wing beat.
        fall = keys(t, (0.2, 1), (2.6, 0)) * self.feather
        x, y = x - 60 * fall * np.sin(t * 3), y - 230 * fall
        # The climb: the figure starts small, low and close to its trailing foot.
        size = keys(t, (0, 0.68), (0.9, 0.86), (2.1, 1))
        x, y = self.FOOT[0] + (x - self.FOOT[0]) * size, self.FOOT[1] + (y - self.FOOT[1]) * size
        # Bend a wide wing beat along the edge of the sheet instead of cutting it off.
        x, y = (np.where(v < 18, 6 + 12 * np.exp(np.minimum(v - 18, 0) / 12), v) for v in (x, y))
        return x, y, size


def splat(x, y, ink):
    """Draw every ink pixel at its new, fractional position."""
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    sheet = np.zeros(W * H)
    for ox, oy, share in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        px, py = x0 + ox, y0 + oy
        ok = (px >= 0) & (px < W) & (py >= 0) & (py < H)
        sheet += np.bincount(py[ok] * W + px[ok], ink[ok] * share[ok], W * H)
    page = np.rint(255 - np.clip(sheet, 0, 255)).astype(np.uint8).reshape(H, W)
    small = cv2.resize(page, (640, 960), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(small, cv2.COLOR_GRAY2BGR)


def spread(x, y, noise):
    """0 at the heart, 1 at the wing tips and feet, a little uneven."""
    return np.clip(np.hypot(x - 640, (y - 600) * 0.75) / 660 + noise, 0, 1)


def stipple(gray, rng):
    ink = 255.0 - gray
    mask = ink > 40
    # Separate touching dots, so each one travels alone.
    depth = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), 0.9)
    # A shallow ripple gives solid shadows their own dots, about five pixels apart.
    gy, gx = np.mgrid[:H, :W]
    ripple = np.cos(gx * 1.25 + 2 * np.sin(gy / 31)) * np.cos(gy * 1.25 + 2 * np.sin(gx / 37))
    depth += 9 * ripple.astype(np.float32) * (depth > 190)
    peaks = peak_local_max(depth, min_distance=2, labels=mask.astype(int), exclude_border=False)
    markers = np.zeros(gray.shape, int)
    markers[tuple(peaks.T)] = np.arange(1, len(peaks) + 1)
    cell = watershed(-depth, markers)
    ys, xs = np.nonzero((ink > 0) & (cell > 0))
    who = cell[ys, xs] - 1
    count = np.maximum(np.bincount(who, minlength=len(peaks)), 1)
    cx, cy = (np.bincount(who, v, len(peaks)) / count for v in (xs, ys))
    print(f"{len(peaks)} dots")
    core = np.hypot(xs - cx[who], ys - cy[who]) < 2.7
    pose = Pose(cx, cy)
    # A third of the dots carry the first pose. The rest rise to meet it.
    first = rng.random(len(peaks)) < 0.34
    arrive = np.where(first, 0, 0.1 + 1.75 * spread(cx, cy, rng.normal(0, 0.13, len(peaks))))
    flight = rng.uniform(0.45, 0.8, len(peaks))
    angle, reach = rng.normal(2.25, 0.42, len(peaks)), rng.gamma(3, 42, len(peaks))
    for i in range(COUNT - HOLD):
        t = i / FPS
        x, y, _ = pose.at(t)
        left = 1 - np.clip((t - arrive) / flight, 0, 1)
        left = np.where(first, 0, left**3)
        x, y = x + np.cos(angle) * reach * left, y + np.sin(angle) * reach * left
        inside = (x > 14) & (x < W - 14) & (y > 14) & (y < H - 14)
        # A dot stays round until its neighbours have landed around it.
        landed = t >= arrive + flight if t < 2.6 else np.full(len(peaks), True)
        seen = ((first | (t >= arrive)) & inside)[who] & (core | (landed & ~first | (t >= 2.2))[who])
        yield splat((xs + (x - cx)[who])[seen], (ys + (y - cy)[who])[seen], ink[ys, xs][seen])


def curve(points):
    """Catmull-Rom curve through the points, sampled about twice per pixel."""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        u = np.linspace(0, 1, int(2 * np.hypot(*(c - b))) + 2)[:-1, None]
        out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3))
    return np.concatenate(out)


# The first lines on the sheet: the line of action, then the reach of each limb.
SEARCH = (
    (0.00, ((120, 1440), (330, 1130), (590, 880), (700, 690), (720, 560), (650, 450))),
    (0.04, ((640, 575), (750, 500), (860, 360), (975, 175))),
    (0.08, ((560, 560), (440, 420), (330, 230), (70, 30))),
    (0.16, ((590, 520), (420, 640), (130, 770))),
    (0.20, ((720, 800), (480, 790), (250, 850), (50, 1050))),
    (0.26, ((520, 600), (350, 560), (150, 420), (30, 180))),
    (0.12, ((660, 400), (600, 370), (520, 430), (550, 515), (640, 500), (668, 420), (610, 372))),
    (0.30, ((700, 860), (560, 1010), (330, 1230), (90, 1350))),
)


def gesture(gray, rng):
    ink = 255.0 - gray
    # The pen runs quickly along ink and slowly over blank paper, so each line grows from end to end.
    uneven = cv2.GaussianBlur(rng.normal(0, 1, gray.shape), (0, 0), 14)
    cost = np.where(ink > 60, 1.0, 5.0) * np.exp(0.55 * uneven / uneven.std())
    travel, _ = MCP_Geometric(cost).find_costs([(430, 620), (560, 700), (800, 705)])
    ys, xs = np.nonzero(ink)
    drawn = travel[ys, xs]
    drawn = 2.2 * (drawn / drawn.max()) - 0.3
    pose = Pose(xs.astype(float), ys.astype(float))
    lines = []
    for start, points in SEARCH:
        path = curve(points)
        # A second, looser pass beside the first.
        again = curve(np.array(points) + rng.normal(0, 11, (len(points), 2)))
        run = np.linspace(0, 1, len(path))
        weight = 72 * np.sin(np.pi * np.clip(run, 0.02, 0.98)) ** 0.7
        for dx, dy in ((0, 0), (1, 0), (0, 1)):
            lines.append((path[:, 0] + dx, path[:, 1] + dy, weight, start + 0.28 * run))
        run = np.linspace(0, 1, len(again))
        lines.append((again[:, 0], again[:, 1], 80 * np.sin(np.pi * run), start + 0.12 + 0.28 * run))
    lx, ly, weight, when = (np.concatenate(v) for v in zip(*lines))
    search = Pose(lx, ly)
    for i in range(COUNT - HOLD):
        t = i / FPS
        x, y, size = pose.at(t)
        line = ink[ys, xs] * np.clip((t - drawn) * FPS, 0, 1) * size
        # The clip opens with the first lines already down. They lift off as the figure replaces them.
        sx, sy, _ = search.at(t)
        light = weight * np.clip((t + 0.3 - when) * FPS, 0, 1) * (1 - smooth(0.6, 1.5, t - when))
        yield splat(np.r_[x, sx], np.r_[y, sy], np.r_[line, light])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("style", choices=("gesture", "stipple"))
    style = parser.parse_args().style
    video.private(WORK)
    plate, _ = video.load(video.ART / style / "icarus.webp")
    gray = cv2.cvtColor(plate, cv2.COLOR_BGR2GRAY)
    final = cv2.resize(plate, (640, 960), interpolation=cv2.INTER_AREA)
    moving = {"gesture": gesture, "stipple": stipple}[style](gray, np.random.default_rng(61))
    frames = np.stack([*moving, *[final] * HOLD])
    print(f"Last moving frame differs from the plate by {cv2.absdiff(frames[-HOLD - 1], final).mean():.3f}/255")
    prefix = WORK / style
    for crf in range(19, 40):
        video.encode(frames, crf, prefix.with_suffix(".mp4"))
        size = prefix.with_suffix(".mp4").stat().st_size
        if size <= 600_000:
            break
    print(f"CRF {crf}: {size} bytes")
    actual = video.verify(prefix.with_suffix(".mp4"), frames)
    if actual is None:
        raise SystemExit("The clip does not land on the plate.")
    video.sheets(prefix, actual, final)


if __name__ == "__main__":
    main()
