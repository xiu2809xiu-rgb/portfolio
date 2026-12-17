"""
The four /drive bodies, modelled from numbers.

    blender --background --factory-startup --python scripts/build-cars.py -- --out <dir> [--only hatch]

Normally run through `node scripts/build-cars.mjs`, which calls this, then
optimises what it exports and writes the manifest the page loads them from.

Every surface here is computed, so the cars can be rebuilt, read and changed
like code rather than re-sculpted. The approach is the one a coachbuilder's
buck uses: a body is a run of cross-sections along its length, each one a
rounded outline with a sill, a shoulder and a roof edge, and the skin is what
you get by joining them up. Wheel arches are then cut out of that skin with a
boolean, and everything that is not skin — lamps, grilles, mirrors, plates,
handles — is a separate small solid pushed into it, which is how a low-polygon
car keeps crisp detail without a texture.

Car space is the page's own: metres, +Y up, +Z the nose, +X the car's left. The
driver sits at -X, on the right, as in Singapore. Blender is Z-up, so points are
converted on the way in and the glTF exporter converts them back.

What the bodies have to fit is fixed by the physics in Car.tsx and is not
negotiable here: wheels of radius 0.34 on a 0.86 half-track at z = +/-1.22,
sitting at y = -0.50 when the springs are at rest, and a collider of
0.78 x 0.30 x 1.70 half-extents that the skin must stay outside of.

Material slots are by name, because the page replaces every material at load
time with its own: paint, trim and glass take each car's colours from
drive-vehicles.ts, and the three lamp materials are the ones whose glow it
drives — headlamps after dark, brake lamps under braking, reverse lamps in
reverse.
"""

import bmesh
import bpy
import json
import math
import os
import sys

# ── Arguments ────────────────────────────────────────────────────────────────

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    flag = '--' + name
    if flag in ARGV:
        i = ARGV.index(flag)
        return ARGV[i + 1] if i + 1 < len(ARGV) else True
    return default


OUT_DIR = os.path.abspath(arg('out', '.tmp-cars'))
ONLY = arg('only')

# ── What the physics fixes ───────────────────────────────────────────────────

WHEEL_R = 0.34
HALF_TRACK = 0.86
AXLES = (1.22, -1.22)
#: Wheel centre at rest: mount -0.16, minus the 0.45 spring less its 0.11 sag.
RIDE_Y = -0.50

#: The arch every body cuts around its wheels. Centred a little above the wheel
#: so the tyre sits under a lip with about 9cm of daylight, and deep enough
#: inboard that the tyre's inside face clears it at full lock.
ARCH_R = 0.425
ARCH_Y = RIDE_Y + 0.005
ARCH_INNER = 0.62

# ── Small maths ──────────────────────────────────────────────────────────────


def clamp(v, a, b):
    return a if v < a else b if v > b else v


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def bump(z, centre, half):
    """A smooth hump of height 1 at `centre`, falling to 0 at +/- `half`."""
    u = (z - centre) / half
    return 0.5 * (1 + math.cos(math.pi * u)) if abs(u) < 1 else 0.0


def v2(a, b):
    return (a[0] - b[0], a[1] - b[1])


def norm2(a):
    length = math.hypot(a[0], a[1]) or 1.0
    return (a[0] / length, a[1] / length)


def quad_bezier(p0, c, p1, t):
    a = (1 - t) * (1 - t)
    b = 2 * (1 - t) * t
    d = t * t
    return (a * p0[0] + b * c[0] + d * p1[0], a * p0[1] + b * c[1] + d * p1[1])


class Pchip:
    """Monotone cubic interpolation: smooth through every key, never overshoots.

    Overshoot is the thing to avoid. A bonnet that dips between two keys, or a
    sill that bulges past the wheel, is exactly what a plain spline does with
    unevenly spaced keys.
    """

    def __init__(self, xs, ys):
        self.xs, self.ys = list(xs), list(ys)
        n = len(xs)
        h = [xs[i + 1] - xs[i] for i in range(n - 1)]
        d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
        m = [0.0] * n
        if n == 2:
            m = [d[0], d[0]]
        else:
            m[0], m[-1] = d[0], d[-1]
            for i in range(1, n - 1):
                if d[i - 1] * d[i] <= 0:
                    m[i] = 0.0
                else:
                    w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        self.h, self.m = h, m

    def __call__(self, x):
        xs, ys, m, h = self.xs, self.ys, self.m, self.h
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = 0
        while xs[i + 1] < x:
            i += 1
        t = (x - xs[i]) / h[i]
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
                + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1])


class Track:
    """A set of named parameters keyed along the car's length."""

    def __init__(self, keys):
        keys = sorted(keys, key=lambda k: k[0])
        zs = [k[0] for k in keys]
        names = keys[0][1].keys()
        self.curves = {n: Pchip(zs, [k[1][n] for k in keys]) for n in names}
        self.z0, self.z1 = zs[0], zs[-1]

    def at(self, z):
        return {n: c(z) for n, c in self.curves.items()}


def stations(z0, z1, step, dense=(), extra=()):
    """Cross-section positions: evenly spaced, tighter inside `dense` ranges.

    `extra` adds exact positions — a door line or the foot of a windscreen —
    so a material boundary falls on a row of the mesh rather than across it.
    """
    zs = {round(z0, 5), round(z1, 5)}
    z = z0
    while z < z1:
        fine = any(a <= z <= b for a, b, _ in dense)
        s = min([d for a, b, d in dense if a <= z <= b], default=step) if fine else step
        z += s
        if z < z1 - 1e-4:
            zs.add(round(z, 5))
    for e in extra:
        if z0 < e < z1:
            zs.add(round(e, 5))
    out = sorted(zs)
    # Drop near-duplicates, which would make sliver faces.
    clean = [out[0]]
    for z in out[1:]:
        if z - clean[-1] > 0.004:
            clean.append(z)
    if clean[-1] != round(z1, 5):
        clean[-1] = round(z1, 5)
    return clean


# ── Mesh building ────────────────────────────────────────────────────────────


class Part:
    """Vertices, faces and a material name per face, in car space."""

    def __init__(self, name):
        self.name = name
        self.verts = []
        self.faces = []
        self.mats = []

    def v(self, p):
        self.verts.append((float(p[0]), float(p[1]), float(p[2])))
        return len(self.verts) - 1

    def f(self, idx, mat):
        idx = [i for k, i in enumerate(idx) if i != idx[k - 1]]
        if len(idx) >= 3:
            self.faces.append(tuple(idx))
            self.mats.append(mat)

    def merge(self, other):
        base = len(self.verts)
        self.verts.extend(other.verts)
        for face, mat in zip(other.faces, other.mats):
            self.faces.append(tuple(i + base for i in face))
            self.mats.append(mat)


MATERIALS = {}

#: Preview colours only. The page swaps every one of these for its own material
#: by name, so nothing here reaches a visitor; it just makes the exported file
#: legible in a viewer.
PREVIEW = {
    'paint': ((0.6, 0.6, 0.6, 1), 0.4, 0.3),
    'trim': ((0.1, 0.8, 0.7, 1), 0.6, 0.3),
    'glass': ((0.01, 0.012, 0.015, 1), 0.2, 0.05),
    'black': ((0.012, 0.013, 0.015, 1), 0.0, 0.6),
    'chrome': ((0.8, 0.82, 0.85, 1), 1.0, 0.15),
    'headlamp': ((0.9, 0.93, 0.95, 1), 0.5, 0.1),
    'taillamp': ((0.5, 0.02, 0.03, 1), 0.1, 0.2),
    'reverse': ((0.9, 0.92, 0.95, 1), 0.1, 0.2),
    'indicator': ((1.0, 0.45, 0.05, 1), 0.1, 0.2),
    'interior': ((0.03, 0.032, 0.036, 1), 0.0, 0.85),
    'plate': ((0.85, 0.87, 0.9, 1), 0.0, 0.5),
}


def material(name):
    if name in MATERIALS:
        return MATERIALS[name]
    m = bpy.data.materials.new(name)
    if m.node_tree is None:  # Blender before 5.0 made node trees opt-in.
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    colour, metal, rough = PREVIEW[name]
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    MATERIALS[name] = m
    return m


def to_blender(p):
    """Car space (+Y up, +Z nose) to Blender (+Z up). The exporter reverses it."""
    return (p[0], -p[2], p[1])


def realise(part, collection, smooth_angle=34.0, closed=False):
    """Turns a Part into a Blender object with smooth shading split at creases."""
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata([to_blender(p) for p in part.verts], [], part.faces)
    names = []
    for m in part.mats:
        if m not in names:
            names.append(m)
    for n in names:
        mesh.materials.append(material(n))
    index = {n: i for i, n in enumerate(names)}
    for poly, m in zip(mesh.polygons, part.mats):
        poly.material_index = index[m]
    mesh.validate(clean_customdata=False)
    obj = bpy.data.objects.new(part.name, mesh)
    collection.objects.link(obj)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if closed:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    finish_shading(obj, smooth_angle)
    return obj


def finish_shading(obj, smooth_angle):
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(smooth_angle))


def apply_modifiers(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    bpy.data.meshes.remove(old)


def cut(obj, cutters, smooth_angle=34.0):
    """Boolean difference; the cutters' materials carry onto the faces they make."""
    for c in cutters:
        mod = obj.modifiers.new('cut', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'EXACT'
        mod.material_mode = 'TRANSFER'
        mod.object = c
    apply_modifiers(obj)
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)
    finish_shading(obj, smooth_angle)


# ── Primitive solids, all written into a Part ────────────────────────────────


def loft(part, loops, mat_of, cap0=None, cap1=None):
    """Joins closed cross-section loops of equal length into a skin.

    mat_of(i, j) names the material of the face between loop i and i+1, and
    point j and j+1. A cap closes an end with one face.
    """
    n = len(loops[0])
    idx = [[part.v(p) for p in loop] for loop in loops]
    for i in range(len(loops) - 1):
        for j in range(n):
            k = (j + 1) % n
            part.f([idx[i][j], idx[i][k], idx[i + 1][k], idx[i + 1][j]], mat_of(i, j))
    if cap0:
        part.f(list(reversed(idx[0])), cap0)
    if cap1:
        part.f(idx[-1], cap1)
    return idx


class Frame:
    """A local frame: origin plus right, up and forward axes in car space."""

    def __init__(self, origin, right=(1, 0, 0), up=(0, 1, 0), fwd=(0, 0, 1)):
        self.o, self.r, self.u, self.w = origin, right, up, fwd

    def at(self, x, y, z):
        o, r, u, w = self.o, self.r, self.u, self.w
        return (o[0] + r[0] * x + u[0] * y + w[0] * z,
                o[1] + r[1] * x + u[1] * y + w[1] * z,
                o[2] + r[2] * x + u[2] * y + w[2] * z)


def rot_frame(origin, yaw=0.0, pitch=0.0, roll=0.0):
    """Frame rotated by yaw (about +Y), then pitch (about local +X), then roll."""
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cr, sr = math.cos(roll), math.sin(roll)
    # Start from identity axes, apply roll about forward, pitch about right, yaw about up.
    def apply(v):
        x, y, z = v
        x, y = x * cr - y * sr, x * sr + y * cr          # roll about Z
        y, z = y * cp - z * sp, y * sp + z * cp          # pitch about X
        x, z = x * cy + z * sy, -x * sy + z * cy         # yaw about Y
        return (x, y, z)
    return Frame(origin, apply((1, 0, 0)), apply((0, 1, 0)), apply((0, 0, 1)))


def rounded_rect(w, h, r, seg=3):
    """Outline of a w x h rectangle with corner radius r, centred, counter-clockwise."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
               (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for cx, cy, a0 in corners:
        if r <= 1e-4:
            pts.append((cx, cy))
            continue
        for s in range(seg + 1):
            a = math.radians(a0 + 90 * s / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def circle(r, seg=12, a0=0.0):
    return [(r * math.cos(a0 + 2 * math.pi * i / seg), r * math.sin(a0 + 2 * math.pi * i / seg))
            for i in range(seg)]


def prism(part, frame, outline, depth, front, side, back=None, taper=0.0, front_outline=None):
    """An outline extruded along the frame's forward axis, from 0 to `depth`.

    The face at +depth is `front`; the walls are `side`. `taper` shrinks the
    front outline towards its centre, which reads as a bevel.
    """
    n = len(outline)
    fo = front_outline or [(x * (1 - taper), y * (1 - taper)) for x, y in outline]
    b = [part.v(frame.at(x, y, 0)) for x, y in outline]
    f = [part.v(frame.at(x, y, depth)) for x, y in fo]
    for i in range(n):
        j = (i + 1) % n
        part.f([b[i], b[j], f[j], f[i]], side)
    part.f(f, front)
    if back:
        part.f(list(reversed(b)), back)


def tube(part, a, b, r, seg, mat, caps=True):
    """A cylinder from point a to point b."""
    ax = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    length = math.sqrt(sum(c * c for c in ax))
    w = tuple(c / length for c in ax)
    up = (0, 1, 0) if abs(w[1]) < 0.9 else (1, 0, 0)
    r_ = (up[1] * w[2] - up[2] * w[1], up[2] * w[0] - up[0] * w[2], up[0] * w[1] - up[1] * w[0])
    rl = math.sqrt(sum(c * c for c in r_))
    r_ = tuple(c / rl for c in r_)
    u = (w[1] * r_[2] - w[2] * r_[1], w[2] * r_[0] - w[0] * r_[2], w[0] * r_[1] - w[1] * r_[0])
    frame = Frame(a, r_, u, w)
    prism(part, frame, circle(r, seg), length, mat if caps else mat, mat, back=mat if caps else None)


def torus(part, frame, R, r, seg_major, seg_minor, mat, arc=2 * math.pi):
    """A ring in the frame's XY plane."""
    rings = []
    closed = abs(arc - 2 * math.pi) < 1e-6
    count = seg_major if closed else seg_major + 1
    for i in range(count):
        a = arc * i / seg_major
        ring = []
        for j in range(seg_minor):
            b = 2 * math.pi * j / seg_minor
            rr = R + r * math.cos(b)
            ring.append(part.v(frame.at(rr * math.cos(a), rr * math.sin(a), r * math.sin(b))))
        rings.append(ring)
    for i in range(seg_major if closed else seg_major):
        i2 = (i + 1) % len(rings)
        for j in range(seg_minor):
            j2 = (j + 1) % seg_minor
            part.f([rings[i][j], rings[i2][j], rings[i2][j2], rings[i][j2]], mat)


# ── The cross-section ────────────────────────────────────────────────────────
#
# Half of every lower-body section is one rounded polyline: from the middle of
# the floor, out to the sill, up the tucked-under lower door to the shoulder,
# in along the tumblehome to the top edge, and across the crowned top to the
# centreline. A fixed number of points per span keeps the rows of every section
# in step, which is what lets them be joined into one skin.

LOWER_SPANS = (
    # label, points
    ('bottom', 2),
    ('sill', 3),
    ('door', 3),
    ('shoulder', 2),
    ('flank', 2),
    ('edge', 3),
    ('top', 4),
)
LOWER_HALF = sum(n for _, n in LOWER_SPANS) + 1


def _corner(prev, p, nxt, r):
    """Start and end of a rounded corner at p, clamped to the spans either side."""
    a, b = v2(prev, p), v2(nxt, p)
    la, lb = math.hypot(*a), math.hypot(*b)
    r = min(r, 0.45 * la, 0.45 * lb)
    da, db = norm2(a), norm2(b)
    return (p[0] + da[0] * r, p[1] + da[1] * r), (p[0] + db[0] * r, p[1] + db[1] * r)


def lower_half(s):
    """Half-section from the floor centre to the top centre. Returns points and labels."""
    p0 = (0.0, s['yb'])
    p1 = (s['wb'], s['yb'])
    p2 = (s['w'], s['ysh'])
    p3 = (s['wt'], s['yt'])
    p4 = (0.0, s['ytc'])
    a1, b1 = _corner(p0, p1, p2, s['rb'])
    a2, b2 = _corner(p1, p2, p3, s['rs'])
    # The top is a curve from the top edge to the centreline, arriving level.
    aim = (s['wt'] * 0.5, s['ytc'])
    a3, b3 = _corner(p2, p3, aim, s['rt'])
    d = norm2(v2(b3, p3))
    if abs(d[1]) > 1e-4 and (s['ytc'] - b3[1]) / d[1] > 0:
        k = (s['ytc'] - b3[1]) / d[1]
        ctrl = (b3[0] + d[0] * k, s['ytc'])
        if ctrl[0] < 0 or ctrl[0] > b3[0]:
            ctrl = (b3[0] * 0.5, s['ytc'])
    else:
        ctrl = (b3[0] * 0.5, (b3[1] + s['ytc']) * 0.5)

    pts, labels = [], []

    def run(label, n, fn):
        for i in range(n):
            pts.append(fn(i / n))
            labels.append(label)

    run('bottom', 2, lambda t: (lerp(p0[0], a1[0], t), lerp(p0[1], a1[1], t)))
    run('sill', 3, lambda t: quad_bezier(a1, p1, b1, t))
    run('door', 3, lambda t: (lerp(b1[0], a2[0], t), lerp(b1[1], a2[1], t)))
    run('shoulder', 2, lambda t: quad_bezier(a2, p2, b2, t))
    run('flank', 2, lambda t: (lerp(b2[0], a3[0], t), lerp(b2[1], a3[1], t)))
    run('edge', 3, lambda t: quad_bezier(a3, p3, b3, t))
    run('top', 4, lambda t: quad_bezier(b3, ctrl, p4, t))
    pts.append(p4)
    labels.append('top')
    return pts, labels


def full_loop(half, z):
    """Mirrors a half-section (x >= 0, bottom to top) into a closed loop at z."""
    right = [(x, y, z) for x, y in half]
    left = [(-x, y, z) for x, y in reversed(half[1:-1])]
    return right + left


def half_index(j, n_half):
    """Which half-section span a loop edge belongs to, and on which side."""
    if j < n_half - 1:
        return j, 1
    k = j - (n_half - 1)
    return n_half - 2 - k, -1


# ── Greenhouse section ───────────────────────────────────────────────────────
#
# The cabin above the beltline. Its spans are the rows that windows, frames
# and roof are cut from: a belt seal, the glass, the top frame, the roof rail,
# a frame row along the top edge and then the roof or screen itself.

GLASS_ROWS = (0.0, 0.07, 0.5, 0.92)


def cabin_half(s):
    p0 = (0.0, s['yb'])
    p1 = (s['wb'], s['yb'])
    p3 = (s['wt'], s['yt'])
    p4 = (0.0, s['ytc'])
    aim = (s['wt'] * 0.5, s['ytc'])
    a3, b3 = _corner(p1, p3, aim, s['rt'])
    d = norm2(v2(b3, p3))
    if abs(d[1]) > 1e-4 and (s['ytc'] - b3[1]) / d[1] > 0:
        k = (s['ytc'] - b3[1]) / d[1]
        ctrl = (b3[0] + d[0] * k, s['ytc'])
        if ctrl[0] < 0 or ctrl[0] > b3[0]:
            ctrl = (b3[0] * 0.5, s['ytc'])
    else:
        ctrl = (b3[0] * 0.5, (b3[1] + s['ytc']) * 0.5)

    pts, labels = [], []
    pts.append(p0)
    labels.append('floor')
    pts.append((p1[0] * 0.5, p1[1]))
    labels.append('floor')
    side_labels = ('belt', 'glass', 'glass', 'frame')
    for t, lab in zip(GLASS_ROWS, side_labels):
        pts.append((lerp(p1[0], a3[0], t), lerp(p1[1], a3[1], t)))
        labels.append(lab)
    for i in range(3):
        pts.append(quad_bezier(a3, p3, b3, i / 3))
        labels.append('rail')
    for i, t in enumerate((0.0, 0.12, 0.45, 0.75)):
        pts.append(quad_bezier(b3, ctrl, p4, t))
        labels.append('screenedge' if i == 0 else 'screen')
    pts.append(p4)
    labels.append('screen')
    return pts, labels


# ── Surface strips: shut lines that follow the skin ──────────────────────────


def strip_across(part, half_fn, track, z, j0, j1, width, lift, mat):
    """A thin strip around the section at z, from half-row j0 to j1 (both sides)."""
    for side in (1, -1):
        rows = []
        for dz in (-width / 2, width / 2):
            pts, _ = half_fn(track.at(z + dz))
            row = []
            for j in range(j0, j1 + 1):
                x, y = pts[j]
                # Outward normal of the section at j, from its neighbours.
                a = pts[max(j - 1, 0)]
                b = pts[min(j + 1, len(pts) - 1)]
                tx, ty = b[0] - a[0], b[1] - a[1]
                nx, ny = ty, -tx
                ln = math.hypot(nx, ny) or 1
                row.append(part.v((side * (x + nx / ln * lift), y + ny / ln * lift, z + dz)))
            rows.append(row)
        for j in range(len(rows[0]) - 1):
            q = [rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]]
            part.f(q if side > 0 else list(reversed(q)), mat)


def strip_along(part, half_fn, track, row, z0, z1, width, lift, mat, steps=None, sides=(1, -1)):
    """A thin strip along the body at half-section row `row`, from z0 to z1."""
    steps = steps or max(2, int(abs(z1 - z0) / 0.06))
    for side in sides:
        a, b = [], []
        for i in range(steps + 1):
            z = lerp(z0, z1, i / steps)
            pts, _ = half_fn(track.at(z))
            j = int(row)
            f = row - j
            p = (lerp(pts[j][0], pts[j + 1][0], f), lerp(pts[j][1], pts[j + 1][1], f))
            tx, ty = pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]
            ln = math.hypot(tx, ty) or 1
            tx, ty = tx / ln, ty / ln
            nx, ny = ty, -tx
            x0 = p[0] + nx * lift - tx * width / 2
            y0 = p[1] + ny * lift - ty * width / 2
            x1 = p[0] + nx * lift + tx * width / 2
            y1 = p[1] + ny * lift + ty * width / 2
            a.append(part.v((side * x0, y0, z)))
            b.append(part.v((side * x1, y1, z)))
        for i in range(steps):
            q = [a[i], a[i + 1], b[i + 1], b[i]]
            part.f(q if side < 0 else list(reversed(q)), mat)


def surface_point(half_fn, track, z, row, side=1):
    """A point on the skin, by length position and fractional half-row."""
    pts, _ = half_fn(track.at(z))
    j = int(row)
    f = row - j
    j2 = min(j + 1, len(pts) - 1)
    x = lerp(pts[j][0], pts[j2][0], f)
    y = lerp(pts[j][1], pts[j2][1], f)
    return (side * x, y, z)


def side_x(track, z, y):
    """Half-width of the lower body's side at height y, at z."""
    pts, labels = lower_half(track.at(z))
    best = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if (y0 - y) * (y1 - y) <= 0 and abs(y1 - y0) > 1e-6:
            t = (y - y0) / (y1 - y0)
            best = max(best, lerp(x0, x1, t))
    return best


# ── Wheel arches ─────────────────────────────────────────────────────────────


def arch_cutters(collection):
    """Two cylinders per axle, one from each side, that the arches are cut with.

    Not one bar through the whole car: each stops at ARCH_INNER, so the cut
    leaves a closed wheel well with an inner wall rather than a tunnel you can
    see daylight through from the other side.
    """
    cutters = []
    for z in AXLES:
        for side in (1, -1):
            p = Part('cutter')
            a = (side * ARCH_INNER, ARCH_Y, z)
            b = (side * 1.4, ARCH_Y, z)
            tube(p, a, b, ARCH_R, 40, 'black')
            obj = realise(p, collection, closed=True)
            cutters.append(obj)
    return cutters


def arch_lip(part, z, side, outer, inner_r, depth, mat, x_in, x_out, a0=8, a1=172, seg=18):
    """A band around the top of an arch opening, as a flare or plastic trim."""
    frame = Frame((side * x_in, ARCH_Y, z), (0, 0, 1), (0, 1, 0), (side, 0, 0))
    outline = []
    for i in range(seg + 1):
        a = math.radians(lerp(a0, a1, i / seg))
        outline.append(((inner_r + outer) * math.cos(a), (inner_r + outer) * math.sin(a)))
    for i in range(seg, -1, -1):
        a = math.radians(lerp(a0, a1, i / seg))
        outline.append((inner_r * math.cos(a), inner_r * math.sin(a)))
    if side < 0:
        outline = [(x, y) for x, y in reversed(outline)]
    n = len(outline)
    b = [part.v(frame.at(x, y, 0)) for x, y in outline]
    f = [part.v(frame.at(x, y, x_out - x_in)) for x, y in outline]
    for i in range(n):
        j = (i + 1) % n
        part.f([b[i], b[j], f[j], f[i]], mat)
    # The face is concave; split it into quads between the two arcs.
    half = seg + 1
    for i in range(seg):
        outer_i, outer_j = f[i], f[i + 1]
        inner_i, inner_j = f[n - 1 - i], f[n - 2 - i]
        part.f([outer_i, outer_j, inner_j, inner_i], mat)


# ── Lamps, grilles and other inserts ─────────────────────────────────────────


def insert(part, centre, size, mat_front, mat_side='black', yaw=0.0, pitch=0.0, roll=0.0,
           radius=0.02, depth=0.12, taper=0.0, seg=3, outline=None):
    """A shallow solid pushed into the skin so only its face shows.

    `centre` is the middle of the visible face. The block runs back from there
    by `depth`, so wherever the skin curves away the block is still inside it.
    """
    frame = rot_frame((0, 0, 0), yaw, pitch, roll)
    back = (centre[0] - frame.w[0] * depth, centre[1] - frame.w[1] * depth,
            centre[2] - frame.w[2] * depth)
    frame = Frame(back, frame.r, frame.u, frame.w)
    shape = outline or rounded_rect(size[0], size[1], radius, seg)
    prism(part, frame, shape, depth, mat_front, mat_side, taper=taper)


def mirror_pair(part, x, y, z, cap_mat, body_mat='black', length=0.2, height=0.12, width=0.1):
    """Door mirrors: a stalk from the door, a rounded housing, glass facing back."""
    for side in (1, -1):
        # Stalk.
        tube(part, (side * (x - 0.1), y - 0.02, z), (side * (x + 0.02), y + 0.005, z - 0.01), 0.018, 6, body_mat)
        frame = Frame((side * (x + 0.02), y + 0.01, z - 0.03), (0, 0, 1), (0, 1, 0), (side, 0, 0))
        shape = rounded_rect(width, height, 0.035, 3)
        # Housing body, swept forward; the back face is the mirror glass.
        n = len(shape)
        back = [part.v(frame.at(u, v, 0)) for u, v in shape]
        front = [part.v(frame.at(u * 0.9 + 0.012, v * 0.92, length)) for u, v in shape]
        for i in range(n):
            j = (i + 1) % n
            q = [back[i], back[j], front[j], front[i]]
            part.f(q if side > 0 else list(reversed(q)), cap_mat)
        part.f(front if side > 0 else list(reversed(front)), cap_mat)
        part.f(list(reversed(back)) if side > 0 else back, body_mat)
        # The glass, set into the rear face.
        g = Frame((side * (x + 0.02 + 0.006 * side * side), y + 0.01, z - 0.03 - 0.006), (0, 0, 1), (0, 1, 0), (side, 0, 0))
        glass = [part.v(g.at(u * 0.82, v * 0.8, 0.0)) for u, v in shape]
        part.f(list(reversed(glass)) if side > 0 else glass, 'chrome')


def plate(part, centre, yaw=0.0, w=0.42, h=0.11):
    """A number plate: a frame, a light face, and dark bars for characters."""
    insert(part, centre, (w + 0.02, h + 0.02), 'black', 'black', yaw=yaw, radius=0.012, depth=0.05)
    face = (centre[0], centre[1], centre[2] + 0.004 * math.cos(yaw))
    insert(part, (face[0] + 0.004 * math.sin(yaw), face[1], face[2]), (w, h), 'plate', 'black', yaw=yaw,
           radius=0.008, depth=0.05)
    # Seven characters, set a hair proud of the plate face.
    f = rot_frame((0, 0, 0), yaw)
    for i in range(7):
        u = (i - 3) * (w * 0.12)
        if i == 3:
            continue
        c = (face[0] + f.r[0] * u + 0.009 * math.sin(yaw), face[1], face[2] + f.r[2] * u + 0.009 * math.cos(yaw))
        insert(part, c, (w * 0.075, h * 0.62), 'black', 'black', yaw=yaw, radius=0.0, depth=0.01, seg=1)


def wiper(part, base, tip, mat='black'):
    tube(part, base, tip, 0.008, 5, mat, caps=False)


# ── Bodies ───────────────────────────────────────────────────────────────────


def lower_body(name, track, zs, mat_of_label, collection, cap_front='paint', cap_rear='paint'):
    """The lower body skin: every station's section, joined, with both ends capped."""
    part = Part(name)
    loops, label_rows = [], []
    for z in zs:
        half, labels = lower_half(track.at(z))
        loops.append(full_loop(half, z))
        label_rows.append(labels)
    n_half = len(label_rows[0])

    def mat_of(i, j):
        h, side = half_index(j, n_half)
        zc = 0.5 * (zs[i] + zs[i + 1])
        return mat_of_label(label_rows[i][h], h, zc, side)

    loft(part, loops, mat_of, cap0=cap_rear, cap1=cap_front)
    return realise(part, collection, closed=True)


def cabin(name, track, zs, mat_of_label, collection, cap_front='paint', cap_rear='paint'):
    part = Part(name)
    loops, label_rows = [], []
    for z in zs:
        half, labels = cabin_half(track.at(z))
        loops.append(full_loop(half, z))
        label_rows.append(labels)
    n_half = len(label_rows[0])

    def mat_of(i, j):
        h, side = half_index(j, n_half)
        zc = 0.5 * (zs[i] + zs[i + 1])
        return mat_of_label(label_rows[i][h], h, zc, side)

    loft(part, loops, mat_of, cap0=cap_rear, cap1=cap_front)
    return realise(part, collection, closed=True)


def flare(w_base, amount, z, half=0.66):
    return w_base + amount * sum(bump(z, a, half) for a in AXLES)


# ── Export ───────────────────────────────────────────────────────────────────


def triangles(objs):
    total = 0
    for o in objs:
        o.data.calc_loop_triangles()
        total += len(o.data.loop_triangles)
    return total


def export(name, collection):
    bpy.ops.object.select_all(action='DESELECT')
    for o in collection.objects:
        o.select_set(True)
    path = os.path.join(OUT_DIR, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_materials='EXPORT',
        export_vertex_color='NONE',
        export_extras=False,
    )
    return path


BUILDERS = {}


def builder(fn):
    BUILDERS[fn.__name__] = fn
    return fn


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    report = {}
    for name, fn in BUILDERS.items():
        if ONLY and name != ONLY:
            continue
        collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
        anchors = fn(collection)
        tris = triangles(collection.objects)
        export(name, collection)
        report[name] = {'triangles': tris, 'anchors': anchors}
        print(f'built {name}: {tris} triangles')
    with open(os.path.join(OUT_DIR, 'anchors.json'), 'w') as fh:
        json.dump(report, fh, indent=2)


# ── The hatch ────────────────────────────────────────────────────────────────
#
# A three-door hot hatch: short overhangs, a wedge to the beltline, blistered
# arches over a track wider than the body, and a roof spoiler. The data calls
# for lime paint and a teal trim, which go on as the paint and the accents —
# the stripe across the nose and the mirror caps.


def section(**over):
    base = dict(yb=-0.56, ysh=0.07, yt=0.31, ytc=0.33, w=0.90, wb=0.85, wt=0.82,
                rb=0.07, rs=0.03, rt=0.06)
    base.update(over)
    return base


class Flared:
    """A Track with the wheel-arch blisters added on top of it."""

    def __init__(self, track, w, wb, wt, half=0.66):
        self.track, self.fw, self.fwb, self.fwt, self.half = track, w, wb, wt, half

    def at(self, z):
        s = self.track.at(z)
        k = sum(bump(z, a, self.half) for a in AXLES)
        s['w'] += self.fw * k
        s['wb'] += self.fwb * k
        s['wt'] += self.fwt * k
        return s


@builder
def hatch(col):
    nose, tail = 1.77, -1.76
    body = Flared(Track([
        (tail, section(yb=-0.47, ysh=0.02, yt=0.25, ytc=0.26, w=0.76, wb=0.70, wt=0.68, rb=0.05, rt=0.05)),
        (-1.735, section(yb=-0.51, ysh=0.04, yt=0.29, ytc=0.30, w=0.84, wb=0.79, wt=0.76)),
        (-1.68, section(yb=-0.535, ysh=0.06, yt=0.315, ytc=0.325, w=0.88, wb=0.83, wt=0.80)),
        (-1.50, section(yb=-0.55, yt=0.325, ytc=0.34)),
        (-0.60, section(yt=0.32, ytc=0.34)),
        (0.62, section(yt=0.29, ytc=0.31)),
        (1.00, section(yt=0.225, ytc=0.255, ysh=0.06)),
        (1.40, section(yt=0.15, ytc=0.18, ysh=0.035)),
        (1.62, section(yb=-0.55, ysh=0.01, yt=0.10, ytc=0.12, w=0.88, wb=0.83, wt=0.79)),
        (1.70, section(yb=-0.535, ysh=-0.01, yt=0.065, ytc=0.08, w=0.85, wb=0.80, wt=0.75, rt=0.07)),
        (1.745, section(yb=-0.515, ysh=-0.03, yt=0.03, ytc=0.045, w=0.80, wb=0.75, wt=0.70)),
        (nose, section(yb=-0.49, ysh=-0.05, yt=0.0, ytc=0.015, w=0.74, wb=0.69, wt=0.64, rb=0.04, rt=0.05)),
    ]), w=0.115, wb=0.11, wt=0.04)

    zs = stations(tail, nose, 0.09, dense=[(tail, -1.5, 0.03), (1.5, nose, 0.025)],
                  extra=[0.56, -0.62, 0.64])

    def lower_mat(label, h, z, side):
        if label == 'bottom':
            return 'black'
        if label == 'sill' and -0.80 < z < 0.80:
            return 'black'
        return 'paint'

    shell = lower_body('hatch-body', body, zs, lower_mat, col)
    cut(shell, arch_cutters(col))

    # Greenhouse.
    def cab(**over):
        base = dict(yb=0.27, wb=0.80, yt=0.785, ytc=0.83, wt=0.67, rt=0.09)
        base.update(over)
        return base

    glass_track = Track([
        (-1.66, cab(yt=0.30, ytc=0.305, wt=0.75, wb=0.77, rt=0.02)),
        (-1.60, cab(yt=0.37, ytc=0.39, wt=0.71, wb=0.79, rt=0.05)),
        (-1.12, cab(yt=0.77, ytc=0.815, wt=0.66)),
        (-0.60, cab()),
        (-0.06, cab()),
        (0.04, cab(yt=0.755, ytc=0.795, wt=0.675)),
        (0.60, cab(yt=0.35, ytc=0.37, wt=0.765, rt=0.05)),
        (0.645, cab(yt=0.30, ytc=0.305, wt=0.78, rt=0.02)),
    ])
    gzs = stations(-1.66, 0.645, 0.08, dense=[(-1.66, -1.5, 0.03), (0.5, 0.645, 0.03)],
                   extra=[0.02, -0.02, -1.08, -1.14, -0.60, -0.67, -0.98])

    def cabin_mat(label, h, z, side):
        windscreen = z > 0.02
        header = -0.02 <= z <= 0.02
        rear_glass = z < -1.14
        spoiler = -1.14 <= z <= -1.08
        if label == 'floor':
            return 'black'
        if label in ('screen', 'screenedge'):
            if header or spoiler:
                return 'black'
            if windscreen or rear_glass:
                return 'black' if label == 'screenedge' else 'glass'
            return 'paint'
        if label == 'rail':
            return 'paint'
        if label == 'belt':
            return 'black'
        # Side glass: one long door window, a black B-pillar, a quarter light,
        # and a painted C-pillar behind it.
        if z < -0.98:
            return 'paint'
        if -0.67 <= z <= -0.60:
            return 'black'
        return 'black' if label == 'frame' else 'glass'

    cabin('hatch-cabin', glass_track, gzs, cabin_mat, col)

    details = Part('hatch-details')

    # Shut lines: the door, and the bonnet's edges along the wings.
    for z in (0.56, -0.62):
        strip_across(details, lower_half, body, z, 3, 13, 0.008, 0.002, 'black')
    strip_along(details, lower_half, body, 13.2, 0.66, 1.60, 0.008, 0.002, 'black')

    # Door handle and fuel filler.
    for side in (1, -1):
        x = side_x(body, -0.50, 0.21)
        insert(details, (side * (x + 0.006), 0.21, -0.50), (0.13, 0.024), 'black', 'black',
               yaw=side * math.pi / 2, radius=0.01, depth=0.06)
    x = side_x(body, -1.02, 0.17)
    insert(details, (x + 0.003, 0.17, -1.02), (0.11, 0.11), 'black', 'black', yaw=math.pi / 2,
           radius=0.03, depth=0.05)
    insert(details, (x + 0.006, 0.17, -1.02), (0.1, 0.1), 'paint', 'paint', yaw=math.pi / 2,
           radius=0.028, depth=0.05)

    # Side repeaters on the front wings.
    for side in (1, -1):
        x = side_x(body, 0.70, 0.13)
        insert(details, (side * (x + 0.004), 0.13, 0.70), (0.07, 0.022), 'indicator', 'black',
               yaw=side * math.pi / 2, radius=0.01, depth=0.05)

    # Mirrors, capped in the trim colour.
    mirror_pair(details, 0.83, 0.37, 0.50, 'trim')

    # Front: lamps either side of a slim grille, the trim stripe across the nose,
    # the plate, a wide lower intake with fog lamps, and a splitter.
    for side in (1, -1):
        insert(details, (side * 0.545, -0.055, nose - 0.012), (0.30, 0.095), 'headlamp', 'black',
               yaw=side * 0.30, radius=0.03, depth=0.16)
        # Daytime running strip under each lamp.
        insert(details, (side * 0.53, -0.112, nose - 0.008), (0.24, 0.014), 'headlamp', 'black',
               yaw=side * 0.30, radius=0.006, depth=0.14)
        # Fog lamps.
        insert(details, (side * 0.56, -0.355, nose - 0.006), (0.075, 0.075), 'headlamp', 'black',
               radius=0.035, depth=0.08, outline=circle(0.035, 12))
    insert(details, (0, -0.075, nose + 0.002), (0.70, 0.10), 'black', 'black', radius=0.03, depth=0.08)
    insert(details, (0, -0.023, nose + 0.004), (0.66, 0.016), 'trim', 'trim', radius=0.006, depth=0.06)
    for y in (-0.06, -0.09):
        insert(details, (0, y, nose + 0.005), (0.62, 0.008), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    plate(details, (0, -0.215, nose + 0.006))
    insert(details, (0, -0.36, nose + 0.002), (0.98, 0.12), 'black', 'black', radius=0.04, depth=0.08)
    for y in (-0.335, -0.385):
        insert(details, (0, y, nose + 0.004), (0.84, 0.01), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    insert(details, (0, -0.475, nose + 0.012), (1.30, 0.03), 'black', 'black', radius=0.012, depth=0.12)

    # Wipers, parked at the foot of the screen.
    wiper(details, (-0.58, 0.345, 0.575), (0.02, 0.362, 0.585))
    wiper(details, (0.06, 0.345, 0.575), (0.60, 0.36, 0.56))

    # Rear: wrap-around tail lamps with reverse lamps inboard, the plate on the
    # tailgate, a diffuser and twin exhausts. Roof spoiler over the glass.
    for side in (1, -1):
        insert(details, (side * 0.60, 0.12, tail + 0.01), (0.27, 0.12), 'taillamp', 'black',
               yaw=side * -0.32 + math.pi, radius=0.03, depth=0.18)
        insert(details, (side * 0.415, 0.12, tail - 0.002), (0.085, 0.10), 'reverse', 'black',
               yaw=math.pi, radius=0.02, depth=0.1)
        insert(details, (side * 0.62, -0.30, tail + 0.002), (0.12, 0.03), 'taillamp', 'black',
               yaw=math.pi, radius=0.012, depth=0.08)
        tube(details, (side * 0.13, -0.405, tail + 0.05), (side * 0.13, -0.405, tail - 0.045), 0.038, 12, 'chrome')
        tube(details, (side * 0.13, -0.405, tail - 0.0451), (side * 0.13, -0.405, tail - 0.046), 0.026, 12, 'black')
    plate(details, (0, 0.03, tail - 0.004), yaw=math.pi)
    insert(details, (0, 0.13, tail - 0.004), (0.20, 0.03), 'chrome', 'black', yaw=math.pi, radius=0.012,
           depth=0.06)
    insert(details, (0, -0.41, tail - 0.004), (0.86, 0.11), 'black', 'black', yaw=math.pi, radius=0.03,
           depth=0.08)
    for x in (-0.3, -0.1, 0.1, 0.3):
        insert(details, (x, -0.43, tail - 0.03), (0.012, 0.07), 'black', 'black', yaw=math.pi, radius=0.0,
               depth=0.05, seg=1)
    # Roof spoiler: a short blade off the roof's trailing edge. Its profile is
    # drawn in the side view (z, y) and run across the roof.
    spoiler = Part('spoiler')
    prof = [(0.0, 0.0), (-0.24, -0.035), (-0.25, -0.012), (-0.02, 0.022)]
    left = [spoiler.v((-0.66, 0.795 + y, -1.08 + z)) for z, y in prof]
    right = [spoiler.v((0.66, 0.795 + y, -1.08 + z)) for z, y in prof]
    for i in range(len(prof)):
        j = (i + 1) % len(prof)
        spoiler.f([left[i], left[j], right[j], right[i]], 'black' if i == 0 else 'paint')
    spoiler.f(list(reversed(left)), 'paint')
    spoiler.f(right, 'paint')
    realise(spoiler, col, closed=True)

    realise(details, col, smooth_angle=40)

    return {
        'headlamps': [[s * 0.545, -0.055, nose] for s in (1, -1)],
        'taillamps': [[s * 0.60, 0.12, tail] for s in (1, -1)],
        'reverse': [[s * 0.415, 0.12, tail] for s in (1, -1)],
    }


main()
