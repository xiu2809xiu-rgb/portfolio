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
0.78 x 0.30 x 1.70 half-extents. Every skin covers the collider's length and
width with room to spare. Its top, 0.30 up, is covered by every closed body;
the roadster's deck and the pickup's bed floor sit below it, as the box bodies'
did, so the collider stands a little proud of those two where you cannot see.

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

    def __init__(self, name, skin=None):
        self.name = name
        self.verts = []
        self.faces = []
        self.mats = []
        #: The body this part is laid on, when it is laid on one (see Skin).
        self.skin = skin
        #: Faces held to check_clearance() besides the lenses: lamp housings, shut lines.
        self.checked = []
        #: Runs of faces held inside the body by check_inside(): (first, end, depth).
        self.inside = []
        #: Faces laid flat on the skin besides those above: door shut lines.
        self.flush = []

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
    'reflector': ((0.85, 0.87, 0.9, 1), 1.0, 0.3),
    'projector': ((0.1, 0.13, 0.18, 1), 0.6, 0.05),
    'taillamp': ((0.5, 0.02, 0.03, 1), 0.1, 0.2),
    'brake': ((0.5, 0.02, 0.03, 1), 0.1, 0.2),
    'reflex': ((0.45, 0.02, 0.03, 1), 0.0, 0.3),
    'reverse': ((0.9, 0.92, 0.95, 1), 0.1, 0.2),
    'indicator': ((1.0, 0.45, 0.05, 1), 0.1, 0.2),
    'interior': ((0.03, 0.032, 0.036, 1), 0.0, 0.85),
    'seat': ((0.1, 0.8, 0.7, 1), 0.0, 0.8),
    'plate': ((0.85, 0.87, 0.9, 1), 0.0, 0.5),
    'rearplate': ((0.95, 0.8, 0.1, 1), 0.0, 0.5),
    'screen': ((0.02, 0.03, 0.04, 1), 0.1, 0.05),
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


def inset(outline, d):
    """A convex outline moved in by d all round, corners mitred."""
    n = len(outline)
    out = []
    for i in range(n):
        a, p, b = outline[i - 1], outline[i], outline[(i + 1) % n]
        # Inward normals of the edges either side: the outline runs anticlockwise.
        e0, e1 = norm2(v2(p, a)), norm2(v2(b, p))
        n0, n1 = (-e0[1], e0[0]), (-e1[1], e1[0])
        m = norm2((n0[0] + n1[0], n0[1] + n1[1]))
        k = d / max(0.2, m[0] * n0[0] + m[1] * n0[1])
        out.append((p[0] + m[0] * k, p[1] + m[1] * k))
    return out


def prism(part, frame, outline, depth, front, side, back=None, taper=0.0, front_outline=None, chamfer=0.0):
    """An outline extruded along the frame's forward axis, from 0 to `depth`.

    The face at +depth is `front`, if there is one; the walls are `side`.
    `taper` shrinks the front outline towards its centre. `chamfer` instead
    cuts the front edge off at 45 degrees, that far each way, in the front's
    material: a bevel only where the part stands proud, where it catches the
    light, rather than a slope down its whole depth, most of which is buried.
    """
    n = len(outline)
    fo = front_outline or [(x * (1 - taper), y * (1 - taper)) for x, y in outline]
    b = [part.v(frame.at(x, y, 0)) for x, y in outline]
    if chamfer > 0:
        shoulder = [part.v(frame.at(x, y, depth - chamfer)) for x, y in fo]
        fo = inset(fo, chamfer)
    f = [part.v(frame.at(x, y, depth)) for x, y in fo]
    for i in range(n):
        j = (i + 1) % n
        if chamfer > 0:
            part.f([b[i], b[j], shoulder[j], shoulder[i]], side)
            part.f([shoulder[i], shoulder[j], f[j], f[i]], front or side)
        else:
            part.f([b[i], b[j], f[j], f[i]], side)
    if front:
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
#
# Counting from the floor centre, the rows are: 0-1 bottom, 2-4 sill, 5-7 door,
# 8-9 shoulder, 10-11 flank, 12-14 edge, 15-18 top, 19 the centreline. Shut
# lines and stripes address the skin by these numbers.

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
    count = dict(LOWER_SPANS)

    def run(label, fn):
        n = count[label]
        for i in range(n):
            pts.append(fn(i / n))
            labels.append(label)

    run('bottom', lambda t: (lerp(p0[0], a1[0], t), lerp(p0[1], a1[1], t)))
    run('sill', lambda t: quad_bezier(a1, p1, b1, t))
    run('door', lambda t: (lerp(b1[0], a2[0], t), lerp(b1[1], a2[1], t)))
    run('shoulder', lambda t: quad_bezier(a2, p2, b2, t))
    run('flank', lambda t: (lerp(b2[0], a3[0], t), lerp(b2[1], a3[1], t)))
    run('edge', lambda t: quad_bezier(a3, p3, b3, t))
    run('top', lambda t: quad_bezier(b3, ctrl, p4, t))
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
GLASS_LABELS = ('belt', 'glass', 'glass', 'frame')


def cabin_half(s, rows=GLASS_ROWS, row_labels=GLASS_LABELS):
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
    for t, lab in zip(rows, row_labels):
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
        first = len(part.faces)
        for j in range(len(rows[0]) - 1):
            q = [rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]]
            part.f(q if side > 0 else list(reversed(q)), mat)
        part.flush.extend(range(first, len(part.faces)))


def stand_off(part, base, direction, lift, scale=1.0):
    """`base` lifted `lift * scale` along `direction`, and further where that
    leaves it nearer than `lift` to the skin the part is laid on (see Skin)."""
    reach = lift * scale
    p = tuple(base[k] + direction[k] * reach for k in range(3))
    if part.skin:
        for _ in range(4):
            short = lift - part.skin.clearance(p)
            if short <= 1e-4:
                break
            reach += short
            p = tuple(base[k] + direction[k] * reach for k in range(3))
    return p


def strip_along(part, half_fn, track, row, z0, z1, width, lift, mat, steps=None, sides=(1, -1)):
    """A thin strip along the body at half-section row `row`, from z0 to z1.

    Every point is stood off the skin, and the strip is held to the same
    clearance as a lens: a line laid along a curving edge in straight runs
    dips into the paint between its points, and reads as a dotted line.
    """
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
            normal = (side * ty, -tx, 0.0)
            for edge, k in ((a, -1), (b, 1)):
                base = (side * (p[0] + k * tx * width / 2), p[1] + k * ty * width / 2, z)
                edge.append(part.v(stand_off(part, base, normal, lift)))
        first = len(part.faces)
        for i in range(steps):
            q = [a[i], a[i + 1], b[i + 1], b[i]]
            part.f(q if side < 0 else list(reversed(q)), mat)
        part.checked.extend(range(first, len(part.faces)))


def top_y(track, z, x):
    """Height of the lower body's top surface at half-width x, at z."""
    pts, _ = lower_half(track.at(z))
    for j in range(len(pts) - 1, 0, -1):
        (x1, y1), (x0, y0) = pts[j], pts[j - 1]
        if x0 >= x >= x1:
            t = (x - x1) / (x0 - x1) if x0 != x1 else 0.0
            return lerp(y1, y0, t)
    return pts[-1][1]


def top_stripes(part, track, z0, z1, x0, x1, mat, lift=0.003, step=0.05):
    """A pair of stripes laid along the top of the body, either side of the centreline."""
    n = max(2, int(abs(z1 - z0) / step))
    for side in (1, -1):
        rows = []
        for i in range(n + 1):
            z = lerp(z0, z1, i / n)
            rows.append([part.v((side * x, top_y(track, z, x) + lift, z)) for x in (x0, 0.5 * (x0 + x1), x1)])
        for i in range(n):
            for k in range(2):
                oriented(part, [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]], mat, (0, 1, 0))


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


def arch_lip(part, z, width, x_in, x_out, mat, a0=-6, a1=186, seg=32, bevel=0.012):
    """A band round the top of an arch opening — plastic cladding or a flare lip.

    It runs from inside the skin at x_in to x_out, so only its outer face and
    its edges show. Its ends reach a little below the wheel's centre, down
    into the black sill: stopped just above it, as it was, each end left a
    wedge of paint showing between it and the sill. The outer face is pulled
    in at both rims by `bevel`, which gives the band a rounded section instead
    of a sawn-off one.
    """
    r0, r1 = ARCH_R - 0.004, ARCH_R + width
    for side in (1, -1):
        def ring(r, x):
            return [part.v((side * x, ARCH_Y + r * math.sin(math.radians(a)), z + r * math.cos(math.radians(a))))
                    for a in (lerp(a0, a1, i / seg) for i in range(seg + 1))]
        inner_back, outer_back = ring(r0, x_in), ring(r1, x_in)
        inner_face, outer_face = ring(r0 + bevel, x_out), ring(r1 - bevel, x_out)
        inner_edge, outer_edge = ring(r0, x_out - bevel), ring(r1, x_out - bevel)
        for i in range(seg):
            mid = math.radians(lerp(a0, a1, (i + 0.5) / seg))
            radial = (0, math.sin(mid), math.cos(mid))
            inward = (0, -radial[1], -radial[2])
            oriented(part, [outer_back[i], outer_back[i + 1], outer_edge[i + 1], outer_edge[i]], mat, radial)
            oriented(part, [outer_edge[i], outer_edge[i + 1], outer_face[i + 1], outer_face[i]], mat,
                     (side, radial[1], radial[2]))
            oriented(part, [outer_face[i], outer_face[i + 1], inner_face[i + 1], inner_face[i]], mat, (side, 0, 0))
            oriented(part, [inner_face[i], inner_face[i + 1], inner_edge[i + 1], inner_edge[i]], mat,
                     (side, inward[1], inward[2]))
            oriented(part, [inner_edge[i], inner_edge[i + 1], inner_back[i + 1], inner_back[i]], mat, inward)
        # Close both ends; each faces back along the arc, away from the band.
        for k, a, sign in ((0, a0, -1), (seg, a1, 1)):
            t = math.radians(a)
            end = (0, sign * math.cos(t), -sign * math.sin(t))
            oriented(part, [outer_back[k], outer_edge[k], outer_face[k], inner_face[k], inner_edge[k], inner_back[k]],
                     mat, end)


# ── Lamps, grilles and other inserts ─────────────────────────────────────────


def insert(part, centre, size, mat_front, mat_side='black', yaw=0.0, pitch=0.0, roll=0.0,
           radius=0.02, depth=0.12, taper=0.0, seg=3, outline=None, closed=False, axes=None, chamfer=0.0):
    """A shallow solid pushed into the skin so only its face shows.

    `centre` is the middle of the visible face. The block runs back from there
    by `depth`, so wherever the skin curves away the block is still inside it.
    `closed` gives it a back as well, for a part that stands free — a seat.
    `axes` (right, up, forward) sets its orientation outright, in place of
    yaw, pitch and roll.
    """
    frame = Frame((0, 0, 0), *axes) if axes else rot_frame((0, 0, 0), yaw, pitch, roll)
    back = (centre[0] - frame.w[0] * depth, centre[1] - frame.w[1] * depth,
            centre[2] - frame.w[2] * depth)
    frame = Frame(back, frame.r, frame.u, frame.w)
    shape = outline or rounded_rect(size[0], size[1], radius, seg)
    prism(part, frame, shape, depth, mat_front, mat_side, taper=taper, back=mat_side if closed else None,
          chamfer=chamfer)


def oriented(part, idx, mat, outward):
    """Adds a face, wound so its normal points along `outward`."""
    a, b, c = (part.verts[i] for i in idx[:3])
    u = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    w = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
    n = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
    if n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] < 0:
        idx = list(reversed(idx))
    part.f(idx, mat)


def mirror_pair(part, x, y, z, cap_mat, body_mat='black', reach=0.19, height=0.11, depth=0.10):
    """Door mirrors: a black base on the door, an arm, a housing with a coloured
    cap over its front and outer end, and the glass facing back down the car."""
    for side in (1, -1):
        # Base plate on the door, and the arm out to the housing.
        insert(part, (side * (x - 0.005), y - 0.03, z + 0.02), (0.11, 0.07), body_mat, body_mat,
               yaw=side * math.pi / 2, radius=0.02, depth=0.06)
        tube(part, (side * (x - 0.03), y - 0.025, z + 0.0), (side * (x + 0.06), y - 0.005, z - 0.015), 0.016, 6,
             body_mat)
        # Housing: a rounded section in the side view, run outward and tapering.
        shape = rounded_rect(depth, height, 0.04, 5)
        x0, x1 = x + 0.04, x + 0.04 + reach
        rings = []
        for k, (xx, s) in enumerate(((x0, 0.86), (x0 + reach * 0.35, 1.0), (x1 - 0.02, 0.97), (x1, 0.8))):
            rings.append([part.v((side * xx, y + 0.01 + v * s, z - 0.02 + u * s)) for u, v in shape])
        n = len(shape)
        for k in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                u_mid = 0.5 * (shape[i][0] + shape[j][0])
                # The front half of the housing is the cap; the back is black.
                mat = cap_mat if u_mid > -0.01 or k == len(rings) - 2 else body_mat
                oriented(part, [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], mat,
                         (side * 0.2, shape[i][1], shape[i][0]))
        oriented(part, list(rings[-1]), cap_mat, (side, 0, 0))
        oriented(part, list(rings[0]), body_mat, (-side, 0, 0))
        # The glass, a hair proud of the housing's rear face.
        glass = [part.v((side * lerp(x0 + 0.015, x1 - 0.015, t), y + 0.01 + v, z - 0.02 - depth / 2 - 0.004))
                 for t, v in ((0, -height * 0.36), (1, -height * 0.36), (1, height * 0.36), (0, height * 0.36))]
        oriented(part, glass, 'chrome', (0, 0, -1))


def flank(track, z, y):
    """The side of the lower body at (z, y): its half-width there, and its outward normal.

    The normal comes from how the half-width changes with height and length, so
    it leans up where the side rolls over into the top and forward where it
    turns in towards the nose.
    """
    e = 0.001
    x = side_x(track, z, y)
    za, zb = clamp(z - e, track.z0, track.z1), clamp(z + e, track.z0, track.z1)
    dxdy = (side_x(track, z, y + e) - side_x(track, z, y - e)) / (2 * e)
    dxdz = (side_x(track, zb, y) - side_x(track, za, y)) / (zb - za)
    n = (1.0, -dxdy, -dxdz)
    ln = math.sqrt(sum(c * c for c in n))
    return x, (n[0] / ln, n[1] / ln, n[2] / ln)


def flank_insert(part, track, z, y, size, mat_front, mat_side='black', proud=0.004, **kw):
    """An insert on each side of the lower body, square to the skin at (z, y).

    Turned to face along the skin's normal rather than straight out sideways:
    over a wheel the side swells, and a lamp set square to the car there had
    one end sunk into the paint.
    """
    x, n = flank(track, z, y)
    for side in (1, -1):
        w = (side * n[0], n[1], n[2])
        u = (-w[1] * w[0], 1 - w[1] * w[1], -w[1] * w[2])
        lu = math.sqrt(sum(c * c for c in u))
        u = tuple(c / lu for c in u)
        r = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
        centre = (side * x + w[0] * proud, y + w[1] * proud, z + w[2] * proud)
        insert(part, centre, size, mat_front, mat_side, axes=(r, u, w), **kw)


def spaced(a, b, normal_at, max_step, turn, fine=0.003):
    """Positions from a to b: never more than `max_step` apart, and closer
    wherever the skin's normal turns, so no gap spans more than `turn` of it."""
    steps = max(1, int(math.ceil(abs(b - a) / fine)))
    out = [a]
    last = normal_at(a)
    bent = 0.0
    for i in range(1, steps + 1):
        t = lerp(a, b, i / steps)
        n = normal_at(t)
        bent += max(math.acos(clamp(sum(p * q for p, q in zip(m, k)), -1.0, 1.0)) for m, k in zip(last, n))
        last = n
        if bent >= turn or abs(t - out[-1]) >= max_step - 1e-9:
            out.append(t)
            bent = 0.0
    if out[-1] != b:
        if abs(b - out[-1]) < 0.3 * max_step and len(out) > 1:
            out[-1] = b
        else:
            out.append(b)
    return out


def wrap_lamp(part, track, end, y0, y1, x_inner, wrap, zones, lift=0.0055, border=0.012,
              cols_cap=4, max_step=0.05, drl=0.0, projectors=(), inner=None):
    """A lamp cluster that runs across an end face and round the corner.

    end is +1 for the nose and -1 for the tail. The lens spans heights y0..y1,
    starts x_inner out from the centreline on the end face, follows the skin
    round the corner and runs `wrap` metres along the flank. `zones` divides it
    along that path: [(u0, u1, material), ...] with u from 0 at the inner end
    to 1 at the far end of the wrap. A black housing shows as a border round it,
    2mm under the lens.

    What is behind the lens, for a lamp that should not read as one flat
    colour. With `drl` the headlamp zone becomes a reflector, the lamp's chrome
    bowl in a slot of its own so the page can light it at night, under a
    running-light strip that high along its top; `projectors`, (dx, r) apart
    from the lamp's centre, stand round lenses on the reflector, again in a
    slot of their own, dark glass by day and the hottest light at night; `inner`,
    (dx, w, h), sets a dark element in the middle of a tail lamp, which then
    reads as a lit ring round it. Each stands 4mm proud of the lens.

    The lens is a sheet of flat facets laid over a curved skin, and a facet is
    a chord: on a convex skin its middle sits nearer the paint than its
    corners do. So its rows and its columns along the flank are spaced by how
    fast the skin under them turns — close over a shoulder or round the
    corner, `max_step` apart where it is flat — and every point is lifted
    along the skin's own normal rather than straight out sideways, which near
    the top of the side, where the skin rolls over, lifts it hardly at all.
    The skin as built is not quite the smooth surface these points are worked
    out from — between its sections it is flat facets too — so where the part
    knows the body it is laid on, each point is then pushed out until it
    really stands `lift` clear of it. check_clearance() holds the result to
    that.

    Returns the centre of the part of the lens on the end face — of its
    reflector, under a running light — which is where the page puts the light
    it casts.
    """
    z_end = track.z1 if end > 0 else track.z0
    cap_n = (0.0, 0.0, float(end))
    # How far the skin may turn between two rows or columns: 6 degrees under
    # a lens 5.5mm up, far more under a bumper band stood further off — the
    # dip between two points grows with the square of how far apart they are.
    turn = math.radians(6) * max(1.0, lift / 0.0055) ** 2

    def floor_at(z):
        # Never below the body's own underside, where there is no skin to follow.
        return track.at(z)['yb'] + 0.006

    def grid(ya, yb, xa, wrap_len, split=None):
        """Rows of (point on the skin, direction to lift it in, how far per metre of lift)."""
        along = [z_end - end * wrap_len * k for k in (0.0, 0.5, 1.0)]
        heights = spaced(ya, yb, lambda y: [flank(track, z, max(y, floor_at(z)))[1] for z in along], max_step, turn)
        if split is not None:
            # A row exactly where the running light starts.
            heights = sorted([h for h in heights if abs(h - split) > 0.004] + [split])
        middle = [ya, 0.5 * (ya + yb), yb]
        offsets = spaced(0.0, wrap_len, lambda d: [flank(track, z_end - end * d, max(y, floor_at(z_end - end * d)))[1]
                                                   for y in middle], max_step, turn)
        rows_out = []
        for y in heights:
            y_cap = max(y, floor_at(z_end))
            xc, n = flank(track, z_end, y_cap)
            row = []
            for c in range(cols_cap):
                row.append(((lerp(xa, xc, c / cols_cap), y_cap, z_end), cap_n, 1.0))
            # The corner is lifted clear of the end face and the side at once:
            # along the sum of their normals, far enough to be `lift` off each.
            both = tuple(a + b for a, b in zip(cap_n, n))
            cos = sum(a * b for a, b in zip(cap_n, n))
            ln = math.sqrt(sum(c * c for c in both))
            row.append(((xc, y_cap, z_end), tuple(c / ln for c in both), math.sqrt(2 / (1 + cos))))
            for d in offsets[1:]:
                z = z_end - end * d
                y_side = max(y, floor_at(z))
                x, n = flank(track, z, y_side)
                row.append(((x, y_side, z), n, 1.0))
            rows_out.append(row)
        return rows_out

    def lay(points, mat_at, side, lift_by):
        idx = [[part.v(stand_off(part, (side * b[0], b[1], b[2]), (side * d[0], d[1], d[2]), lift_by, k))
                for b, d, k in row] for row in points]
        lengths = [0.0]
        mid = points[len(points) // 2]
        for a, b in zip(mid, mid[1:]):
            lengths.append(lengths[-1] + math.dist(a[0], b[0]))
        total = lengths[-1] or 1.0
        first = len(part.faces)
        for r in range(len(points) - 1):
            for c in range(len(points[0]) - 1):
                u = 0.5 * (lengths[c] + lengths[c + 1]) / total
                y = 0.5 * (points[r][c][0][1] + points[r + 1][c][0][1])
                out = (side * (1.0 if c >= cols_cap else 0.15), 0, end * (1.0 if c < cols_cap else 0.3))
                oriented(part, [idx[r][c], idx[r][c + 1], idx[r + 1][c + 1], idx[r + 1][c]], mat_at(u, y), out)
        part.checked.extend(range(first, len(part.faces)))

    split = y1 - drl if drl > 0 else None

    def zone(u, y):
        mat = next((m for u0, u1, m in zones if u0 <= u <= u1), zones[-1][2])
        if split is not None and mat == 'headlamp':
            return 'headlamp' if y > split else 'reflector'
        return mat

    housing = grid(y0 - border, y1 + border, x_inner - border, wrap + border) if border > 0 else None
    lens = grid(y0, y1, x_inner, wrap, split)
    for side in (1, -1):
        if housing:
            lay(housing, lambda u, y: 'black', side, lift - 0.002)
        lay(lens, zone, side, lift)

    # The lamp's centre: the middle of the lens on the end face, below the
    # running light if it has one. The projectors and the inner element are
    # set out from it, on the flat of the end face, 4mm proud of the lens.
    top = split if split is not None else y1
    xc = side_x(track, z_end, 0.5 * (y0 + top))
    centre = [0.5 * (x_inner + xc), 0.5 * (y0 + top), z_end]
    proud = z_end + end * (lift + 0.004)
    yaw = 0.0 if end > 0 else math.pi
    for side in (1, -1):
        for dx, r in projectors:
            insert(part, (side * (centre[0] + dx), centre[1], proud), (2 * r, 2 * r), 'projector', 'chrome', yaw=yaw,
                   outline=circle(r, 16), depth=0.008, taper=0.12)
        if inner:
            dx, w, h = inner
            insert(part, (side * (centre[0] + dx), centre[1], proud), (w, h), 'black', 'black', yaw=yaw,
                   radius=min(w, h) * 0.3, depth=0.008, seg=2, taper=0.08)
    return centre


class Plates(Part):
    """The faces of a body's number plates, which the page letters.

    They are a mesh of their own because they are the only faces that carry
    texture coordinates: every other mesh would otherwise carry them too, for
    nothing.
    """

    def __init__(self, name):
        super().__init__(name)
        #: Per face: its centre, the plate's right and up as seen from outside, w, h.
        self.layout = []


def plate(part, plates, centre, yaw=0.0, w=0.42, h=0.11):
    """A number plate: a black frame, and a light face 4mm proud of it.

    The face goes into `plates`, the front one as 'plate' and the rear one as
    'rearplate' — the page letters them black on white and black on yellow.
    """
    insert(part, centre, (w + 0.02, h + 0.02), 'black', 'black', yaw=yaw, radius=0.012, depth=0.05)
    f = rot_frame((0, 0, 0), yaw)
    c = tuple(centre[k] + f.w[k] * 0.004 for k in range(3))
    outline = rounded_rect(w, h, 0.008)
    # Its edge, down into the frame, with the rest of the details.
    prism(part, Frame(tuple(c[k] - f.w[k] * 0.05 for k in range(3)), f.r, f.u, f.w), outline, 0.05, None, 'black')
    face = Frame(c, f.r, f.u, f.w)
    oriented(plates, [plates.v(face.at(u, v, 0)) for u, v in outline], 'plate' if f.w[2] > 0 else 'rearplate', f.w)
    plates.layout.append((c, f.r, f.u, w, h))


def realise_details(part, collection):
    """The details, as two meshes: what is laid flat on the skin — lenses,
    lamp housings, shut lines — and everything else.

    They are one to the page, which joins them back up by material, but they
    are kept apart for the ambient occlusion bake: a strip of black 3mm off
    the paint hides half the sky from the paint under it, and that shadow,
    spread across the skin's faces either side, turned every shut line into
    a grubby band.
    """
    flush = {i for i, m in enumerate(part.mats) if m in LENS_SLOTS} | set(part.checked) | set(part.flush)
    pieces = []
    for keep, name in ((lambda i: i not in flush, part.name), (lambda i: i in flush, part.name + '-flush')):
        piece = Part(name)
        piece.verts = part.verts
        for i, (face, mat) in enumerate(zip(part.faces, part.mats)):
            if keep(i):
                piece.faces.append(face)
                piece.mats.append(mat)
        obj = realise(piece, collection, smooth_angle=40)
        # Drop the vertices this half does not use.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(obj.data)
        bm.free()
        finish_shading(obj, 40)
        obj['flush'] = name.endswith('-flush')
        pieces.append(obj)
    return pieces


def realise_plates(plates, collection):
    """The plates' faces, mapped flat: u from left to right as seen from
    outside, v from bottom to top, each plate covering 0..1 of both."""
    obj = realise(plates, collection)
    mesh = obj.data
    layer = mesh.uv_layers.new(name='UVMap')
    for poly, (c, r, u, w, h) in zip(mesh.polygons, plates.layout):
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            p = (co.x - c[0], co.z - c[1], -co.y - c[2])
            # Clamped: a hair outside 0..1 and the optimiser leaves them unquantised.
            layer.data[li].uv = (clamp(sum(a * b for a, b in zip(p, r)) / w + 0.5, 0.0, 1.0),
                                 clamp(sum(a * b for a, b in zip(p, u)) / h + 0.5, 0.0, 1.0))
    return obj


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


def cabin(name, track, zs, mat_of_label, collection, cap_front='paint', cap_rear='paint',
          rows=GLASS_ROWS, row_labels=GLASS_LABELS):
    part = Part(name)
    loops, label_rows = [], []
    for z in zs:
        half, labels = cabin_half(track.at(z), rows, row_labels)
        loops.append(full_loop(half, z))
        label_rows.append(labels)
    n_half = len(label_rows[0])

    def mat_of(i, j):
        h, side = half_index(j, n_half)
        zc = 0.5 * (zs[i] + zs[i + 1])
        return mat_of_label(label_rows[i][h], h, zc, side)

    loft(part, loops, mat_of, cap0=cap_rear, cap1=cap_front)
    return realise(part, collection, closed=True)


def grid_walls(obj, heights, along_z=(), along_x=()):
    """Cuts a cutter's upright faces into a grid before it cuts anything.

    A boolean keeps the faces it is given, so a cutter's flat wall becomes
    one big face of the body with no vertices inside it, and the ambient
    occlusion, baked per vertex, is then spread across a few long triangles:
    the pickup's bed walls came out split by a hard diagonal into a light half
    and a dark one. Cut at these heights (car y) and across these stations
    (car z, car x), the walls carry the bake's gradients properly.
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    cuts = [((0, 0, y), (0, 0, 1)) for y in heights]
    cuts += [((0, -z, 0), (0, 1, 0)) for z in along_z]
    cuts += [((x, 0, 0), (1, 0, 0)) for x in along_x]
    for co, no in cuts:
        walls = [f for f in bm.faces if abs(f.normal.z) < 0.5]
        edges = {e for f in walls for e in f.edges}
        verts = {v for f in walls for v in f.verts}
        bmesh.ops.bisect_plane(bm, geom=[*verts, *edges, *walls], plane_co=co, plane_no=no)
    bm.to_mesh(obj.data)
    bm.free()


def dissolve_underside(obj, below=-0.4, smooth_angle=34.0):
    """Merges the flat faces under the car into as few as still hold their shape.

    Nobody sees the floor, but it cannot simply go: three.js draws a body's
    back faces into the shadow map, so a car without a floor would cast a
    shadow with a hole in it. Merged, it keeps its outline and its place, in a
    fraction of the triangles.
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    region = {f for f in bm.faces if f.normal.z < -0.9 and f.calc_center_median().z < below}
    edges = [e for e in bm.edges if e.link_faces and all(f in region for f in e.link_faces)]
    verts = [v for v in bm.verts if v.link_faces and all(f in region for f in v.link_faces)]
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.0), verts=verts, edges=edges,
                             delimit={'MATERIAL'})
    bm.to_mesh(obj.data)
    bm.free()
    finish_shading(obj, smooth_angle)


# ── The cabin, from inside ───────────────────────────────────────────────────
#
# The glass is see-through, so what is behind it has to be there: seats, a
# dash, a wheel, and the inside of the greenhouse itself. None of it is drawn
# from the driver's seat — the page hides the body there and draws its own
# cockpit — so all of it is only ever seen from outside, through tinted glass.
# It is built to read at that distance and no closer.


def crossing(cabin_track, body_track, z_from, z_to):
    """Where the middle of the greenhouse's glass comes down through the lower
    body's top, searching from z_from (inside the cabin) towards z_to."""
    def above(z):
        return cabin_track.at(z)['ytc'] - body_track.at(z)['ytc']

    if above(z_to) >= 0:
        return z_to
    a, b = z_from, z_to
    for _ in range(40):
        m = 0.5 * (a + b)
        a, b = (m, b) if above(m) >= 0 else (a, m)
    return 0.5 * (a + b)


def section_normals(pts):
    """Outward normals of a half-section polyline, from each point's neighbours."""
    out = []
    for i in range(len(pts)):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        out.append(norm2((b[1] - a[1], -(b[0] - a[0]))))
    return out


def cabin_liner(part, track, zs, mat_of_label, rows=GLASS_ROWS, row_labels=GLASS_LABELS,
                line_below=False, inset=0.008, tolerance=0.0015):
    """The inside of a greenhouse's frames, pillars and roof.

    Faces are drawn from their outside only, so seen from inside the cabin —
    which is where a look in through one window ends up — a pillar or the
    roof is simply not there, and the world shows through it. This lays a
    dark inner skin `inset` inside every part of the greenhouse that is not
    glass, facing in. It is coarse on purpose: a few points across each
    section, and only the stations where something changes or the shape
    bends, since it is only ever seen through tinted glass from the far side.

    `line_below` lines the panel under the side windows too, where it stands
    above the lower body's top and so can be seen from inside.
    """
    # It stops `inset` short of each end as well, inside an end wall.
    zs = [zs[0] + inset] + list(zs[1:-1]) + [zs[-1] - inset]
    s0 = cabin_half(track.at(zs[0]), rows, row_labels)[1]
    first_row = 2
    chain = [first_row, s0.index('glass'), s0.index('frame'), s0.index('rail'), s0.index('screenedge')]
    chain += [chain[-1] + 2, len(s0) - 1]
    # The spans between the chain's points, and the cabin label that decides each.
    spans = [s0[first_row], 'glass', 'frame', 'rail', 'screen', 'screen']

    def shown(k, zc, side):
        mat = mat_of_label(spans[k], chain[k], zc, side)
        if k == 0 and not line_below:
            return False
        return mat != 'glass'

    def inner(z):
        """The chain's points at z, each `inset` in along the skin's true
        normal: where the greenhouse narrows along its length, as it does
        round the rear glass, the normal leans along the car as well."""
        pts, _ = cabin_half(track.at(z), rows, row_labels)
        dz = 0.002 if z + 0.002 <= track.z1 else -0.002
        ahead, _ = cabin_half(track.at(z + dz), rows, row_labels)
        normals = section_normals(pts)
        out = []
        for i in chain:
            nx, ny = normals[i]
            tx, ty = -ny, nx
            gx, gy = (ahead[i][0] - pts[i][0]) / dz, (ahead[i][1] - pts[i][1]) / dz
            # The skin's normal: square to the section's tangent and to the
            # direction the point moves in as z grows.
            n3 = (ty * 1.0 - 0.0 * gy, 0.0 * gx - tx * 1.0, tx * gy - ty * gx)
            ln = math.sqrt(sum(c * c for c in n3)) or 1.0
            n3 = tuple(c / ln for c in n3)
            if n3[0] * nx + n3[1] * ny < 0:
                n3 = tuple(-c for c in n3)
            out.append((pts[i][0] - n3[0] * inset, pts[i][1] - n3[1] * inset, (nx, ny), z - n3[2] * inset))
        return out

    def pattern(i, side=1):
        zc = 0.5 * (zs[i] + zs[i + 1])
        return tuple(shown(k, zc, side) for k in range(len(spans)))

    # Stations: the ends, wherever the pattern of spans changes, and as few
    # more as keep the skin within `tolerance` of its true shape.
    keep = [0]
    i = 0
    while i < len(zs) - 1:
        j = i + 1
        while j < len(zs) - 1 and pattern(j) == pattern(i):
            a, b = inner(zs[i]), inner(zs[j + 1])
            fits = True
            for m in range(i + 1, j + 1):
                t = (zs[m] - zs[i]) / (zs[j + 1] - zs[i])
                for p, q, r in zip(inner(zs[m]), a, b):
                    if math.hypot(p[0] - lerp(q[0], r[0], t), p[1] - lerp(q[1], r[1], t)) > tolerance:
                        fits = False
            if not fits:
                break
            j += 1
        keep.append(j)
        i = j

    sections = {k: inner(zs[k]) for k in keep}
    first = len(part.faces)
    for side in (1, -1):
        for a, b in zip(keep, keep[1:]):
            zc = 0.5 * (zs[a] + zs[b])
            pa, pb = sections[a], sections[b]
            for k in range(len(spans)):
                if not shown(k, zc, side):
                    continue
                quad = [part.v((side * p[0], p[1], p[3])) for p in (pa[k], pa[k + 1], pb[k + 1], pb[k])]
                n = norm2((pa[k][2][0] + pa[k + 1][2][0], pa[k][2][1] + pa[k + 1][2][1]))
                oriented(part, quad, 'interior', (-side * n[0], -n[1], 0.0))
    part.inside.append((first, len(part.faces), 0.002))


def end_panel(collection, name, track, z, end, holes, rows=GLASS_ROWS, row_labels=GLASS_LABELS,
              setback=0.016, inset=0.007):
    """The inside of a greenhouse's flat end wall, its windows let through it.

    `end` is -1 for the back of the cabin. `holes` are (x, y, w, h, r): the
    same rounded rectangles the windows were cut with.
    """
    half, _ = cabin_half(track.at(z), rows, row_labels)
    normals = section_normals(half)
    half = [(x - n[0] * inset, y - n[1] * inset) for (x, y), n in zip(half, normals)]
    zp = z - end * setback
    outline = [(x, y) for x, y in half] + [(-x, y) for x, y in reversed(half[1:-1])]
    bm = bmesh.new()

    def loop(points):
        vs = [bm.verts.new(to_blender((x, y, zp))) for x, y in points]
        return [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]

    edges = loop(outline)
    for x, y, w, h, r in holes:
        lap = WINDOW_LAP
        edges += loop([(x + u, y + v) for u, v in rounded_rect(w + 2 * lap, h + 2 * lap, r + lap)])
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=to_blender((0, 0, -end)))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material('interior'))
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    finish_shading(obj, 34.0)
    return obj


#: How far an opening runs on under its surround, all round.
WINDOW_LAP = 0.004


def window_cutters(collection, z, end, holes, recess=0.010):
    """Cutters that let windows into a greenhouse's end wall at z.

    Each runs from outside the wall to `recess` inside it: cut away, it
    leaves an opening lined in black, closed by a pane of glass set back by
    `recess` — glass in the wall, rather than a glass sticker on paint. The
    opening is a little larger than the window, so its edge is under the
    surround: seen at an angle past the surround's inner edge there is then
    black opening rather than a sliver of paint.
    """
    cutters = []
    for x, y, w, h, r in holes:
        p = Part('cutter')
        frame = Frame((x, y, z + end * 0.03), (1, 0, 0), (0, 1, 0), (0, 0, -end))
        outline = rounded_rect(w + 2 * WINDOW_LAP, h + 2 * WINDOW_LAP, r + WINDOW_LAP)
        prism(p, frame, outline, 0.03 + recess, 'glass', 'black', back='black')
        cutters.append(realise(p, collection, closed=True))
    return cutters


def window_surround(part, z, end, holes, band=0.02, proud=0.002):
    """A flat black rubber surround round each window, just proud of the wall."""
    for x, y, w, h, r in holes:
        inner = [part.v((x + u, y + v, z + end * proud)) for u, v in rounded_rect(w, h, r)]
        outer = [part.v((x + u, y + v, z + end * proud))
                 for u, v in rounded_rect(w + 2 * band, h + 2 * band, r + band)]
        for i in range(len(inner)):
            j = (i + 1) % len(inner)
            oriented(part, [outer[i], outer[j], inner[j], inner[i]], 'black', (0, 0, end))


def seat_back(part, x, z, base, top, width=0.46, recline=-0.22, trim=True, headrests=(0.0,),
              depth=0.10, headrest=(0.24, 0.13)):
    """A seat back standing in the cabin, with a trim-coloured panel and headrests.

    The panel is a slot of its own, 'seat', which the page colours like the
    trim but without the trim's glow: on the hatch's cyan, the panels lit up
    the dark cabin at night like two passengers' eyes in the windscreen.

    Its front face rises from (x, base, z) — below the window line, out of
    sight — leaning back by `recline` to `top`; `headrests` are their x
    offsets from the seat's middle, for a bench.
    """
    frame = rot_frame((0, 0, 0), pitch=recline)
    up, fwd = frame.u, frame.w
    height = (top - base) / up[1]
    centre = (x, base + up[1] * height / 2, z + up[2] * height / 2)
    insert(part, centre, (width, height), 'interior', 'interior', pitch=recline, radius=0.06, depth=depth,
           seg=2, closed=True)
    if trim:
        for dx in headrests:
            c = (x + dx, centre[1] + fwd[1] * 0.004 + up[1] * 0.03, centre[2] + fwd[2] * 0.004 + up[2] * 0.03)
            panel = Frame(c, frame.r, frame.u, frame.w)
            oriented(part, [part.v(panel.at(u, v, 0)) for u, v in rounded_rect(0.16, height * 0.62, 0.04, 2)],
                     'seat', fwd)
    hw, hh = headrest
    for dx in headrests:
        rise = height + 0.03 + hh / 2
        c = (x + dx, base + up[1] * rise - fwd[1] * 0.015, z + up[2] * rise - fwd[2] * 0.015)
        insert(part, c, headrest, 'interior', 'interior', pitch=recline, radius=0.045, depth=0.07, seg=2,
               closed=True)


def dashboard(part, z0, z1, top, width, depth=0.14):
    """The dash: a dark slab under the windscreen, from z0 back to z1."""
    insert(part, (0, top, 0.5 * (z0 + z1)), (width, z1 - z0), 'black', 'black', pitch=-math.pi / 2,
           radius=0.05, depth=depth, seg=2, closed=True)


def steering_wheel(part, centre, tilt, reach, radius=0.15):
    """A wheel on the right, as Singapore drives: its face turned up towards
    the driver by `tilt`, on a column running `reach` down into the dash."""
    ct, st = math.cos(tilt), math.sin(tilt)
    column = (0, -st, ct)
    torus(part, Frame(centre, (1, 0, 0), (0, ct, st), column), radius, 0.016, 16, 5, 'black')
    tip = tuple(c + d * reach for c, d in zip(centre, column))
    tube(part, centre, tip, 0.022, 6, 'black', caps=False)


# ── Checks ───────────────────────────────────────────────────────────────────
#
# A lens is a thin sheet laid a few millimetres over the paint, and nothing
# about building it guarantees that it stays over the paint: on a tight curve
# the skin can bulge through between its points, and an insert can be placed a
# few millimetres short of the face it was meant to stand on. Both happened, and
# both are easy to miss in a viewer and plain on the road. So the build measures
# them, and refuses to export a body where any lamp dips into it.

LENS_SLOTS = ('headlamp', 'reflector', 'projector', 'taillamp', 'brake', 'reflex', 'reverse', 'indicator')
#: How far every point of a lamp has to stand clear of the skin under it.
MIN_CLEARANCE = 0.001

#: Directions to count skin crossings along, picked to miss edges and corners.
RAYS = ((0.31, 0.23, 0.92), (-0.71, 0.53, 0.46), (0.17, -0.89, 0.42))


class BuildError(Exception):
    pass


class Skin:
    """A body's outer skins as built — arches cut and all — to measure against.

    clearance() is the distance from a point to the nearest skin, negative for
    a point inside one, however close to the surface it is. Inside is decided
    by counting how often rays from the point cross the skin, not by the normal
    of the nearest face, which near an edge of the skin can point either way.
    """

    def __init__(self, shells):
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree

        depsgraph = bpy.context.evaluated_depsgraph_get()
        self.trees = [BVHTree.FromObject(o, depsgraph) for o in shells]
        self.rays = [Vector(d).normalized() for d in RAYS]
        self.vector = Vector

    def _crossings(self, tree, origin, direction):
        count = 0
        for _ in range(64):
            loc, _, _, _ = tree.ray_cast(origin, direction)
            if loc is None:
                break
            count += 1
            origin = loc + direction * 1e-5
        return count

    def _signed(self, tree, q):
        loc, _, _, distance = tree.find_nearest(q)
        if loc is None:
            return math.inf
        inside = sum(self._crossings(tree, q, d) % 2 for d in self.rays) >= 2
        return -distance if inside else distance

    def clearance(self, p):
        q = self.vector(to_blender(p))
        return min(self._signed(tree, q) for tree in self.trees)

    def depth(self, p):
        """How far inside the body a point is: inside any one of its skins."""
        q = self.vector(to_blender(p))
        return max(-self._signed(tree, q) for tree in self.trees)


def sample_face(points, steps=3):
    """Points spread over a face: its corners, along its edges and across it."""
    out = []
    a = points[0]
    for b, c in zip(points[1:], points[2:]):
        for i in range(steps + 1):
            for j in range(steps + 1 - i):
                u, v = i / steps, j / steps
                w = 1 - u - v
                out.append(tuple(w * a[k] + u * b[k] + v * c[k] for k in range(3)))
    return out


def check_clearance(part):
    """Fails the build if any lens, lamp housing or laid-on shut line sits under
    1mm off the body."""
    faces = sorted({i for i, m in enumerate(part.mats) if m in LENS_SLOTS} | set(part.checked))
    worst = []
    for fi in faces:
        corners = [part.verts[i] for i in part.faces[fi]]
        low = min((part.skin.clearance(p), p) for p in sample_face(corners))
        if low[0] < MIN_CLEARANCE:
            worst.append((low[0], fi, low[1]))
    if worst:
        worst.sort()
        lines = [f'{part.name}: {len(worst)} lamp or shut-line faces sit less than '
                 f'{MIN_CLEARANCE * 1000:.0f}mm clear of the body']
        for d, fi, p in worst[:12]:
            lines.append(f'  {part.mats[fi]} face at ({p[0]:.3f}, {p[1]:.3f}, {p[2]:.3f}): {d * 1000:.1f}mm')
        raise BuildError('\n'.join(lines))
    print(f'checked {part.name}: {len(faces)} lamp and shut-line faces clear of the body')


def check_inside(part):
    """Fails the build if anything inside the cabin comes through its skin.

    A seat back or a dash that pokes through the glass or the roof shows as a
    dark blot on the outside of the car, so every face built inside the cabin
    is held a few millimetres within it — or within the lower body, which is
    where the parts below the window line are.
    """
    worst = []
    count = 0
    for first, end, need in part.inside:
        for fi in range(first, end):
            count += 1
            corners = [part.verts[i] for i in part.faces[fi]]
            low = min((part.skin.depth(p), p) for p in sample_face(corners, steps=2))
            if low[0] < need:
                worst.append((low[0] - need, low[0], fi, low[1]))
    if worst:
        worst.sort()
        lines = [f'{part.name}: {len(worst)} faces inside the cabin come within reach of its skin']
        for _, d, fi, p in worst[:12]:
            lines.append(f'  {part.mats[fi]} face at ({p[0]:.3f}, {p[1]:.3f}, {p[2]:.3f}): {d * 1000:.1f}mm inside')
        raise BuildError('\n'.join(lines))
    if count:
        print(f'checked {part.name}: {count} faces inside the cabin stay inside it')


# ── Ambient occlusion ────────────────────────────────────────────────────────
#
# Nothing in the scene darkens a corner the sun does not reach: the page has
# no ambient occlusion pass, so wheel wells, grille recesses and the foot of
# the greenhouse were lit as if they were flat. Each body carries its own,
# baked here once into a colour per vertex that the page multiplies into the
# paint.

#: How far round each point the bake looks for something that hides the sky.
AO_DISTANCE = 0.3
AO_SAMPLES = 64
#: The darkest it gets. A vertex the bake finds fully hidden is usually a
#: buried one, and its darkness is spread across every face it touches.
AO_FLOOR = 0.4
#: Parts that are not occluded paint but light or glass: they stay as they are.
AO_EXEMPT = LENS_SLOTS + ('plate', 'rearplate', 'glass', 'screen')


def bake_ao(collection):
    """Bakes how much of the sky every vertex of a body can see, nearby."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = AO_SAMPLES
    if scene.world is None:
        scene.world = bpy.data.worlds.new('ao')
    scene.world.light_settings.distance = AO_DISTANCE
    objs = [o for o in collection.objects if o.type == 'MESH']
    for o in objs:
        attr = o.data.color_attributes.new(name='AO', type='FLOAT_COLOR', domain='POINT')
        o.data.color_attributes.active_color = attr
        o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
    # What lies flat on the skin neither shades it nor is shaded: see realise_details().
    flush = [o for o in objs if o.get('flush')]
    baked = [o for o in objs if not o.get('flush')]
    for o in flush:
        o.hide_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in baked:
        o.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in flush:
        o.hide_render = False
    for o in objs:
        mesh = o.data
        data = mesh.color_attributes['AO'].data
        exempt = set()
        for poly in mesh.polygons:
            if o in flush or mesh.materials[poly.material_index].name in AO_EXEMPT:
                exempt.update(poly.vertices)
        for i, d in enumerate(data):
            k = 1.0 if i in exempt else AO_FLOOR + (1 - AO_FLOOR) * d.color[0]
            d.color = (k, k, k, 1.0)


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
        export_texcoords=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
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
        bake_ao(collection)
        export(name, collection)
        # Out of the scene once exported: the next body is built in the same
        # place, and this one would otherwise shade it.
        bpy.context.scene.collection.children.unlink(collection)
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
    """A Track with the wheel-arch blisters added on top of it.

    The track is wider than any of these bodies, so every one of them has to
    swell out over its wheels. `rear` scales the back pair, for a car that
    should look heavier over the driven wheels.
    """

    def __init__(self, track, w, wb, wt, half=0.66, rear=1.0):
        self.track, self.fw, self.fwb, self.fwt, self.half = track, w, wb, wt, half
        self.rear = rear
        self.z0, self.z1 = track.z0, track.z1

    def at(self, z):
        s = self.track.at(z)
        k = bump(z, AXLES[0], self.half) + self.rear * bump(z, AXLES[1], self.half)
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

    # Under the glass the top of the lower body is the cabin's floor, and
    # dark; it turns to paint again a centimetre past where the screens
    # come down through it.
    floor = (crossing(glass_track, body, -1.2, -1.66) - 0.01, crossing(glass_track, body, 0.4, 0.645) + 0.01)

    zs = stations(tail, nose, 0.09, dense=[(tail, -1.5, 0.03), (1.5, nose, 0.025)],
                  extra=[0.56, -0.62, 0.64, *floor])

    def lower_mat(label, h, z, side):
        if label == 'bottom':
            return 'black'
        if label == 'sill' and -0.80 < z < 0.80:
            return 'black'
        if label == 'top' and floor[0] < z < floor[1]:
            return 'interior'
        return 'paint'

    shell = lower_body('hatch-body', body, zs, lower_mat, col)
    cut(shell, arch_cutters(col))
    dissolve_underside(shell)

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

    greenhouse = cabin('hatch-cabin', glass_track, gzs, cabin_mat, col)

    plates = Plates('hatch-plates')
    details = Part('hatch-details', Skin([shell, greenhouse]))

    # Inside: two front seats and a bench behind them, a parcel shelf under
    # the hatch glass, the dash and the wheel, and the inside of the frames.
    cabin_liner(details, glass_track, gzs, cabin_mat)
    first = len(details.faces)
    for side in (1, -1):
        seat_back(details, side * 0.31, -0.02, 0.18, 0.47)
    seat_back(details, 0, -0.95, 0.20, 0.44, width=1.10, headrests=(-0.36, 0.36))
    insert(details, (0, 0.38, -1.30), (1.10, 0.30), 'black', 'black', pitch=-math.pi / 2, radius=0.03,
           depth=0.06, seg=2, closed=True)
    dashboard(details, 0.30, 0.50, 0.40, 1.32)
    steering_wheel(details, (-0.31, 0.40, 0.22), 0.55, 0.14)
    details.inside.append((first, len(details.faces), 0.004))

    # Shut lines: the door, and the bonnet's edges along the wings.
    for z in (0.56, -0.62):
        strip_across(details, lower_half, body, z, 3, 13, 0.008, 0.002, 'black')
    # The bonnet's edges, 14mm wide: at 9mm they were under a pixel across
    # from the front camera, and broke up into dots.
    strip_along(details, lower_half, body, 13.2, 0.66, 1.60, 0.014, 0.0035, 'black', steps=60)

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
    flank_insert(details, body, 0.70, 0.13, (0.07, 0.022), 'indicator', radius=0.01, depth=0.05)

    # Mirrors, capped in the trim colour.
    mirror_pair(details, 0.80, 0.37, 0.50, 'trim')

    # Front: lamps that wrap round the corners either side of a slim grille, the
    # trim stripe across the nose, the plate, a wide lower intake with fog lamps,
    # and a splitter.
    head = wrap_lamp(details, body, 1, -0.105, -0.012, 0.33, 0.13,
                     [(0.0, 0.8, 'headlamp'), (0.8, 1.0, 'indicator')],
                     drl=0.016, projectors=((0.0, 0.032), (-0.10, 0.027)))
    for side in (1, -1):
        insert(details, (side * 0.56, -0.355, nose + 0.004), (0.075, 0.075), 'headlamp', 'black',
               radius=0.035, depth=0.08, outline=circle(0.035, 24))
    insert(details, (0, -0.06, nose + 0.005), (0.60, 0.09), 'black', 'black', radius=0.025, depth=0.08,
           chamfer=0.003)
    insert(details, (0, -0.105, nose + 0.008), (0.62, 0.014), 'trim', 'trim', radius=0.006, depth=0.06)
    for y in (-0.045, -0.075):
        insert(details, (0, y, nose + 0.008), (0.54, 0.008), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    plate(details, plates, (0, -0.215, nose + 0.006))
    insert(details, (0, -0.36, nose + 0.005), (0.98, 0.12), 'black', 'black', radius=0.04, depth=0.08,
           chamfer=0.003)
    for y in (-0.335, -0.385):
        insert(details, (0, y, nose + 0.008), (0.84, 0.01), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    insert(details, (0, -0.475, nose + 0.012), (1.30, 0.03), 'black', 'black', radius=0.012, depth=0.12)

    # Wipers, parked at the foot of the screen.
    wiper(details, (-0.58, 0.345, 0.575), (0.02, 0.362, 0.585))
    wiper(details, (0.06, 0.345, 0.575), (0.60, 0.36, 0.56))

    # Rear: wrap-around tail lamps with reverse lamps inboard, the plate on the
    # tailgate, a diffuser and twin exhausts. Roof spoiler over the glass.
    rear = wrap_lamp(details, body, -1, 0.07, 0.19, 0.40, 0.10,
                     [(0.0, 0.2, 'reverse'), (0.2, 1.0, 'taillamp')], inner=(0.04, 0.12, 0.055))
    for side in (1, -1):
        # Red reflectors in the bumper's corners: passive, not lamps.
        insert(details, (side * 0.62, -0.30, tail - 0.003), (0.12, 0.03), 'reflex', 'black',
               yaw=math.pi, radius=0.012, depth=0.08)
        tube(details, (side * 0.13, -0.405, tail + 0.05), (side * 0.13, -0.405, tail - 0.045), 0.038, 20, 'chrome')
        tube(details, (side * 0.13, -0.405, tail - 0.0451), (side * 0.13, -0.405, tail - 0.046), 0.026, 20, 'black')
    plate(details, plates, (0, 0.03, tail - 0.004), yaw=math.pi)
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

    check_clearance(details)
    check_inside(details)
    realise_details(details, col)
    realise_plates(plates, col)

    return {
        'headlamps': [[s * head[0], head[1], head[2]] for s in (1, -1)],
        'taillamps': [[s * rear[0], rear[1], rear[2]] for s in (1, -1)],
        'reverse': [[s * 0.43, rear[1], rear[2]] for s in (1, -1)],
    }


# ── The van ──────────────────────────────────────────────────────────────────
#
# A compact people-carrier: a short sloping nose, a steep screen, and a long
# flat roof carried to a vertical tail with split rear doors. Black plastic over
# the arches and round both bumpers, windows all the way back behind black
# pillars, a sliding side door, and the roof bars the data asks for.


@builder
def van(col):
    nose, tail = 1.79, -1.78

    def sec(**over):
        base = dict(yb=-0.55, ysh=0.12, yt=0.44, ytc=0.45, w=0.92, wb=0.885, wt=0.87,
                    rb=0.05, rs=0.04, rt=0.05)
        base.update(over)
        return base

    body = Flared(Track([
        (tail, sec(yb=-0.48, ysh=0.10, yt=0.40, ytc=0.41, w=0.84, wb=0.80, wt=0.80, rb=0.04, rt=0.04)),
        (-1.76, sec(yb=-0.52, yt=0.43, ytc=0.44, w=0.89, wb=0.86, wt=0.85)),
        (-1.70, sec(yb=-0.54, w=0.915, wb=0.88, wt=0.865)),
        (-1.55, sec()),
        (0.80, sec()),
        (1.18, sec(yt=0.43, ytc=0.45, ysh=0.10)),
        (1.45, sec(yt=0.34, ytc=0.37, ysh=0.06)),
        (1.66, sec(yb=-0.55, ysh=0.03, yt=0.25, ytc=0.28, w=0.90, wb=0.865, wt=0.84)),
        (1.74, sec(yb=-0.53, ysh=0.0, yt=0.20, ytc=0.22, w=0.87, wb=0.83, wt=0.80, rt=0.06)),
        (nose, sec(yb=-0.50, ysh=-0.02, yt=0.15, ytc=0.17, w=0.80, wb=0.76, wt=0.74, rb=0.04, rt=0.06)),
    ]), w=0.075, wb=0.07, wt=0.02)

    def cab(**over):
        base = dict(yb=0.40, wb=0.865, yt=1.31, ytc=1.36, wt=0.80, rt=0.11)
        base.update(over)
        return base

    glass_track = Track([
        (-1.765, cab(yt=1.26, ytc=1.30, wt=0.75, wb=0.84, rt=0.09)),
        (-1.735, cab(yt=1.30, ytc=1.345, wt=0.785, wb=0.86)),
        (-1.65, cab()),
        (0.70, cab()),
        (0.78, cab(yt=1.25, ytc=1.30, wt=0.795)),
        (1.10, cab(yt=0.62, ytc=0.66, wt=0.83, rt=0.07)),
        (1.19, cab(yt=0.45, ytc=0.47, wt=0.845, rt=0.03)),
        (1.215, cab(yt=0.42, ytc=0.425, wt=0.85, wb=0.85, rt=0.02)),
    ])
    # The greenhouse runs straight from the rear corners to the screen, so it
    # needs sections only where it bends and where its windows change.
    gzs = stations(-1.765, 1.215, 0.3, dense=[(-1.765, -1.6, 0.035), (0.70, 1.05, 0.08), (1.05, 1.215, 0.03)],
                   extra=[0.70, 0.76, 0.44, 0.38, -0.50, -0.58, -1.58])
    rows = (0.0, 0.17, 0.21, 0.6, 0.94)
    row_labels = ('panel', 'belt', 'glass', 'glass', 'frame')

    floor = (-1.765 + 0.004, crossing(glass_track, body, 0.9, 1.215) + 0.01)
    zs = stations(tail, nose, 0.11, dense=[(tail, -1.6, 0.035), (1.55, nose, 0.03)],
                  extra=[1.15, 0.42, -0.58, *floor])

    def lower_mat(label, h, z, side):
        if label == 'bottom':
            return 'black'
        if label == 'sill':
            return 'black'
        if label == 'top' and floor[0] < z < floor[1]:
            return 'interior'
        return 'paint'

    shell = lower_body('van-body', body, zs, lower_mat, col)
    cut(shell, arch_cutters(col))
    dissolve_underside(shell)

    def cabin_mat(label, h, z, side):
        if label == 'floor':
            return 'black'
        if label in ('screen', 'screenedge'):
            if 0.70 <= z <= 0.76:
                return 'black'
            if z > 0.76:
                return 'black' if label == 'screenedge' else 'glass'
            return 'paint'
        if label in ('rail', 'panel'):
            return 'paint'
        if label == 'belt':
            return 'black'
        if z < -1.58:
            return 'paint'
        if 0.38 <= z <= 0.44 or -0.58 <= z <= -0.50:
            return 'black'
        return 'black' if label == 'frame' else 'glass'

    greenhouse = cabin('van-cabin', glass_track, gzs, cabin_mat, col, rows=rows, row_labels=row_labels)

    # The split rear doors' windows, let through the back of the greenhouse,
    # and the doors' inside round them.
    gtail = -1.765
    windows = [(side * 0.37, 0.95, 0.60, 0.42, 0.04) for side in (1, -1)]
    cut(greenhouse, window_cutters(col, gtail, -1, windows))
    end_panel(col, 'van-doors', glass_track, gtail, -1, windows, rows, row_labels)

    plates = Plates('van-plates')
    details = Part('van-details', Skin([shell, greenhouse]))

    # Inside: two front seats, two benches behind, the dash, the wheel.
    cabin_liner(details, glass_track, gzs, cabin_mat, rows, row_labels, line_below=True)
    first = len(details.faces)
    for side in (1, -1):
        seat_back(details, side * 0.33, 0.12, 0.40, 0.86)
    for z, top in ((-0.70, 0.84), (-1.38, 0.82)):
        seat_back(details, 0, z, 0.40, top, width=1.34, headrests=(-0.40, 0.40))
    dashboard(details, 0.74, 0.98, 0.66, 1.44, depth=0.24)
    steering_wheel(details, (-0.33, 0.68, 0.62), 0.75, 0.16, radius=0.16)
    details.inside.append((first, len(details.faces), 0.004))

    # Plastic over every arch, and the shut lines of the front and sliding doors.
    for z in AXLES:
        arch_lip(details, z, 0.075, 0.86, 1.03, 'black')
    strip_across(details, lower_half, body, 1.15, 9, 13, 0.008, 0.002, 'black')
    for z in (0.42, -0.58):
        strip_across(details, lower_half, body, z, 5, 13, 0.008, 0.002, 'black')

    for side in (1, -1):
        for z in (0.55, 0.30):
            x = side_x(body, z, 0.30)
            insert(details, (side * (x + 0.006), 0.30, z), (0.14, 0.026), 'black', 'black',
                   yaw=side * math.pi / 2, radius=0.01, depth=0.06)
    flank_insert(details, body, 1.47, 0.08, (0.07, 0.022), 'indicator', radius=0.01, depth=0.05)
    x = side_x(body, -1.15, 0.26)
    insert(details, (x + 0.003, 0.26, -1.15), (0.13, 0.11), 'black', 'black', yaw=math.pi / 2,
           radius=0.03, depth=0.05)
    insert(details, (x + 0.006, 0.26, -1.15), (0.12, 0.10), 'paint', 'paint', yaw=math.pi / 2,
           radius=0.028, depth=0.05)

    mirror_pair(details, 0.85, 0.60, 1.12, 'trim', reach=0.21, height=0.19, depth=0.11)

    # Roof bars, in the trim colour, on three feet each.
    for side in (1, -1):
        tube(details, (side * 0.62, 1.405, 0.55), (side * 0.62, 1.405, -1.55), 0.024, 8, 'trim')
        for z in (0.45, -0.5, -1.45):
            insert(details, (side * 0.62, 1.395, z), (0.06, 0.09), 'black', 'black', pitch=-math.pi / 2,
                   radius=0.015, depth=0.1)

    # Front.
    head = wrap_lamp(details, body, 1, 0.02, 0.135, 0.40, 0.12,
                     [(0.0, 0.82, 'headlamp'), (0.82, 1.0, 'indicator')],
                     drl=0.016, projectors=((0.0, 0.04), (-0.10, 0.033)))
    insert(details, (0, 0.075, nose + 0.005), (0.74, 0.12), 'black', 'black', radius=0.03, depth=0.08,
           chamfer=0.003)
    for y in (0.045, 0.075, 0.105):
        insert(details, (0, y, nose + 0.008), (0.66, 0.012), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    wrap_lamp(details, body, 1, -0.56, -0.17, 0.0, 0.30, [(0.0, 1.0, 'black')], lift=0.012, border=0.0,
              max_step=0.05)
    insert(details, (0, -0.34, nose + 0.016), (0.80, 0.09), 'black', 'black', radius=0.03, depth=0.08)
    insert(details, (0, -0.30, nose + 0.019), (0.62, 0.01), 'chrome', 'black', radius=0.0, depth=0.05, seg=1)
    plate(details, plates, (0, -0.24, nose + 0.02))
    for side in (1, -1):
        insert(details, (side * 0.60, -0.34, nose + 0.018), (0.07, 0.07), 'headlamp', 'black',
               radius=0.033, depth=0.08, outline=circle(0.033, 24))
    wiper(details, (-0.66, 0.475, 1.17), (0.0, 0.49, 1.165))
    wiper(details, (0.04, 0.475, 1.17), (0.66, 0.49, 1.155))

    # Rear: tall lamps up the corners, split doors with their own windows, a
    # high brake lamp, and a black bumper with a step.
    rear = wrap_lamp(details, body, -1, 0.13, 0.37, 0.70, 0.06, [(0.0, 1.0, 'taillamp')],
                     inner=(0.0, 0.05, 0.15))
    wrap_lamp(details, body, -1, -0.04, 0.10, 0.70, 0.06, [(0.0, 1.0, 'reverse')])
    wrap_lamp(details, body, -1, -0.56, -0.22, 0.0, 0.25, [(0.0, 1.0, 'black')], lift=0.012, border=0.0,
              max_step=0.05)
    insert(details, (0, -0.21, tail - 0.026), (0.70, 0.04), 'chrome', 'black', yaw=math.pi, radius=0.01,
           depth=0.06)
    plate(details, plates, (0, 0.06, tail - 0.004), yaw=math.pi)
    insert(details, (0, 0.25, tail - 0.004), (0.18, 0.03), 'chrome', 'black', yaw=math.pi, radius=0.012,
           depth=0.06)
    window_surround(details, gtail, -1, windows)
    # The high brake lamp: lit only under braking, with a glow of its own.
    chmsl = (0, 1.245, gtail - 0.01)
    insert(details, chmsl, (0.40, 0.03), 'brake', 'black', yaw=math.pi, radius=0.01, depth=0.06)
    insert(details, (0, 0.85, gtail - 0.003), (0.008, 0.9), 'black', 'black', yaw=math.pi, radius=0.0,
           depth=0.04, seg=1)
    insert(details, (0, 0.08, tail - 0.002), (0.008, 0.5), 'black', 'black', yaw=math.pi, radius=0.0,
           depth=0.04, seg=1)

    check_clearance(details)
    check_inside(details)
    realise_details(details, col)
    realise_plates(plates, col)

    return {
        'headlamps': [[s * head[0], head[1], head[2]] for s in (1, -1)],
        'taillamps': [[s * rear[0], rear[1], rear[2]] for s in (1, -1)],
        'reverse': [[s * rear[0], 0.03, rear[2]] for s in (1, -1)],
        'brake': [list(chmsl)],
    }


# ── The roadster ─────────────────────────────────────────────────────────────
#
# Long bonnet, the cabin set well back, and the front wings standing proud of
# the bonnet the way they do on a front-engined sports car. Wide hips over the
# driven wheels, a ducktail, round lamps at the back. Open: a low raked screen
# in a black frame, and a cockpit with seats, a wheel and a dash in it, because
# from the chase camera you look straight down into it. Nothing behind the
# seats — the picker promises nothing behind your head.


def screen_panel(part, y0, y1, z0, z1, hw0, hw1, wrap=0.06, cols=8, rows=3):
    """A raked, slightly wrapped windscreen, glazed on both faces."""
    grid = []
    for r in range(rows + 1):
        v = r / rows
        y, zc, hw = lerp(y0, y1, v), lerp(z0, z1, v), lerp(hw0, hw1, v)
        grid.append([(lerp(-hw, hw, c / cols), y, zc - wrap * (lerp(-1, 1, c / cols) ** 2))
                     for c in range(cols + 1)])
    for face, out in (('front', (0, 0.4, 1)), ('back', (0, -0.4, -1))):
        idx = [[part.v(p) for p in row] for row in grid]
        for r in range(rows):
            for c in range(cols):
                oriented(part, [idx[r][c], idx[r][c + 1], idx[r + 1][c + 1], idx[r + 1][c]], 'screen', out)
    # The frame round it: a slim black tube along each edge.
    corners = [grid[0][0], grid[0][-1], grid[-1][-1], grid[-1][0]]
    for row in (grid[0], grid[-1]):
        for a, b in zip(row, row[1:]):
            tube(part, a, b, 0.014, 6, 'black', caps=False)
    for a, b in ((corners[0], corners[3]), (corners[1], corners[2])):
        tube(part, a, b, 0.016, 6, 'black')


@builder
def roadster(col):
    nose, tail = 1.78, -1.76

    def sec(**over):
        base = dict(yb=-0.53, ysh=-0.01, yt=0.16, ytc=0.17, w=0.90, wb=0.86, wt=0.80,
                    rb=0.06, rs=0.04, rt=0.07)
        base.update(over)
        return base

    body = Flared(Track([
        (tail, sec(yb=-0.44, ysh=-0.02, yt=0.15, ytc=0.17, w=0.76, wb=0.70, wt=0.66, rb=0.05, rt=0.06)),
        (-1.73, sec(yb=-0.49, yt=0.20, ytc=0.22, w=0.84, wb=0.79, wt=0.74)),
        (-1.66, sec(yb=-0.52, yt=0.215, ytc=0.235, w=0.88, wb=0.83, wt=0.78)),
        (-1.45, sec(yt=0.20, ytc=0.215)),
        (-0.80, sec(yt=0.18, ytc=0.19)),
        (0.35, sec(yt=0.16, ytc=0.165)),
        (0.80, sec(yt=0.13, ytc=0.10)),
        (1.25, sec(yt=0.09, ytc=0.04)),
        (1.55, sec(ysh=-0.04, yt=0.03, ytc=-0.01)),
        (1.70, sec(yb=-0.52, ysh=-0.06, yt=-0.02, ytc=-0.05, w=0.86, wb=0.81, wt=0.74)),
        (1.75, sec(yb=-0.50, ysh=-0.08, yt=-0.05, ytc=-0.075, w=0.80, wb=0.75, wt=0.68)),
        (nose, sec(yb=-0.47, ysh=-0.10, yt=-0.08, ytc=-0.10, w=0.72, wb=0.67, wt=0.60, rb=0.04, rt=0.05)),
    ]), w=0.115, wb=0.105, wt=0.06, rear=1.25)

    zs = stations(tail, nose, 0.08, dense=[(tail, -1.5, 0.03), (1.5, nose, 0.025)],
                  extra=[0.32, -0.74])

    def lower_mat(label, h, z, side):
        if label == 'bottom':
            return 'black'
        if label == 'sill' and -0.80 < z < 0.80:
            return 'black'
        return 'paint'

    shell = lower_body('roadster-body', body, zs, lower_mat, col)

    # The cockpit is cut out of the body like the arches are.
    tub = Part('cutter')
    outline = rounded_rect(1.32, 1.04, 0.17, 4)
    frame = Frame((0, -0.27, -0.22), (1, 0, 0), (0, 0, -1), (0, 1, 0))
    prism(tub, frame, outline, 1.4, 'interior', 'interior', back='interior')
    tub_obj = realise(tub, col, closed=True)
    cut(shell, arch_cutters(col) + [tub_obj])

    plates = Plates('roadster-plates')
    details = Part('roadster-details', Skin([shell]))

    # Cockpit: seats with the trim colour as their leather inserts, a tunnel,
    # the dash, and the wheel on the right.
    recline = -0.25
    for side in (1, -1):
        x = side * 0.31
        insert(details, (x, -0.13, -0.14), (0.44, 0.42), 'interior', 'interior', pitch=-math.pi / 2,
               radius=0.07, depth=0.14, closed=True)
        insert(details, (x, 0.07, -0.30), (0.44, 0.44), 'interior', 'interior', pitch=recline,
               radius=0.08, depth=0.1, closed=True)
        insert(details, (x, 0.07, -0.296), (0.16, 0.36), 'trim', 'interior', pitch=recline,
               radius=0.05, depth=0.04)
        insert(details, (x, 0.37, -0.37), (0.24, 0.13), 'interior', 'interior', pitch=recline,
               radius=0.05, depth=0.08, closed=True)
    insert(details, (0, -0.10, -0.12), (0.16, 0.74), 'black', 'black', pitch=-math.pi / 2, radius=0.05,
           depth=0.2)
    tube(details, (0, -0.06, 0.02), (0, 0.04, -0.01), 0.008, 5, 'chrome')
    insert(details, (0, 0.14, 0.26), (1.30, 0.17), 'black', 'black', pitch=-math.pi / 2, radius=0.05,
           depth=0.26, closed=True)
    tilt = 0.45
    torus(details, Frame((-0.31, 0.19, 0.08), (1, 0, 0), (0, math.cos(tilt), -math.sin(tilt)),
                         (0, math.sin(tilt), math.cos(tilt))), 0.15, 0.017, 22, 6, 'black')
    tube(details, (-0.31, 0.19, 0.08), (-0.31, 0.11, 0.25), 0.022, 6, 'black')

    screen_panel(details, 0.15, 0.50, 0.37, 0.18, 0.73, 0.66)

    # Twin stripes in the trim colour, nose to screen and deck to tail.
    top_stripes(details, body, 0.40, 1.73, 0.06, 0.17, 'trim')
    top_stripes(details, body, -1.70, -0.80, 0.06, 0.17, 'trim')

    # Doors, vents behind the front wheels, mirrors, a filler cap on the deck.
    for z in (0.32, -0.74):
        strip_across(details, lower_half, body, z, 5, 13, 0.008, 0.002, 'black')
    for side in (1, -1):
        x = side_x(body, 0.62, -0.03)
        insert(details, (side * (x + 0.004), -0.03, 0.62), (0.26, 0.09), 'black', 'black',
               yaw=side * math.pi / 2, radius=0.03, depth=0.08)
        for k in range(3):
            insert(details, (side * (x + 0.008), -0.03, 0.54 + k * 0.08), (0.012, 0.08), 'trim', 'black',
                   yaw=side * math.pi / 2, radius=0.0, depth=0.06, seg=1)
        x = side_x(body, -0.62, 0.11)
        insert(details, (side * (x + 0.005), 0.11, -0.62), (0.10, 0.02), 'chrome', 'black',
               yaw=side * math.pi / 2, radius=0.008, depth=0.05)
    mirror_pair(details, 0.74, 0.22, 0.30, 'trim', reach=0.15, height=0.085, depth=0.09)
    insert(details, (0.56, 0.215, -1.25), (0.1, 0.1), 'chrome', 'black', pitch=-math.pi / 2,
           radius=0.05, depth=0.05, outline=circle(0.05, 14))

    # Front: lamps swept back along the wings, a wide mouth with the plate on
    # it, and a splitter under the lot.
    head = wrap_lamp(details, body, 1, -0.17, -0.105, 0.30, 0.17,
                     [(0.0, 0.85, 'headlamp'), (0.85, 1.0, 'indicator')],
                     drl=0.013, projectors=((0.0, 0.02), (-0.085, 0.018)))
    mouth = rounded_rect(0.92, 0.21, 0.09, 4)
    insert(details, (0, -0.30, nose + 0.005), (0.92, 0.21), 'black', 'black', outline=mouth, depth=0.1,
           chamfer=0.003)
    for y in (-0.27, -0.33):
        insert(details, (0, y, nose + 0.008), (0.80, 0.008), 'trim', 'black', radius=0.0, depth=0.05, seg=1)
    plate(details, plates, (0, -0.30, nose + 0.012))
    insert(details, (0, -0.465, nose + 0.025), (1.24, 0.025), 'black', 'black', radius=0.012, depth=0.14)

    # Rear: two round lamps a side, reversing lamps inboard, a diffuser with
    # twin exhausts, the plate between.
    gt = tail - 0.003
    for side in (1, -1):
        for x, r in ((0.60, 0.062), (0.44, 0.056)):
            insert(details, (side * x, 0.05, gt), (2 * r + 0.02, 2 * r + 0.02), 'black', 'black', yaw=math.pi,
                   outline=circle(r + 0.012, 24), depth=0.06, chamfer=0.003)
            insert(details, (side * x, 0.05, gt - 0.004), (2 * r, 2 * r), 'taillamp', 'black', yaw=math.pi,
                   outline=circle(r, 24), depth=0.06)
            # A dark core, so the lamp lights as a ring.
            insert(details, (side * x, 0.05, gt - 0.007), (r, r), 'black', 'black', yaw=math.pi,
                   outline=circle(r * 0.5, 24), depth=0.006, taper=0.1)
        insert(details, (side * 0.30, 0.05, gt - 0.002), (0.08, 0.08), 'reverse', 'black', yaw=math.pi,
               outline=circle(0.038, 24), depth=0.06)
        tube(details, (side * 0.22, -0.375, tail + 0.05), (side * 0.22, -0.375, tail - 0.05), 0.042, 20, 'chrome')
        tube(details, (side * 0.22, -0.375, tail - 0.0501), (side * 0.22, -0.375, tail - 0.051), 0.03, 20,
             'black')
    plate(details, plates, (0, -0.13, gt), yaw=math.pi)
    insert(details, (0, -0.37, gt), (1.0, 0.13), 'black', 'black', yaw=math.pi, radius=0.04, depth=0.08)
    for x in (-0.36, -0.12, 0.12, 0.36):
        insert(details, (x, -0.39, gt - 0.02), (0.012, 0.09), 'black', 'black', yaw=math.pi, radius=0.0,
               depth=0.05, seg=1)

    check_clearance(details)
    check_inside(details)
    realise_details(details, col)
    realise_plates(plates, col)

    return {
        'headlamps': [[s * head[0], head[1], head[2]] for s in (1, -1)],
        'taillamps': [[s * 0.60, 0.05, tail] for s in (1, -1)],
        'reverse': [[s * 0.30, 0.05, tail] for s in (1, -1)],
    }


# ── The pickup ───────────────────────────────────────────────────────────────
#
# Cab forward, tray behind. A tall, square nose with a big framed grille, a cab
# with a high beltline, and a bed cut into the body with ribbed floor, capped
# rails and a tailgate. Black plastic over the arches and both bumpers, steps
# under the doors, upright lamps at the back, and a sports bar behind the cab
# in the trim colour.


@builder
def pickup(col):
    nose, tail = 1.77, -1.76

    def sec(**over):
        base = dict(yb=-0.56, ysh=0.10, yt=0.48, ytc=0.49, w=0.92, wb=0.89, wt=0.875,
                    rb=0.05, rs=0.03, rt=0.045)
        base.update(over)
        return base

    body = Flared(Track([
        (tail, sec(yb=-0.47, ysh=0.08, yt=0.50, ytc=0.50, w=0.86, wb=0.82, wt=0.84, rb=0.04, rt=0.03)),
        (-1.74, sec(yb=-0.52, yt=0.525, ytc=0.525, w=0.905, wb=0.87, wt=0.875)),
        (-1.68, sec(yb=-0.55, yt=0.53, ytc=0.53, wt=0.88)),
        (-0.22, sec(yt=0.53, ytc=0.53)),
        (-0.12, sec()),
        (1.02, sec(yt=0.47, ytc=0.49)),
        (1.40, sec(yt=0.42, ytc=0.45, ysh=0.08)),
        (1.66, sec(ysh=0.06, yt=0.36, ytc=0.39, w=0.91, wb=0.88, wt=0.86)),
        (1.73, sec(yb=-0.53, ysh=0.03, yt=0.32, ytc=0.35, w=0.88, wb=0.84, wt=0.83, rt=0.05)),
        (nose, sec(yb=-0.50, ysh=0.0, yt=0.28, ytc=0.31, w=0.82, wb=0.78, wt=0.78, rb=0.04, rt=0.05)),
    ]), w=0.07, wb=0.065, wt=0.03)

    def cab(**over):
        base = dict(yb=0.44, wb=0.86, yt=0.90, ytc=0.94, wt=0.78, rt=0.08)
        base.update(over)
        return base

    glass_track = Track([
        (-0.125, cab(yt=0.86, ytc=0.895, wt=0.76, wb=0.85, rt=0.06)),
        (-0.10, cab(yt=0.89, ytc=0.932, wt=0.775)),
        (-0.02, cab()),
        (0.58, cab()),
        (0.66, cab(yt=0.86, ytc=0.90, wt=0.785)),
        (0.95, cab(yt=0.56, ytc=0.59, wt=0.82, rt=0.05)),
        (1.02, cab(yt=0.49, ytc=0.50, wt=0.835, rt=0.03)),
        (1.04, cab(yt=0.465, ytc=0.47, wt=0.84, wb=0.84, rt=0.02)),
    ])
    gzs = stations(-0.125, 1.04, 0.07, dense=[(0.9, 1.04, 0.025), (-0.125, -0.05, 0.025)],
                   extra=[0.58, 0.64, 0.20, 0.14, -0.04])

    floor = (-0.125 + 0.004, crossing(glass_track, body, 0.8, 1.04) + 0.01)
    zs = stations(tail, nose, 0.09, dense=[(tail, -1.6, 0.03), (1.55, nose, 0.025), (-0.3, -0.05, 0.03)],
                  extra=[1.0, 0.18, -0.16, *floor])

    def lower_mat(label, h, z, side):
        if label in ('bottom', 'sill'):
            return 'black'
        if label == 'top' and floor[0] < z < floor[1]:
            return 'interior'
        return 'paint'

    shell = lower_body('pickup-body', body, zs, lower_mat, col)

    bed = Part('cutter')
    frame = Frame((0, 0.065, -0.94), (1, 0, 0), (0, 0, -1), (0, 1, 0))
    prism(bed, frame, rounded_rect(1.60, 1.48, 0.03, 2), 1.2, 'paint', 'paint', back='black')
    bed_obj = realise(bed, col, closed=True)
    grid_walls(bed_obj, (0.20, 0.35), along_z=[-1.50 + 0.2 * k for k in range(7)],
               along_x=[-0.6 + 0.2 * k for k in range(7)])
    cut(shell, arch_cutters(col) + [bed_obj])
    dissolve_underside(shell)

    def cabin_mat(label, h, z, side):
        if label == 'floor':
            return 'black'
        if label in ('screen', 'screenedge'):
            if 0.58 <= z <= 0.64:
                return 'black'
            if z > 0.64:
                return 'black' if label == 'screenedge' else 'glass'
            return 'paint'
        if label == 'rail':
            return 'paint'
        if label == 'belt':
            return 'black'
        if z < -0.04:
            return 'paint'
        if 0.14 <= z <= 0.20:
            return 'black'
        return 'black' if label == 'frame' else 'glass'

    greenhouse = cabin('pickup-cabin', glass_track, gzs, cabin_mat, col)

    # The cab's rear window, let through its back wall, and the wall's inside.
    gback = -0.125
    windows = [(0, 0.70, 0.90, 0.25, 0.04)]
    cut(greenhouse, window_cutters(col, gback, -1, windows))
    end_panel(col, 'pickup-back-wall', glass_track, gback, -1, windows)

    plates = Plates('pickup-plates')
    details = Part('pickup-details', Skin([shell, greenhouse]))

    # Inside: two seats, the dash, the wheel.
    cabin_liner(details, glass_track, gzs, cabin_mat)
    first = len(details.faces)
    for side in (1, -1):
        seat_back(details, side * 0.33, 0.30, 0.42, 0.66)
    dashboard(details, 0.64, 0.84, 0.57, 1.40)
    steering_wheel(details, (-0.33, 0.56, 0.58), 0.55, 0.14)
    details.inside.append((first, len(details.faces), 0.004))
    for z in AXLES:
        arch_lip(details, z, 0.09, 0.86, 1.035, 'black')
    strip_across(details, lower_half, body, 1.0, 9, 13, 0.008, 0.002, 'black')
    strip_across(details, lower_half, body, 0.18, 5, 13, 0.008, 0.002, 'black')
    strip_across(details, lower_half, body, -0.16, 3, 13, 0.012, 0.002, 'black')

    for side in (1, -1):
        x = side_x(body, 0.30, 0.40)
        insert(details, (side * (x + 0.006), 0.40, 0.30), (0.14, 0.026), 'black', 'black',
               yaw=side * math.pi / 2, radius=0.01, depth=0.06)
        # Steps under the doors.
        insert(details, (side * 0.95, -0.585, 0.0), (0.15, 1.36), 'black', 'black', pitch=-math.pi / 2,
               radius=0.02, depth=0.035, closed=True)
        # Bed rail caps, overhanging the bed by 5mm: flush with its walls,
        # their inner faces fought with the paint as a ragged black comb.
        insert(details, (side * 0.85, 0.538, -0.95), (0.11, 1.50), 'black', 'black', pitch=-math.pi / 2,
               radius=0.02, depth=0.04, closed=True)
    flank_insert(details, body, 1.47, 0.16, (0.07, 0.022), 'indicator', radius=0.01, depth=0.05)
    x = side_x(body, -1.25, 0.30)
    insert(details, (x + 0.003, 0.30, -1.25), (0.13, 0.11), 'black', 'black', yaw=math.pi / 2,
           radius=0.03, depth=0.05)
    insert(details, (x + 0.006, 0.30, -1.25), (0.12, 0.10), 'paint', 'paint', yaw=math.pi / 2,
           radius=0.028, depth=0.05)

    mirror_pair(details, 0.84, 0.58, 0.96, 'trim', reach=0.2, height=0.15, depth=0.1)

    # The bed: a ribbed floor, and a sports bar over its front.
    for k in range(6):
        xr = -0.6 + k * 0.24
        insert(details, (xr, 0.075, -0.94), (0.035, 1.40), 'trim', 'black', pitch=-math.pi / 2,
               radius=0.0, depth=0.03, seg=1)
    for side in (1, -1):
        tube(details, (side * 0.72, 0.50, -0.30), (side * 0.72, 0.93, -0.30), 0.03, 8, 'trim')
        tube(details, (side * 0.72, 0.93, -0.30), (side * 0.72, 0.55, -0.66), 0.025, 8, 'trim')
    tube(details, (-0.72, 0.93, -0.30), (0.72, 0.93, -0.30), 0.03, 8, 'trim')

    # Cab rear window.
    window_surround(details, gback, -1, windows, band=0.03)

    # Front: a framed grille the height of the lamps, the bumper wrapped round
    # in black with fog lamps and a skid plate.
    head = wrap_lamp(details, body, 1, 0.11, 0.245, 0.52, 0.12,
                     [(0.0, 0.8, 'headlamp'), (0.8, 1.0, 'indicator')],
                     drl=0.017, projectors=((0.0, 0.045), (-0.10, 0.033)))
    insert(details, (0, 0.085, nose + 0.006), (1.02, 0.40), 'chrome', 'black', radius=0.05, depth=0.08,
           chamfer=0.004)
    insert(details, (0, 0.085, nose + 0.010), (0.94, 0.34), 'black', 'black', radius=0.04, depth=0.08)
    for y in (-0.03, 0.04, 0.11, 0.18):
        insert(details, (0, y, nose + 0.014), (0.90, 0.03), 'chrome', 'black', radius=0.008, depth=0.06)
    wrap_lamp(details, body, 1, -0.57, -0.13, 0.0, 0.26, [(0.0, 1.0, 'black')], lift=0.015, border=0.0,
              max_step=0.05)
    plate(details, plates, (0, -0.28, nose + 0.022))
    for side in (1, -1):
        insert(details, (side * 0.62, -0.25, nose + 0.02), (0.09, 0.09), 'headlamp', 'black',
               radius=0.04, depth=0.08, outline=circle(0.04, 24))
    insert(details, (0, -0.455, nose + 0.025), (0.74, 0.07), 'chrome', 'black', radius=0.02, depth=0.08)
    wiper(details, (-0.64, 0.505, 0.995), (0.02, 0.52, 0.99))
    wiper(details, (0.06, 0.505, 0.995), (0.66, 0.52, 0.98))

    # Rear: upright lamps, the tailgate's shut lines and handle, a black step
    # bumper with the plate in it.
    rear = wrap_lamp(details, body, -1, 0.20, 0.47, 0.74, 0.05, [(0.0, 1.0, 'taillamp')],
                     inner=(0.0, 0.05, 0.15))
    wrap_lamp(details, body, -1, 0.05, 0.17, 0.74, 0.05, [(0.0, 1.0, 'reverse')])
    gt = tail - 0.002
    insert(details, (0, -0.135, gt), (1.50, 0.01), 'black', 'black', yaw=math.pi, radius=0.0, depth=0.04, seg=1)
    insert(details, (0, 0.40, gt - 0.002), (0.22, 0.045), 'black', 'black', yaw=math.pi, radius=0.015,
           depth=0.05)
    wrap_lamp(details, body, -1, -0.57, -0.17, 0.0, 0.20, [(0.0, 1.0, 'black')], lift=0.015, border=0.0,
              max_step=0.05)
    insert(details, (0, -0.155, gt - 0.03), (0.60, 0.035), 'chrome', 'black', yaw=math.pi, radius=0.01,
           depth=0.06)
    plate(details, plates, (0, -0.33, gt - 0.018), yaw=math.pi)
    tube(details, (0, -0.47, tail + 0.05), (0, -0.47, tail - 0.12), 0.03, 8, 'black')

    check_clearance(details)
    check_inside(details)
    realise_details(details, col)
    realise_plates(plates, col)

    return {
        'headlamps': [[s * head[0], head[1], head[2]] for s in (1, -1)],
        'taillamps': [[s * rear[0], rear[1], rear[2]] for s in (1, -1)],
        'reverse': [[s * rear[0], 0.11, rear[2]] for s in (1, -1)],
    }


main()
