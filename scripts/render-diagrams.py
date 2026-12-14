"""Blender 5.2.3 LTS + FFmpeg (libx264). No add-ons, downloads or API calls.

    blender -b --python-exit-code 1 -P scripts/render-diagrams.py
    blender -b --python-exit-code 1 -P scripts/render-diagrams.py -- orbit fineliner-moon
    blender -b --python-exit-code 1 -P scripts/render-diagrams.py -- --verify

Outputs go to /tmp/diagrams-48/, never directly to public/. Each proof shows
frames 1, 16, 34, 65 and the static WebP on parchment and charcoal. All drawing
coordinates are in native WebP pixels before the journal applies its CSS tilt.
"""

import argparse
import json
import subprocess
import sys
from itertools import pairwise
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

ART = Path(__file__).resolve().parents[1] / "public/sketches"
OUT = Path("/tmp/diagrams-48")
OUT.mkdir(exist_ok=True)
SIZE, LAST, FPS = 640, 66, 30


def ffmpeg(*args, data=None):
    return subprocess.check_output(["ffmpeg", "-v", "error", "-y", *args], input=data)


def grey(path, size):
    raw = ffmpeg(
        "-i",
        str(path),
        "-vf",
        f"scale={size}:{size}:flags=lanczos",
        "-frames:v",
        "1",
        "-pix_fmt",
        "gray",
        "-f",
        "rawvideo",
        "-",
    )
    return np.frombuffer(raw, "u1").reshape(size, size)


def save(path, pixels):
    h, w = pixels.shape[:2]
    fmt = "rgb24" if pixels.ndim == 3 else "gray"
    ffmpeg(
        "-f",
        "rawvideo",
        "-pix_fmt",
        fmt,
        "-s",
        f"{w}x{h}",
        "-i",
        "-",
        "-frames:v",
        "1",
        str(path),
        data=pixels.tobytes(),
    )


def setup(n):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.max_bounces = 0
    scene.cycles.use_denoising = scene.cycles.use_adaptive_sampling = False
    scene.cycles.pixel_filter_type = "BOX"
    # Cycles must upload the new hatch and pen textures on every exposure.
    scene.render.use_persistent_data = False
    scene.render.resolution_x = scene.render.resolution_y = SIZE * 2
    scene.render.resolution_percentage = 100
    scene.render.fps, scene.frame_end = FPS, LAST
    scene.view_settings.view_transform = "Raw"
    scene.render.dither_intensity = 0
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.color_depth = "PNG", "BW", "8"
    settings.compression = 10
    scene.world = bpy.data.worlds.new("Paper")
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (1, 1, 1, 1)
    camera = bpy.data.cameras.new("Copperplate")
    camera.type, camera.ortho_scale, camera.clip_end = "ORTHO", n, 4000
    scene.camera = bpy.data.objects.new("Registration camera", camera)
    scene.collection.objects.link(scene.camera)
    scene.camera.location = (0, 0, 1800)
    return scene


def point(x, y, z=0):
    return Vector((x - N / 2, N / 2 - y, z))


def rotate(angle, axis="Z"):
    return Matrix.Rotation(radians(angle), 4, axis)


def pivot(obj, centre, motion, destination=None):
    obj.matrix_world = (
        Matrix.Translation(destination if destination is not None else centre)
        @ motion
        @ Matrix.Translation(-centre)
    )


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def coat(image, pixels):
    rgba = np.ones((*pixels.shape, 4), dtype="f")
    rgba[:, :, :3] = pixels[::-1, :, None]
    image.pixels.foreach_set(rgba.ravel())
    image.update()


def surface(name, pixels, x, y, z, overprint):
    """A ruled surface with an orthographic UV projection of the artist's ink."""
    h, w = x.shape
    vertices = [point(a, b, c) for a, b, c in zip(x.flat, y.flat, z.flat)]
    faces = [(k, k + w, k + w + 1, k + 1) for k in range((h - 1) * w) if k % w != w - 1]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        i = loop.vertex_index
        uv.data[loop.index].uv = (x.flat[i] / N, 1 - y.flat[i] / N)
    mat = bpy.data.materials.new(name)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.new(name, N, N, alpha=False)
    tex.image.colorspace_settings.name = "Non-Color"
    tex.extension = "EXTEND"
    coat(tex.image, pixels)
    # Transparent ink multiplies the paper behind a cutout. Opaque ink on
    # the globes hides orbital marks on the far side of each globe.
    shader = nodes.new("ShaderNodeBsdfTransparent" if overprint else "ShaderNodeEmission")
    link(tex.outputs["Color"], shader.inputs[0])
    link(shader.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj, tex.image


def sheet(name, pixels, bounds=None, height=None, overprint=False):
    l, t, r, b = bounds or (0, 0, N, N)
    x, y = np.meshgrid([l, r], [t, b])
    return surface(name, pixels, x, y, height(x, y) if height else np.zeros_like(x), overprint)


def dome(name, pixels, cx, cy, rx, ry, depth, relief=0, overprint=False):
    # Concentric quadrilaterals follow the limb. The final projection is 1:1
    # even for the asymmetric discs and the very narrow horns of the moons.
    angle, radius = np.meshgrid(np.linspace(0, 2 * np.pi, 161), np.linspace(0.00001, 1, 25 if relief else 2))
    return surface(
        name,
        pixels,
        cx + rx * radius * np.cos(angle),
        cy + ry * radius * np.sin(angle),
        depth + relief * np.sqrt(1 - radius**2),
        overprint,
    )[0]


def stars(points):
    marks = []
    for x, y, radius, delay in points:
        star = dome("Compass star", original, x, y, radius, radius, 180)
        marks.append((star, point(x, y, 180), delay))

    def turn(t):
        for star, centre, delay in marks:
            phase = smooth((t - delay) / 0.54)
            size = 0.35 + 0.65 * phase + 0.24 * sin(np.pi * phase)
            pivot(star, centre, rotate(65 * (1 - phase)) @ Matrix.Scale(size, 4))

    return turn


def lunar():
    # Leave the two compass sweeps and registration marks on the paper.
    phases = [
        (122, 198, 23),
        (165, 148, 24),
        (227, 106, 29),
        (300, 85, 32),
        (373, 106, 29),
        (434, 148, 24),
        (477, 199, 24),
    ]
    sky = original.copy()
    mask = (Y > 228) & (Y < 542) & (X > 90) & (X < 500) & (np.hypot(X - 300, Y - 204) > 35)
    sky[mask] = 1
    crescent = np.where(mask, original, 1)
    body = dome("Cratered crescent", crescent, 295, 341, 225, 225, 0, 126, overprint=True)
    for x, y, radius in phases:
        sky[np.hypot(X - x, Y - y) < radius] = 1
    sky[np.hypot(X - 300, Y - 204) < 35] = 1
    sheet("Compass arcs", sky, height=lambda x, y: x * 0 - 80)
    turn = stars([(300, 204, 34, 0.22)])
    # The terminator follows a circular cross-section of each small globe.
    # Alternate fine and broad hatch cuts instead of a digital black gradient.
    phases_ink = np.ones_like(original)
    cuts = 0.15 + 0.23 * (np.cos(2.6 * X + 0.8 * Y) > 0.25) + 0.09 * (np.sin(3 * Y - X) > 0.6)
    for x, y, r in phases:
        inside = np.hypot(X - x, Y - y) < r
        phases_ink[inside] = original[inside]
    _, chart = sheet("Seven phases", phases_ink, (90, 50, 505, 225), lambda x, y: 150 + 0 * x, overprint=True)

    def pose(t, brake):
        pivot(body, point(295, 341), rotate(-26 * brake) @ rotate(12 * brake, "Y"))
        turn(t)
        ink = phases_ink.copy()
        for i, (x, y, r) in enumerate(phases):
            if i in (0, 6):  # engraved slivers have no unlit globe to shade
                continue
            rows = np.s_[y - r : y + r, x - r : x + r]
            u, v = (X[rows] - x) / r, (Y[rows] - y) / r
            edge = 2 * smooth((t - 0.085 * (i - 1)) / 0.46) - 1
            limb = np.sqrt(np.maximum(0, 0.80 - v * v))
            shade = smooth((u - edge * limb) * 9) * smooth((limb - abs(u)) * 17)
            ink[rows] *= 1 - cuts[rows] * shade
        coat(chart, ink)

    return pose


def orrery():
    # Each trail runs backwards from its measured stop along a different
    # engraved ellipse. Restore the hairlines behind the nine moving discs.
    tracks = [
        (3.6, [(324.3, 301.5), (331, 295), (327, 289), (312, 291)]),
        (5.9, [(220.3, 325.9), (217, 332), (225, 334), (243, 330)]),
        (3.6, [(197.8, 336), (194, 346), (211, 344), (232, 341)]),
        (5.8, [(346.8, 297.8), (361, 284), (351, 271), (320, 275)]),
        (16.8, [(384.5, 287), (396, 264), (381, 249), (340, 250)]),
        (10.9, [(151.7, 362.9), (161, 381), (192, 381), (232, 371)]),
        (14.6, [(447.7, 263.7), (453, 240), (437, 230), (406, 229)]),
        (7.4, [(498, 241), (486, 232), (477, 222), (460, 217)]),
        (5.7, [(532, 222), (527, 213), (520, 208), (507, 203)]),
    ]
    # The two smallest bodies share the innermost construction lines.
    paths = original.copy()
    planets = []
    for i, (radius, path) in enumerate(tracks):
        x, y = path[0]
        dx, dy = X - x, Y - y
        mask = np.hypot(dx, dy) < radius
        obj = dome("Planet", original, x, y, radius, radius, 600, radius)
        if i == 6:
            # Saturn's thin inclined band is wider than its globe.
            a = radians(24)
            u, v = dx * cos(a) - dy * sin(a), dy * cos(a) + dx * sin(a)
            ring = ((u / 33) ** 2 + (v / 6.6) ** 2 < 1) & ~mask
            band = sheet(
                "Ringed planet",
                np.where(ring, original, 1),
                (x - 32, y - 16, x + 32, y + 16),
                lambda x, y: x * 0 + 619,
                overprint=True,
            )[0]
            band.parent = obj
            mask |= ring
        # Trace the tangent through each occlusion. Two arcs meet at Jupiter.
        slopes = [-0.7, -0.6, -1, -0.85, -0.54, 1.42, -1.25, -0.53, 1.7]
        m = slopes[i]
        distance = abs(dy - m * dx) / np.hypot(1, m)
        if i in (4, 5, 6):
            distance = np.minimum(distance, abs(dx + [0.24, -0.38, 0.12][i - 4] * dy))
        paths[mask] = 1 - 0.37 * np.clip(1 - distance[mask], 0, 1)
        planets.append((obj, np.array(path), point(x, y, 600)))

    # Tip the ecliptic about its long axis without flattening the globes.
    def z(x, y):
        return 2.7 * (0.33 * (x - 273) + y - 305)

    dial = sheet("Orbital plane", paths, height=z)[0]
    centre = point(273, 305)

    def pose(t, brake):
        tilt = rotate(8 * brake) @ rotate(-5 * brake, Vector((1, 0.33, 0)).normalized())
        pivot(dial, centre, tilt)
        for obj, path, stop in planets:
            b, f = brake, 1 - brake
            x, y = np.array([f**3, 3 * b * f * f, 3 * b * b * f, b**3]) @ path
            dest = centre + tilt @ (point(x, y, z(x, y)) - centre)
            dest.z = stop.z
            pivot(obj, stop, rotate(14 * brake), dest)

    return pose


def solar():
    # Open the sunburst from the engraved rim, with longer cardinal rays
    # leading the finer cuts. The face stays blank as on the source plate.
    dx, dy = X - 321, Y - 305
    bearing = np.arctan2(dy, dx)
    length = np.hypot(dx, dy) - 111
    order = length * (0.88 - 0.16 * np.cos(4 * bearing) + 0.08 * np.cos(15 * bearing))
    corona, rays = sheet("Sun and ecliptic", original)

    def pose(t, brake):
        pivot(corona, point(321, 305), rotate(22 * brake) @ rotate(19 * brake, "X"))
        exposure = smooth((23 + 195 * smooth(t / 0.85) - order) / 20)
        coat(rays, 1 - (1 - original) * (0.22 + 0.78 * exposure))

    return pose


def flourish(bounds, path):
    # Follow the pen through its loop instead of wiping the signature left to right.
    l, t, r, b = bounds
    closest = np.full((b - t, r - l), np.inf)
    when = np.zeros_like(closest)
    distance = 0
    for (x, y), (x1, y1) in pairwise(path):
        dx, dy = x1 - x, y1 - y
        length = np.hypot(dx, dy)
        u, v = X[t:b, l:r] - x, Y[t:b, l:r] - y
        s = np.clip((u * dx + v * dy) / length**2, 0, 1)
        d = np.hypot(u - s * dx, v - s * dy)
        when = np.where(d < closest, distance + length * s, when)
        closest = np.minimum(closest, d)
        distance += length
    _, texture = sheet("Pen flourish", original, bounds, lambda x, y: 0 * x - 150)

    def trace(progress):
        ink = np.ones_like(original)
        ink[t:b, l:r] -= (1 - original[t:b, l:r]) * smooth((progress * (distance + 6) - when) / 6)
        coat(texture, ink)

    return trace


def saturn():
    # In the ring's own coordinates the near edge runs from v=32 to 55.
    # Project the ring onto a tilted plane, and complete the two hidden bits
    # of the globe's outline before the near edge moves away from them.
    a = radians(31)
    c, s = cos(a), sin(a)
    u = (X - 205) * c - (Y - 199) * s
    v = (X - 205) * s + (Y - 199) * c
    r = np.hypot(u, v)
    inner = np.interp(abs(u), [0, 40, 60, 80, 95], [29, 27, 23, 19, 14])
    outer = np.interp(abs(u), [0, 40, 60, 80, 95], [58, 57, 55, 52, 49])
    crossing = (v > inner) & (v < outer)
    rings = np.where(((r > 97) | crossing) & (abs(v) < 60) & (Y < 307), original, 1)
    globe = np.where((r < np.where(abs(v) < 60, 97, 100)) & ~crossing, original, 1)
    edge = 94.6 + 0.85 * np.sin(v * 0.18) - 0.6 * np.sin(u * 0.22)
    double = 0.85 * np.clip(1.6 - abs(r - edge), 0, 1) + 0.52 * np.clip(1 - abs(r - edge + 3), 0, 1)
    globe[crossing] = 1 - double[crossing]
    # Extend the hidden back arc under the globe. It emerges at the sides
    # when the system tips toward an edge-on view.
    hidden = (r < 98) & (abs(u) > 67) & (v < -12)
    far = np.where(u < 0, -42, -39) + 0.31 * (abs(u) - 95)
    rings[hidden] = 1 - 0.8 * np.clip(1.3 - abs(v - far), 0, 1)[hidden]
    band = sheet(
        "Inclined rings", rings, height=lambda x, y: 3.65 * ((x - 205) * s + (y - 199) * c), overprint=True
    )[0]
    # Opaque paper directly under the front ribbon masks the two parts of
    # the outline behind it. The visible ink still comes from the WebP.
    axis = np.linspace(-102, 102, 121)
    near = np.interp(abs(axis), [0, 40, 60, 80, 95, 102], [32, 30, 28, 24, 19, 17])
    lip = np.interp(abs(axis), [0, 40, 60, 80, 95, 102], [55, 54, 52, 49, 46, 44])
    across = np.stack([near, lip])
    backing = surface(
        "Near ring backing",
        np.ones_like(original),
        205 + axis * c + across * s,
        199 - axis * s + across * c,
        3.65 * across - 1,
        False,
    )[0]
    backing.parent = band
    sphere = dome("Saturn", globe, 205, 199, 100, 100, 0, 92)
    turn = stars([(93, 86, 16, 0.1), (296, 307, 15, 0.32)])
    tail = flourish(
        (80, 306, 245, 355),
        [
            (91, 337),
            (88, 344),
            (97, 350),
            (118, 348),
            (146, 336),
            (163, 325),
            (165, 316),
            (157, 316),
            (147, 324),
            (147, 332),
            (160, 338),
            (181, 337),
            (207, 328),
            (237, 307),
        ],
    )

    def pose(t, brake):
        spin = rotate(-24 * brake)
        pivot(band, point(205, 199), spin @ rotate(-8 * brake, (c, s, 0)))
        pivot(sphere, point(205, 199), spin)
        turn(t)
        tail(smooth((t - 0.15) / 0.74))

    return pose


def comet():
    mask = (X > 91) & (X < 285) & (Y > 101) & (Y < 311) & (X + Y > 240)
    # Separate the sloping shooting-star trails from the tip of the crescent.
    mask &= ((X < 210) & ((X < 184) | (Y < 125))) | (Y > 220)
    crescent = dome("Pen crescent", np.where(mask, original, 1), 198, 208, 118, 118, 0, 74, overprint=True)
    turn = stars([(95, 91, 37, 0.06), (293, 183, 29, 0.28), (80, 296, 15, 0.35)])
    rays = np.where(~mask & (X > 188) & (X < 324) & (Y < 171), original, 1)
    _, trail = sheet(
        "Shooting star trails", rays, (188, 60, 324, 171), lambda x, y: x * 0 + 135, overprint=True
    )
    star = dome("Shooting star", original, 341, 73, 18, 18, 160)
    tail = flourish(
        (152, 295, 350, 385),
        [
            (165, 379),
            (157, 378),
            (161, 366),
            (179, 353),
            (200, 348),
            (242, 353),
            (262, 350),
            (281, 337),
            (290, 322),
            (286, 313),
            (274, 316),
            (265, 326),
            (270, 336),
            (286, 340),
            (310, 333),
            (334, 317),
            (343, 296),
        ],
    )

    def pose(t, brake):
        pivot(crescent, point(198, 208), rotate(32 * brake) @ rotate(-15 * brake, "Y"))
        turn(t)
        phase = smooth(t / 0.72)
        x, y = 211 + 130 * phase, 73 + 78 * (1 - phase) ** 2
        pivot(star, point(341, 73, 160), rotate(123 * (1 - phase)), point(x, y, 160))
        coat(trail, 1 - (1 - rays) * smooth((x - 10 - X) / 7) * smooth(phase * 4))
        tail(smooth((t - 0.18) / 0.75))

    return pose


# CRF values are per engraving: the density of fine lines varies considerably.
DIAGRAMS = {
    "moon": (lunar, 18),
    "orbit": (orrery, 17),
    "sun": (solar, 21),
    "fineliner-saturn": (saturn, 19),
    "fineliner-moon": (comet, 17),
}


def encode(name, folder, crf):
    movie = OUT / f"{name}.mp4"
    ffmpeg(
        "-framerate",
        str(FPS),
        "-start_number",
        "1",
        "-i",
        str(folder / "%02d.png"),
        "-frames:v",
        str(LAST),
        "-an",
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryslow",
        "-crf",
        str(crf),
        "-color_range",
        "tv",
        "-x264-params",
        f"zones={LAST - 4},{LAST - 1},b=2.0",
        "-movflags",
        "+faststart",
        str(movie),
    )
    return movie


def proof(movie, reference):
    streams = json.loads(
        subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(movie)])
    )["streams"]
    (stream,) = streams
    assert (stream["width"], stream["height"]) == (SIZE, SIZE)
    assert (stream["codec_name"], stream["pix_fmt"], stream["r_frame_rate"]) == (
        "h264",
        "yuv420p",
        f"{FPS}/1",
    )
    assert int(stream["nb_frames"]) == LAST and float(stream["duration"]) == LAST / FPS
    data = movie.read_bytes()
    assert 0 < data.index(b"moov") < data.index(b"mdat")
    raw = ffmpeg("-i", str(movie), "-pix_fmt", "rgb24", "-f", "rawvideo", "-")
    frames = np.frombuffer(raw, "u1").reshape(LAST, SIZE, SIZE, 3)
    for row in (slice(0, 32), slice(-32, None)):
        for col in (slice(0, 32), slice(-32, None)):
            assert frames[:, row, col].min() == 255, "Decoded corner is not white"
    strip = np.hstack([*frames[[0, 15, 33, 64], :, :, 0], reference]).astype("f")
    ink = 1 - strip[:, :, None] / 255
    paper = [251, 239, 219] if movie.stem.startswith("fineliner") else [237, 230, 215]
    night = np.array([37, 37, 38])
    density = 0.75 if movie.stem.startswith("fineliner") else 0.55
    light = paper * (1 - ink * density)
    dark = night + (255 - night) * np.minimum(1, ink * [1.056, 1.033, 0.99]) * density
    save(movie.with_suffix(".png"), np.rint(np.vstack((light, dark))).astype("u1"))
    size = 260 if movie.stem.startswith("fineliner") else 350
    ffmpeg(
        "-i",
        str(movie.with_suffix(".png")),
        "-vf",
        f"scale={5 * size}:{2 * size}:flags=lanczos",
        str(OUT / f"{movie.stem}-page.png"),
    )
    # Compression can change ink values, but not the registration. A one-pixel
    # translation in any direction must make the handoff worse, never better.
    end = frames[-2:, :, :, 0].astype("f")
    error = abs(end - reference).mean(axis=(1, 2))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx or dy:
                shifted = np.roll(reference, (dy, dx), axis=(0, 1))
                assert np.all(error < abs(end - shifted).mean(axis=(1, 2))), "Handoff moved"
    assert error.max() < 1, "Excessive compression at handoff"
    print(
        f"{movie.name}: {len(data)} bytes, all corners white, final two frames MAE {error.mean():.3f}",
        flush=True,
    )
    assert len(data) <= 250 * 1024, "Movie exceeds 250 KiB"


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--verify", action="store_true", help="Check staged movies and rebuild proofs only")
parser.add_argument("diagrams", nargs="*", choices=DIAGRAMS)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
for name in args.diagrams or DIAGRAMS:
    build, crf = DIAGRAMS[name]
    style, _, plate = name.rpartition("-")
    source = ART / (style or "sky") / f"{plate}.webp"
    reference = grey(source, SIZE)
    if args.verify:
        proof(OUT / f"{name}.mp4", reference)
        continue
    folder = OUT / name
    folder.mkdir(exist_ok=True)
    N = 418 if style else 627
    Y, X = np.mgrid[:N, :N].astype("f") + 0.5
    scene = setup(N)
    original = grey(source, N).astype("f") / 255
    # Compensate for the UV lookup and the final 2x box filter, as on the armillary.
    blur = sum(np.roll(original, i, axis) for i in (-1, 1) for axis in (0, 1)) / 4
    original = np.clip(original + 0.88 * (original - blur), 0, 1)
    pose = build()
    scene.render.filepath = str(folder / "exposure.png")
    for frame in range(1, LAST + 1):
        scene.frame_set(frame)
        t = (frame - 1) / (LAST - 1)
        pose(t, (1 - t) ** 3 * (1 + 1.35 * t))
        bpy.ops.render.render(write_still=True)
        pixels = grey(scene.render.filepath, SIZE * 2).reshape(SIZE, 2, SIZE, 2).mean(axis=(1, 3))
        # The browser may restore the WebP at the start of frame 66. Lock
        # both final samples to the original, not a reprojected approximation.
        if frame >= 56:
            pixels = reference + (pixels - reference) * smooth((65 - frame) / 9)
        save(folder / f"{frame:02}.png", np.rint(pixels).astype("u1"))
    proof(encode(name, folder, crf), reference)
