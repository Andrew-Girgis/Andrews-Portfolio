"""Render the journal's engraved armillary. Requires Blender 5.2 and FFmpeg.

    blender --background --python scripts/render-armillary-sphere.py
    blender --background --python scripts/render-armillary-sphere.py -- 1 20 45 66

The second form writes proofs only. Coordinates in the workshop drawings below
are measured on the original 627-pixel plate, before the site's CSS rotation.
"""

import subprocess
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/sketches/sky/sphere.webp"
MOVIE = ROOT / "public/sketches/motion/sphere.mp4"
PROOFS = Path("/tmp/armillary-qa")
PROOFS.mkdir(exist_ok=True)
N, SIZE, LAST = 627, 640, 66
REGISTER, SETTLE = 48, 55  # Last full 3D frame, then first fully registered impression.
TAU = 2 * pi
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 4
scene.cycles.max_bounces = 0
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.cycles.pixel_filter_type = "BOX"
scene.render.use_persistent_data = True
scene.render.resolution_x = scene.render.resolution_y = SIZE * 2
scene.render.resolution_percentage = 100
scene.render.fps = 30
scene.frame_end = LAST
scene.view_settings.view_transform = "Raw"
scene.render.dither_intensity = 0
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "BW"
scene.render.image_settings.color_depth = "8"
scene.world = bpy.data.worlds.new("Unprinted paper")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (1, 1, 1, 1)
cam = bpy.data.cameras.new("Plate camera")
cam.type = "ORTHO"
cam.ortho_scale = N
cam.clip_end = 2000
scene.camera = bpy.data.objects.new("Straight-on proof", cam)
scene.collection.objects.link(scene.camera)
scene.camera.location = (0, 0, 900)


def xyz(x, y, z=0):
    return Vector((x - N / 2, N / 2 - y, z))


def read_grey(path):
    im = bpy.data.images.load(str(path), check_existing=False)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, 0].copy()


original = read_grey(SOURCE)
assert original.shape == (N, N)
# Counter the second bilinear lookup when plate details go back through the lens.
blur = sum(np.roll(original, offset, axis) for offset in (-1, 1) for axis in (0, 1)) / 4
original = np.clip(original + 0.88 * (original - blur), 0, 1)


def pigment(nodes, name, pixels):
    h, w = pixels.shape
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.new(name, w, h, alpha=False)
    tex.image.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = pixels[::-1, :, None]
    tex.image.pixels.foreach_set(rgba.ravel())
    tex.image.update()
    tex.interpolation = "Linear"
    tex.extension = "EXTEND"
    return tex.outputs["Color"]


def ink(name, front, back=None):
    # No glossy BRDF, highlights or ambient occlusion. All tone is cut into
    # the two faces of the copperplate and moves with the engraved metal.
    mat = bpy.data.materials.new(name)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    emit = nodes.new("ShaderNodeEmission")
    colour = pigment(nodes, name, front)
    if back is not None:
        mix = nodes.new("ShaderNodeMixRGB")
        link(nodes.new("ShaderNodeNewGeometry").outputs["Backfacing"], mix.inputs[0])
        link(colour, mix.inputs[1])
        link(pigment(nodes, name + " verso", back), mix.inputs[2])
        colour = mix.outputs[0]
    link(colour, emit.inputs[0])
    link(emit.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    return mat


def mesh(name, vertices, faces, uv, material, parent=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    layer = data.uv_layers.new()
    for loop in data.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def patch(name, bounds, depth, pixels, parent=None):
    x0, y0, x1, y1 = bounds
    return mesh(
        name,
        [xyz(x0, y0, depth), xyz(x0, y1, depth), xyz(x1, y1, depth), xyz(x1, y0, depth)],
        [(0, 1, 2, 3)],
        [(0, 1), (0, 0), (1, 0), (1, 1)],
        ink(name, pixels),
        parent,
    )


def pen(d, half=0.5, feather=0.2):
    return np.clip((half - np.abs(d)) / feather + 0.5, 0, 1)


def repeat(d, pitch):
    return (d + pitch / 2) % pitch - pitch / 2


def sample(plate, x, y):
    """Bilinear lookup in pixel-centre coordinates."""
    i, j = x.astype(int), y.astype(int)
    u, v = x - i, y - j
    top = plate[j, i] * (1 - u) + plate[j, i + 1] * u
    bottom = plate[j + 1, i] * (1 - u) + plate[j + 1, i + 1] * u
    return top * (1 - v) + bottom * v


def scale_strip(length, width, count, seed, reverse=False):
    """Unroll a cylinder in plate coordinates. Every division has its own burr."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[: round(width * 7), : round(length * 4)].astype(np.float32)
    u = (x + 0.5) / x.shape[1]
    x = u * length
    y = (y + 0.5) / y.shape[0] * width
    y += 0.11 * np.sin(0.21 * x) + 0.075 * np.sin(0.58 * x + 0.31 * y) + 0.07 * np.sin(0.059 * x)
    edge = np.minimum(y, width - y)
    phase = x + 0.16 * np.sin(0.29 * x) + 0.05 * np.cos(0.38 * y + x)
    spacing = length / count
    index = np.rint(phase / spacing).astype(int) % count
    delta = repeat(phase, spacing)
    err = rng.normal(0, 0.16, count).astype("f")[index]
    long = index % 10 == 0
    mid = index % 5 == 0
    # The interior wall is cross-hatched rather than shaded as a solid.
    if seed == EQUATOR:
        tone = (
            (0.04 + 0.88 * np.abs(np.cos(TAU * u)) ** 3) if reverse else (0.02 + 0.38 * np.cos(TAU * u) ** 8)
        )
    elif seed == ECLIPTIC:
        tone = 0.03 + 0.57 * np.abs(np.cos(TAU * u - 0.15)) ** 5
        tone += 0.72 * np.exp(-(((u - 0.24) / 0.052) ** 2)) + 0.62 * np.exp(-(((u - 0.87) / 0.08) ** 2))
    else:
        tone = 0.015 + 0.52 * np.abs(np.cos(pi * u)) ** 7
        tone += 0.17 * np.exp(-(((u - 0.81) / 0.11) ** 2))
    tone *= 0.82 + 0.16 * np.sin(0.082 * x + 0.34 * y) + 0.07 * np.sin(0.54 * x + 0.23 * y)
    burr = 0.81 + 0.12 * np.sin(0.24 * x + 0.47 * y) + 0.065 * np.sin(2.8 * y + 0.47 * x)
    black = np.zeros_like(x)

    def bite(mask, weight):
        nonlocal black
        black = 1 - (1 - black) * (1 - mask * weight)

    bite(np.ones_like(y), tone * 0.23)
    bite(pen(repeat(y + 0.047 * x + 0.18 * np.sin(0.23 * x), 1.65), 0.29), tone * 0.88)
    bite(pen(repeat(phase + 0.34 * y, 2.29), 0.29), tone * 0.72)
    bite(pen(repeat(phase - 0.84 * y, 3.3), 0.19), tone * 0.53)
    bite(
        pen(delta - err - 0.035 * y, 0.29 + 0.13 * mid + err * 0.26)
        * (edge < np.where(long, width, np.where(mid, 6, 3)) + err * 3),
        0.78 * burr,
    )
    bite(pen(edge - 4.5 - err, 0.59) * pen(delta - err, 0.69), 0.83 * burr)
    bite(pen(edge - 1.9, 0.22), 0.64 * burr)
    if seed == EQUATOR and reverse:
        # The underside carries long, almost horizontal dry-point scratches.
        bite(pen(repeat(y + 0.12 * np.sin(x * 0.11), 3.6), 0.36), (0.29 + 0.18 * np.sin(x * 0.03)) * burr)
    if seed == COLURE:
        bite(pen(edge - 3.05, 0.2), 0.47 * burr)
        bite(pen(repeat(phase - 0.07 * y, spacing * 2), 0.25) * (y < 8), 0.31 * burr)
    bite(pen(y - width * 0.52, 0.15), 0.26 * burr)
    # Paired counters and short serif-like stops beside the principal marks.
    dx = repeat(phase - 3.1, spacing * 10)
    bite(pen(np.hypot(dx, (y - width * 0.51) * 0.54) - 0.82, 0.23), 0.73 * burr)
    bite(pen(dx - 2.2, 0.28) * (np.abs(y - width * 0.51) < 1.4), 0.6 * burr)
    bite(pen(edge, 0.82 + 0.21 * np.sin(0.19 * x)), 0.84 * burr)
    bite(pen(y - width + 0.46, 0.67), 0.49)
    cuts = np.clip(1 - black, 0.025, 1)
    if seed == EQUATOR and not reverse:
        # Unroll the actual divisions onto the moving face. Keep the workshop
        # cuts behind the pivot, at the grazing ends and on the hidden half.
        t = TAU * u[0]
        cx, cy = equator_xy(t)
        exposed = np.minimum.reduce([cx - 114, 520 - cx, np.abs(cx - 397) - 18])
        weight = np.clip(exposed / 6, 0, 1) * (t < pi)
        across = (np.arange(len(y))[:, None] + 0.5) / len(y) * 2 - 1
        plate = sample(original, cx - 0.29 * across - 0.5, cy + 11.15 * across - 0.5)
        cuts += weight * (plate - cuts)
    return cuts


def strip(name, centre, across, width, radius, divisions, seed, arc=TAU):
    """Bent rectangular strip. Face normals point out; rims close the grazing edges."""
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    samples = int(arc * 100)
    points = [centre(t) for t in np.linspace(0, arc, samples + 1)]
    spans = [across(t) for t in np.linspace(0, arc, samples + 1)]
    normals = [
        (points[min(i + 1, samples)] - points[max(0, i - 1)]).cross(spans[i]).normalized()
        for i in range(samples + 1)
    ]
    face = ink(
        name + " / divisions",
        scale_strip(arc * radius, width, divisions, seed),
        scale_strip(arc * radius, width, divisions, seed, True),
    )
    rim = ink(name + " / burin edge", np.array([[0.33, 0.26], [0.41, 0.36]], dtype="f"))
    for side in (0, -1, 1):
        verts, uv, faces = [], [], []
        for i, p in enumerate(points):
            for j in range(2):
                q = p + spans[i] * (side or (2 * j - 1))
                if side:
                    q -= normals[i] * (1.35 * j)
                verts.append(q)
                uv.append((i / samples, 1 - j))
            if i:
                k = 2 * i
                faces.append((k - 2, k, k + 1, k - 1))
        mesh(name + (" face" if not side else " lip"), verts, faces, uv, face if not side else rim, obj)
    return obj


def fixed_plate():
    # Keep the artist's stationary meridian and turned finials. Replace hidden
    # divisions at the moving joints with neighbouring cuts in polar coordinates.
    y, x = np.mgrid[:N, :N].astype("f") + 0.5
    a, b = (x - 311.2) / 201, (y - 283.6) / 206.5
    radius = np.hypot(a, b)
    angle = np.degrees(np.arctan2(b, a)) % 360
    # Asymmetric edges read from the drawing. A true ellipse shaves the fine
    # double rule off the upper left, and prints part of the old horizon twice.
    angles = [0, 20, 45, 70, 92, 112, 132, 151, 170, 182, 198, 217, 231, 246, 264, 280, 297, 316, 340, 360]
    inside = [-8, -8, -10, -11, -12, -11, -10, -11, -12, -13, -15, -17, -16, -12, -9, -10, -10, -8, -7, -8]
    outside = [11, 12, 10, 9, 11, 13, 11, 10, 10, 10, 8, 7, 7, 7, 10, 11, 12, 12, 11, 11]
    lo = np.interp(angle, angles, inside)
    hi = np.interp(angle, angles, outside)
    r = (radius - 1) * 204
    meridian = np.where((r > lo - 1.3) & (r < hi + 1.3), original, 1)
    distance = np.minimum(hi - r, r - lo)
    sep = np.abs(repeat(angle * 3.54, 5.3))
    repair = 1 - 0.82 * pen(distance, 0.66, 0.94) - 0.46 * pen(distance - 2.5, 0.39, 0.81)
    repair -= 0.58 * pen(sep, 0.48, 0.7) * ((distance > 1.8) & (distance < 4.9))
    repair -= 0.55 * pen(repeat(angle * 3.54, 42.4), 0.48, 0.77) * (distance > 0)
    repair -= 0.48 * pen(distance - 6, 0.48, 0.9) * pen(sep, 0.7, 0.7)
    repair -= 0.22 * pen(repeat(r + 0.016 * angle, 1.78), 0.31, 0.56) * (distance > 0)
    repair -= 0.17 * pen(repeat(2.3 * angle + 0.17 * r, 1.76), 0.4, 0.48) * (distance > 0)
    # In particular, remove the old ecliptic where it is tangent at eight
    # o'clock. A second arc here would stay behind when the ring swings away.
    restored = np.zeros_like(x)
    for start, end in [(349, 370), (81, 101), (133, 194), (269, 294)]:
        sector = (angle - start + 3) % 360 - 3
        restored = np.maximum(restored, np.clip(1 + np.minimum(sector, end - start - sector) / 3, 0, 1))
    restored[(angle > 296) & (angle < 340) & (r < lo + 0.5)] = 1
    meridian += restored * (np.clip(repair, 0, 1) - meridian)
    # Crop the centre out of the sheet. The back of the equator must show through.
    vertices, uvs, faces = [], [], []
    for i, t in enumerate(np.linspace(0, TAU, 481)):
        for offset in [
            np.interp(np.degrees(t), angles, inside) - 1.6,
            np.interp(np.degrees(t), angles, outside) + 1.6,
        ]:
            u, v = 311.2 + (201 + offset) * cos(t), 283.6 + (206.5 + offset) * sin(t)
            vertices.append(xyz(u, v))
            uvs.append((u / N, 1 - v / N))
        if i:
            k = 2 * i
            faces.append((k - 2, k, k + 1, k - 1))
    mesh("Fixed meridian", vertices, faces, uvs, ink("Original meridian cuts", meridian))
    patch("Northern finial", (321, 21, 345, 77), 3, original[21:77, 321:345])
    patch("Southern finial", (285, 493, 305, 544), 3, original[493:544, 285:305])

    # A narrow ruled spindle in front of the far wall. Avoid printing the old
    # crossings into it. The waist of the pin follows the original bent centreline.
    pole = np.interp(
        y, [79, 112, 164, 207, 250, 326, 377, 432, 482], [329, 321, 312, 307, 305, 306, 304, 300, 294]
    )
    d = x - pole
    pin = 1 - 0.91 * pen(d, 2.7, 0.9) + 0.77 * pen(d + 0.48, 1.08, 0.6)
    pin[(y < 82) | (y > 483)] = 1
    vertices, uvs, faces = [], [], []
    for i, j in enumerate(range(80, 485)):
        for sign in [-1, 1]:
            u = pole[j, 0] + sign * 3.2
            vertices.append(xyz(u, j, 2))
            uvs.append((u / N, 1 - j / N))
        if i:
            k = 2 * i
            faces.append((k - 2, k, k + 1, k - 1))
    mesh("Polar axle", vertices, faces, uvs, ink("Axle linework", pin))
    # Orthographic UVs preserve the hand-engraved nested arcs on the central globe.
    globe = original.copy()
    globe[(y > 313) & (np.hypot(x - 306.4, y - 282.5) > 33.5)] = 1
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=33.6, location=xyz(306.4, 282.5))
    ball = bpy.context.object
    ball.name = "Earth / cross-hatched copper"
    for loop in ball.data.loops:
        co = ball.data.vertices[loop.vertex_index].co
        ball.data.uv_layers.active.data[loop.index].uv = ((co.x + 306.4) / N, 1 - (282.5 - co.y) / N)
    ball.data.materials.append(ink("Globe / original burin hatching", globe))

    # Faint, incomplete compass sweeps behind the mechanism. Preserve the
    # breaks where the point lifts off the paper instead of closing each oval.
    paths = [
        ((127, 222), (161, 196), (189, 188), (244, 194)),
        ((188, 275), (221, 151), (367, 172), (444, 219)),
        ((143, 365), (160, 388), (190, 400), (236, 399)),
        ((320, 100), (190, 209), (196, 407), (293, 474)),
        ((331, 146), (436, 164), (478, 295), (504, 297)),
        ((383, 376), (440, 376), (492, 351), (507, 311)),
        ((459, 217), (471, 314), (449, 429), (353, 471)),
    ]
    guide = ink("Silverpoint", np.full((2, 2), 0.68, dtype="f"))
    for start, a, b, end in paths:
        curve = bpy.data.curves.new("Orbit", "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 64
        curve.bevel_depth = 0.31
        line = curve.splines.new("BEZIER")
        line.bezier_points.add(1)
        p, q = line.bezier_points
        p.co, p.handle_right = xyz(*start, -380), xyz(*a, -380)
        q.co, q.handle_left = xyz(*end, -380), xyz(*b, -380)
        curve.materials.append(guide)
        scene.collection.objects.link(bpy.data.objects.new("Scribed guide", curve))


# Each tool has its own repeatable seed for variation in the cut marks.
EQUATOR, ECLIPTIC, COLURE = 8, 34, 73
fixed_plate()


# The plate is not a perfect projection. Preserve its measured eccentricities
# while giving each band a physical depth and an independent mechanical axis.
def equator_xy(t):
    c, s = np.cos(t), np.sin(t)
    # The hand-drawn front rule drops at the globe and rises at both ends.
    correction = (0.85 - 2.35 * c**2) * np.clip(3 * s, 0, 1)
    drop = np.where(s > 0, 2.1, -1.28) * np.sin(2 * t) + correction
    return 308.5 + 227 * c, 280.8 - 6 * c + 44.4 * s - 4.7 * c**6 + drop


def equator_centre(t):
    return xyz(*equator_xy(t), 222.6 * sin(t))


equator = strip(
    "Equinoctial dial", equator_centre, lambda t: Vector((-0.29, -11.15, -2.24)), 22.3, 227, 300, EQUATOR
)


def ecliptic_centre(t):
    shift = 5.25 * sin(t) - 0.91 * sin(2 * t) - 2.0 - 1.55 * cos(t) ** 2
    return xyz(
        303.1 + 162.2 * cos(t) + 52.35 * sin(t) + 0.613 * shift,
        274.05 - 125.93 * cos(t) + 67.41 * sin(t) + 0.79 * shift,
        186.8 * sin(t),
    )


ecliptic = strip(
    "Ecliptic",
    ecliptic_centre,
    lambda t: Vector((7.61, -9.81, -5.6)) * (1 - 0.17 * cos(t) ** 6),
    24.8,
    205,
    250,
    ECLIPTIC,
)


def colure_centre(t):
    # Optical correction for the sweep of the hand-drawn rule, including the
    # downward hook at the south trunnion. Keep both bearings on the axle.
    correction = 3.03 * sin(2 * t) - 5.25 * sin(3 * t) - 0.26 * sin(4 * t)
    return xyz(
        311 + 18 * cos(t) + 93.91 * sin(t) + correction, 282 - 201 * cos(t) - 19 * sin(t), 226 * sin(t)
    )


colure = strip(
    "Solstitial half colure", colure_centre, lambda t: Vector((14.4, 0.1, -6.9)), 28.8, 211, 130, COLURE, pi
)


def stud(name, centre, tangent, normal, radius, parent):
    # A spun bezel, paper highlight and fine concentric hatching, not a specular shader.
    y, x = np.mgrid[-1:1:96j, -1:1:96j].astype("f")
    r = np.hypot(x, y)
    d = np.hypot(x + 0.22, y + 0.31)
    face = np.clip(1 - 0.37 * d**2 - 0.35 * pen(repeat(d, 0.10), 0.024, 0.02) * d, 0, 1)
    face = (
        np.where(r > 0.69, 0.92, face)
        - 0.76 * pen(r - 0.74, 0.045, 0.04)
        - 0.81 * pen(r - 0.946, 0.046, 0.04)
    )
    normal = normal.normalized()
    axis = normal.cross(tangent).normalized()
    tangent = axis.cross(normal).normalized()
    verts, uv, faces = [centre + normal * 1.5], [(0.5, 0.5)], []
    for i, t in enumerate(np.linspace(0, TAU, 65)):
        verts.append(verts[0] + radius * (tangent * cos(t) + axis * sin(t)))
        uv.append((0.5 + 0.5 * cos(t), 0.5 + 0.5 * sin(t)))
        if i:
            faces.append((0, i, i + 1))
    mesh(name, verts, faces, uv, ink(name, np.clip(face, 0, 1)), parent)


stud(
    "Colure pivot",
    colure_centre(radians(107)),
    Vector((1, 0.12, -0.48)),
    Vector((0.45, -0.25, 1)),
    10.6,
    colure,
)
stud(
    "Meridian screw",
    equator_centre(radians(154)),
    Vector((0, 1, 0.2)),
    Vector((-0.9, -0.09, 0.43)),
    7.2,
    equator,
)
stud("North trunnion", xyz(329, 85, 16), Vector((1, 0, 0)), Vector((0, 1, 0.38)), 11, None)
stud("South trunnion", xyz(294, 481, 16), Vector((1, 0, 0)), Vector((0, 1, 0.4)), 10, None)


def rotate(deg, axis):
    return Matrix.Rotation(radians(deg), 4, Vector(axis).normalized())


def turn(obj, centre, matrix):
    obj.matrix_world = Matrix.Translation(centre) @ matrix @ Matrix.Translation(-centre)


def pose(frame):
    scene.frame_set(frame)
    t = (frame - 1) / (LAST - 1)
    brake = (1 - t) ** 3 * (1 + 1.35 * t)
    turn(
        equator,
        xyz(308.5, 280.5),
        rotate(-5.5 * brake, (1, 0.03, 0)) @ rotate(96 * brake, (-0.027, 0.98, 0.197)),
    )
    turn(
        ecliptic, xyz(303.1, 274.05), rotate(105 * brake, (0.095, 1, 0)) @ rotate(13 * brake, (0.79, 0.61, 0))
    )
    turn(colure, xyz(311, 282), rotate(-66 * brake, (18, 201, 0)))
    return brake


def plate_travel():
    """Project the last few pixels of travel onto the original copperplate."""
    brake = pose(SETTLE)
    travel = np.zeros((SIZE, SIZE, 2), dtype="f")
    row, col = np.ogrid[:SIZE, :SIZE]
    axle = np.interp(row, [85, 168, 255, 330, 385], [336, 318, 311, 312, 310])
    pin = np.clip((np.abs(col - axle) - 6) / 15, 0, 1)
    exposed = (row < 310) | ((row > 343) & (row < 369))
    # Trace the three rules back to front. Feather across their edges, not
    # across time: each tick keeps moving with its own band until it stops.
    for obj, centre, arc, radius in [
        (equator, equator_centre, (pi, TAU), 13),
        (ecliptic, ecliptic_centre, (0, TAU), 13),
        (equator, equator_centre, (0, pi), 12),
        (colure, colure_centre, (0, pi), 15),
    ]:
        distance = np.full((SIZE, SIZE), np.inf, dtype="f")
        velocity = np.zeros_like(travel)
        feather = 15 if obj == colure else 6
        reach = radius + feather + 1
        for t in np.linspace(*arc, 900):
            p = centre(t)
            delta = (obj.matrix_world @ p - p) * (SIZE / N / brake)
            x, y = SIZE / 2 - 0.5 + p.x * SIZE / N, SIZE / 2 - 0.5 - p.y * SIZE / N
            box = np.s_[int(y) - reach : int(y) + reach + 1, int(x) - reach : int(x) + reach + 1]
            j, i = np.ogrid[box]
            d = np.hypot(i - x, j - y)
            nearer = d < distance[box]
            velocity[box][nearer] = delta.x, -delta.y
            distance[box][nearer] = d[nearer]
        # Leave the spindle stationary where it crosses the rear rules. Give
        # the opposing motion of the pivot room to ease into the front rule.
        coverage = np.clip((radius + feather - distance) / feather, 0, 1)
        if obj != colure:
            coverage *= np.where(exposed, pin, 1)
        travel += coverage[:, :, None] * (velocity - travel)
    return travel


def registered_plate(brake):
    if brake < 0.0001:  # Less than 0.04 px left: hold the unfiltered engraving.
        return reference
    plate = reference.copy()
    y, x = np.nonzero(np.any(travel, axis=2))
    dx, dy = (travel[y, x] * brake).T
    plate[y, x] = sample(reference, x - dx, y - dy)
    return plate


def render(frame):
    brake = pose(frame)
    proof = PROOFS / f"frame-{frame:02}.png"
    if frame >= SETTLE:
        write_proof(proof, registered_plate(brake))
        return
    path = PROOFS / "exposure.png"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    grey = read_grey(path)
    grey = grey.reshape(SIZE, 2, SIZE, 2).mean(axis=(1, 3))
    if np.min(grey[:12]) < 1 or np.min(grey[-12:]) < 1:
        raise ValueError("Unprinted paper must render pure white")
    if frame > REGISTER:
        # Resolve the remaining occlusions while both impressions are moving.
        weight = (frame - REGISTER) / (SETTLE - REGISTER)
        grey += (registered_plate(brake) - grey) * weight**2 * (3 - 2 * weight)
    write_proof(proof, grey)


def write_proof(path, grey):
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "gray",
            "-s",
            f"{SIZE}x{SIZE}",
            "-i",
            "pipe:0",
            "-frames:v",
            "1",
            str(path),
        ],
        input=np.rint(np.clip(grey, 0, 1) * 255).astype("u1").tobytes(),
        check=True,
    )


ref = subprocess.check_output(
    [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        str(SOURCE),
        "-vf",
        f"scale={SIZE}:{SIZE}:flags=lanczos",
        "-frames:v",
        "1",
        "-pix_fmt",
        "gray",
        "-f",
        "rawvideo",
        "pipe:1",
    ]
)
reference = np.frombuffer(ref, "u1").reshape(SIZE, SIZE).astype("f") / 255
write_proof(PROOFS / "reference.png", reference)
travel = plate_travel()
selection = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
for number in map(int, selection) if selection else range(1, LAST + 1):
    render(number)
if not selection:
    MOVIE.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-framerate",
            "30",
            "-start_number",
            "1",
            "-i",
            str(PROOFS / "frame-%02d.png"),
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
            "28.5",
            "-color_range",
            "tv",
            # Increase precision as the strokes slow, before the held frames.
            "-x264-params",
            f"zones={SETTLE - 1},{LAST - 6},b=1.6/{LAST - 5},{LAST - 1},q=14",
            "-movflags",
            "+faststart",
            str(MOVIE),
        ],
        check=True,
    )
    MOVIE.chmod(0o644)
    assert MOVIE.stat().st_size <= 250 * 1024, "Sphere exceeds the motion budget"
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(MOVIE), "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
    frames = np.frombuffer(raw, "u1").reshape(LAST, SIZE, SIZE, 3)
    corners = np.r_[:32, SIZE - 32 : SIZE]
    assert frames[:, corners[:, None], corners].min() == 255, "Decoded paper is not white"
    rim = frames[SETTLE - 1 :, 316:324, 336:365, 0].mean(axis=2)
    assert np.all(rim.argmin(axis=1) + 316 == 321), "Equator moved during the stop"
    error = np.abs(frames[-2:, :, :, 0] - reference * 255).mean(axis=(1, 2))
    assert error.max() <= 0.45, f"Excessive handoff error: {error}"
