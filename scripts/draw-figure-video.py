# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93", "scikit-image==0.26.0", "scipy==1.17.0"]
# ///
"""Animate the Stippling drawings locally, with no paid calls.

Every frame moves the dots of the finished drawing itself, so the last frame is the still. Dots
never blur, scale or fade: they gather and settle. Each figure has a movement that suits its myth,
and the diagrams turn along their own circles. Needs FFmpeg with libx264 and ffprobe.

uv run scripts/draw-figure-video.py icarus     # or odysseus, prometheus, sisyphus
uv run scripts/draw-figure-video.py sphere     # or moon, orbit, sun; run stipple-diagrams.py first

Writes <name>.mp4 with contact and proof sheets to ~/.local/share/Andrews-Portfolio/stipple-61/motion.
Review them, then copy figures to public/sketches/motion/<name>-stipple.mp4 and diagrams to
public/sketches/motion/stipple-<name>.mp4.
"""

import argparse
import importlib.util
from pathlib import Path

import cv2
import numpy as np
from skimage.feature import peak_local_max
from skimage.segmentation import watershed

ROOT = Path(__file__).resolve().parents[1]
WORK = Path.home() / ".local/share/Andrews-Portfolio/stipple-61/motion"
W, H, FPS, COUNT, HOLD = 1024, 1536, 24, 72, 3

# Reuse the encoder and the checks that the generated clips pass.
def script(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / f"scripts/{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


video = script("generate-figure-video")
diagrams = script("stipple-diagrams")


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


def resize(x, y, pivot, size):
    return pivot[0] + (x - pivot[0]) * size, pivot[1] + (y - pivot[1]) * size


class Icarus:
    """The climb: wings beat, legs trail, loose feathers fall.

    Each figure class says where every dot of the finished drawing sits at time t (seconds),
    when each dot arrives (0 to 1) and which way it drifts in.
    """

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
        return x, y

    def order(self):
        """0 at the heart, 1 at the wing tips and feet."""
        return np.hypot(self.x - 640, (self.y - 600) * 0.75) / 660

    def drift(self, rng):
        n = len(self.x)
        angle, reach = rng.normal(2.25, 0.42, n), rng.gamma(3, 42, n)
        return np.cos(angle) * reach, np.sin(angle) * reach


class Odysseus:
    """A swell lifts the prow. The crew of dots rises out of the sea, and the stars come out last."""

    KEEL = (430, 1290)

    def __init__(self, x, y):
        self.x, self.y = x, y
        self.stars = (x > 820) & (y < 240)
        self.foam = (y > 1290) & (x > 560 + (y < 1400) * 80)
        self.cloth = (1 - smooth(120, 430, x)) * smooth(360, 440, y) * (1 - smooth(900, 1010, y))
        self.sail = (1 - smooth(250, 330, x)) * (1 - smooth(330, 400, y)) * smooth(60, 200, y)

    def at(self, t):
        x, y = self.x, self.y
        calm = keys(t, (0, 1), (2.6, 0))
        phase = x / 85 - y / 210 + t * 4.4
        x, y = x + 10 * calm * self.cloth * np.sin(phase), y + 26 * calm * self.cloth * np.cos(phase)
        x = x - 34 * calm * self.sail * np.sin(t * 2.6 + y / 260)
        # The bow drops into the trough, climbs the next wave and levels out.
        pitch = keys(t, (0, 9), (1.15, -6), (2.0, 1.6), (2.6, 0))
        heave = keys(t, (0, 84), (1.25, -34), (2.05, 9), (2.6, 0))
        sx, sy = turn(x, y, self.KEEL, pitch)
        sx, sy = resize(sx, sy + heave, self.KEEL, keys(t, (0, 0.8), (1.9, 1)))
        # Foam runs along the hull with the wave instead of tilting with it.
        roll = self.x / 60 - t * 6
        fx = self.x + calm * (-90 + 26 * np.cos(roll))
        fy = self.y + heave * 0.5 - calm * (20 + 38 * np.sin(roll))
        x, y = np.where(self.foam, fx, sx), np.where(self.foam, fy, sy)
        return np.where(self.stars, self.x, x), np.where(self.stars, self.y, y)

    def order(self):
        rise = np.clip((1430 - self.y) / 1290, 0, 1)
        return np.where(self.stars, 0.92, 0.06 + 0.8 * rise)

    def drift(self, rng):
        # Dots leave the crest of a wave below and rise into place.
        n = len(self.x)
        crest = 1400 - 60 * np.sin(self.x / 95)
        up = np.clip(crest - self.y, 0, None) * rng.uniform(0.18, 0.5, n) + rng.gamma(2, 22, n)
        return np.where(self.stars, 0, rng.normal(-46, 60, n)), np.where(self.stars, 0, up)


class Prometheus:
    """Firelight: the flame catches first, then its sparks fly out and find the striding figure."""

    FLAME, FOOT = (795, 420), (870, 1400)

    def __init__(self, x, y):
        self.x, self.y = x, y
        # The flame, its loops and its sparks; the raised hand stays with the body.
        hand = (np.hypot(x - 760, y - 265) < 105) & (y > 215 - (x < 850) * 30)
        self.fire = ((y < 440) & (x > 760) & ~hand) | ((y < 205) & (x > 540)) | ((y < 270) & (x > 440) & (x < 700) & (y < 215 + 40 * (x > 640)))
        self.height = np.clip((440 - y) / 430, 0, 1)
        self.cloth = (1 - smooth(150, 430, x)) * smooth(240, 330, y) * (1 - smooth(1080, 1170, y))
        self.ground = y > np.interp(x, (0, 260, 420, 600, 760, 1024), (1225, 1290, 1330, 1385, 1440, 1440))

    def at(self, t):
        x, y = self.x, self.y
        calm = keys(t, (0, 1), (2.6, 0))
        phase = x / 90 + y / 170 + t * 5
        x, y = x + 12 * calm * self.cloth * np.sin(phase), y + 28 * calm * self.cloth * np.cos(phase)
        # One long stride down the crag, weight falling on the front foot.
        lean = keys(t, (0, -11), (1.2, 3), (2.2, 0))
        x, y = turn(x, y, self.FOOT, lean * ~self.ground)
        size = keys(t, (0, 0.76), (0.9, 0.88), (2.1, 1))
        x, y = resize(x, y, (520, 1430), size)
        # The flame licks from side to side, more at its tip, and stretches as it catches.
        lick = self.fire * self.height * keys(t, (0, 1), (1.7, 0.55), (2.6, 0))
        x = x + lick * (58 * np.sin(t * 8.5 - self.y / 62) + 22 * np.sin(t * 13 + self.y / 40))
        y = y + self.fire * self.height * 150 * keys(t, (0, 1), (0.45, 0.35), (0.8, 0.6), (1.7, 0))
        return x, y

    def order(self):
        away = np.hypot(self.x - self.FLAME[0], (self.y - self.FLAME[1]) * 0.8) / 1010
        return np.where(self.fire, 0.24 * self.height, 0.08 + 0.92 * away)

    def drift(self, rng):
        # Sparks start part of the way back to the flame, scattered and a little high.
        n = len(self.x)
        back = np.where(self.fire, 0, rng.uniform(0.1, 0.42, n))
        dx = (self.FLAME[0] - self.x) * back + rng.normal(0, 44, n)
        dy = (self.FLAME[1] - self.y) * back + rng.normal(0, 44, n) - rng.gamma(2, 14, n) + 60 * self.fire
        return dx, dy


class Sisyphus:
    """Two heaves uphill with a slip between them. The boulder rolls and dust falls down the slope."""

    HIP, STONE = (520, 760), (985, 470)

    def __init__(self, x, y):
        self.x, self.y = x, y
        slope = 1395 - (x - 40) * 0.66
        self.ground = (y > slope - 20) & ~((y < slope + 60) & (x < 215)) & ~((x > 510) & (x < 690) & (y < 1106 - (x - 518) * 0.33))
        edge = np.interp(y, (60, 200, 400, 480, 640, 760, 860), (900, 690, 600, 625, 625, 715, 860))
        arms = np.zeros(len(x), bool)
        for (ax, ay), (bx, by) in (((540, 545), (640, 480)), ((640, 480), (715, 400)), ((560, 580), (700, 590)), ((700, 590), (800, 510))):
            along = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
            arms |= np.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)) < 44
        self.stone = (x > edge) & ~arms & ~self.ground
        self.body = ~self.stone & ~self.ground
        self.upper = self.body * (1 - smooth(690, 860, y))
        self.legs = self.body * smooth(860, 1200, y) * (x < 420)
        self.cloth = self.body * (1 - smooth(140, 330, x)) * smooth(470, 540, y) * (1 - smooth(1010, 1080, y))

    def at(self, t):
        x, y = self.x, self.y
        calm = keys(t, (0, 1), (2.6, 0))
        phase = x / 80 + y / 170 + t * 4.5
        x, y = x + 8 * calm * self.cloth * np.sin(phase), y + 22 * calm * self.cloth * np.cos(phase)
        # He gathers himself low, then drives upwards.
        effort = keys(t, (0, 1), (0.8, 0.25), (1.2, 0.6), (2.3, 0))
        x, y = turn(x, y, self.HIP, 4 * effort * self.upper)
        x, y = turn(x, y, (440, 960), -5 * effort * self.legs)
        # A small turn: a full roll would tear the stone away from his hands.
        climb = keys(t, (0, 1), (0.8, 0.42), (1.15, 0.52), (2.35, 0))
        x, y = turn(x, y, self.STONE, -9 * climb * self.stone)
        moving = ~self.ground
        return x - 176 * climb * moving, y + 116 * climb * moving

    def order(self):
        return np.where(self.ground, 0.25 + 0.5 * self.x / 1024, np.hypot(self.x - 690, (self.y - 520) * 0.85) / 860)

    def drift(self, rng):
        n = len(self.x)
        angle, reach = rng.normal(2.56, 0.3, n), rng.gamma(3, 40, n)
        return np.cos(angle) * reach, np.sin(angle) * reach


FIGURES = {"icarus": Icarus, "odysseus": Odysseus, "prometheus": Prometheus, "sisyphus": Sisyphus}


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


def figure(name, gray, rng):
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
    pose = FIGURES[name](cx, cy)
    # A third of the dots carry the first pose. The rest rise to meet it.
    first = rng.random(len(peaks)) < 0.34
    arrive = np.where(first, 0, 0.1 + 1.75 * np.clip(pose.order() + rng.normal(0, 0.13, len(peaks)), 0, 1))
    flight = rng.uniform(0.45, 0.8, len(peaks))
    dx, dy = pose.drift(rng)
    for i in range(COUNT - HOLD):
        t = i / FPS
        x, y = pose.at(t)
        left = 1 - np.clip((t - arrive) / flight, 0, 1)
        left = np.where(first, 0, left**3)
        x, y = x + dx * left, y + dy * left
        inside = (x > 14) & (x < W - 14) & (y > 14) & (y < H - 14)
        # The page expects clean white corners.
        inside &= (np.minimum(x, W - x) > 34) | (np.minimum(y, H - y) > 34)
        # A dot stays round until its neighbours have landed around it.
        landed = t >= arrive + flight if t < 2.6 else np.full(len(peaks), True)
        seen = ((first | (t >= arrive)) & inside)[who] & (core | (landed & ~first | (t >= 2.2))[who])
        yield splat((xs + (x - cx)[who])[seen], (ys + (y - cy)[who])[seen], ink[ys, xs][seen])


# How each diagram's dots travel: centre, tilt and squash of the circles they follow, the turn in
# degrees at the centre and at the edge, and how far they start from the centre (1 is in place).
DIAGRAMS = {
    "sphere": ((0.487, 0.45), 0, 1, (-150, -70), 1.12),
    "orbit": ((0.4365, 0.4875), -19, 0.4, (-330, -80), 1),
    "moon": ((0.4735, 0.545), 0, 1, (-20, -115), 1.06),
    "sun": ((0.5145, 0.4865), 0, 1, (0, 14), 0.42),
}


def diagram(name, rng):
    """Turn whole dots along the diagram's own circles until they line up."""
    dots = np.load(diagrams.DOTS / f"{name}.npz")
    size = diagrams.DIAGRAMS[name][1]
    (cx, cy), tilt, squash, (inner, outer), start = DIAGRAMS[name]
    x, y = turn(dots["x"] - cx, dots["y"] - cy, (0, 0), -tilt)
    y = y / squash
    radius, angle = np.hypot(x, y), np.arctan2(y, x)
    far = np.clip(radius / np.quantile(radius, 0.98), 0, 1)
    n = len(x)
    first = rng.random(n) < 0.3
    arrive = np.where(first, 0, np.clip(0.05 + 0.75 * far + rng.normal(0, 0.12, n), 0, 1.05))
    land = np.clip(arrive + rng.uniform(0.6, 1.0, n), 1.0, 1.9)
    sweep = np.radians(inner + (outer - inner) * far) * rng.uniform(0.75, 1.25, n)
    pull = start + (1 - start) * 0.3 * rng.random(n) + rng.normal(0, 0.02, n)
    for i in range(66 - HOLD):
        t = i / 30
        left = (1 - np.clip((t - arrive) / (land - arrive), 0, 1)) ** 3
        a, r = angle + sweep * left, radius * (1 + (pull - 1) * left)
        px, py = turn(r * np.cos(a), r * np.sin(a) * squash, (0, 0), tilt)
        px, py = (px + cx) * size, (py + cy) * size
        seen = (t >= arrive) & (np.minimum(px, py) > 9) & (np.maximum(px, py) < size - 9)
        page = 1 - 0.93 * diagrams.stamp(px[seen], py[seen], dots["r"][seen] * size, size)
        yield cv2.cvtColor(np.rint(255 * cv2.resize(page, (640, 640), interpolation=cv2.INTER_AREA)).astype(np.uint8), cv2.COLOR_GRAY2BGR)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name", choices=(*FIGURES, *DIAGRAMS))
    name = parser.parse_args().name
    video.private(WORK)
    plate, _ = video.load(video.ART / "stipple" / f"{name}.webp")
    rng = np.random.default_rng(61)
    if name in FIGURES:
        fps, limit = FPS, 600_000
        moving = figure(name, cv2.cvtColor(plate, cv2.COLOR_BGR2GRAY), rng)
    else:
        fps, limit = 30, 400_000
        moving = diagram(name, rng)
    final = cv2.resize(plate, video.dimensions(plate), interpolation=cv2.INTER_AREA)
    frames = np.stack([*moving, *[final] * HOLD])
    print(f"Last moving frame differs from the plate by {cv2.absdiff(frames[-HOLD - 1], final).mean():.3f}/255")
    target = WORK / f"{name}.mp4"
    # Find the best quality that fits.
    low, high = 19, 44
    while low < high:
        crf = (low + high) // 2
        video.encode(frames, crf, target, fps)
        low, high = (low, crf) if target.stat().st_size <= limit else (crf + 1, high)
    video.encode(frames, low, target, fps)
    print(f"{name}: CRF {low}, {target.stat().st_size} bytes")
    actual = video.verify(target, frames, fps)
    if actual is None:
        raise SystemExit("The clip does not land on the plate.")
    video.sheets(WORK / name, actual, final)


if __name__ == "__main__":
    main()
