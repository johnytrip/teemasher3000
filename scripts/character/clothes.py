# The clothes cut from MakeHuman's body-hugging suit (the "Tights" helper),
# round the body as he stands (rest.py made the idle the rest pose), so each
# piece already has the body's skin weights:
#   Tee     loose and boxy, short wide sleeves, crew neck; front and back
#           smooth (no folds), so a print sits on them cleanly
#   Shorts  baggy denim, cut a little above the knee, two rips over the knees
#   Socks   white crew socks to mid-calf
#
#   Blender -b stage-rest.blend -P scripts/character/clothes.py -- stage-clothes.blend
import math
import os
import sys

import random

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

out = sys.argv[sys.argv.index('--') + 1]
rig = bpy.data.objects['Gonzo.rig']
body = bpy.data.objects['Gonzo']
tights = bpy.data.objects['Tights']
scene = bpy.context.scene
_dg = bpy.context.evaluated_depsgraph_get()
BODY_BVH = BVHTree.FromObject(body, _dg)

# Heights in body space (the shoes lift him later): from the sketch, at its
# scale (1150 px = 1.80 m) with the soles 28 mm thick.
LIFT = 0.028
Z_HEM = 0.885          # the tee's hem
Z_WAIST = 1.02         # the shorts' waistband (under the tee)
Z_SHORTS = 0.585       # the shorts' hem, a little above the knee
Z_RIP = 0.64           # the rips' middle
Z_SOCK = 0.29          # the socks' tops
SLEEVE_FROM_ELBOW = 0.055


def bone(name):
    # In the rig's own space, as every mesh here (they are its children).
    b = rig.data.bones[name]
    return b.head_local.copy(), b.tail_local.copy()


def copy_of(src, name):
    obj = src.copy()
    obj.data = src.data.copy()
    obj.name = obj.data.name = name
    scene.collection.objects.link(obj)
    obj.parent = rig
    return obj


def dominant(obj, bm):
    """Each vertex's strongest bone, by name."""
    names = {g.index: g.name for g in obj.vertex_groups}
    deform = bm.verts.layers.deform.active
    bones = set(rig.data.bones.keys())
    out = {}
    for v in bm.verts:
        best, w = None, 0.0
        for gi, wt in v[deform].items():
            n = names.get(gi)
            if n in bones and wt > w:
                best, w = n, wt
        out[v] = best
    return out


def keep_faces(bm, keep):
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')


def cut(bm, faces, co, no):
    """Cut the given faces with a plane and drop what lies on the normal's side."""
    geom = list(faces) + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')


def smooth(bm, verts, iterations, factor=0.5, keep_boundary=True):
    verts = [v for v in verts if not (keep_boundary and v.is_boundary)]
    for _ in range(iterations):
        new = {}
        for v in verts:
            ns = [e.other_vert(v).co for e in v.link_edges]
            if ns:
                avg = sum(ns, Vector()) / len(ns)
                new[v] = v.co.lerp(avg, factor)
        for v, co in new.items():
            v.co = co


def inflate(bm, offset_of):
    bm.normal_update()
    moves = {v: v.normal * offset_of(v) for v in bm.verts}
    for v, d in moves.items():
        v.co += d


def clear_of_body(bm, gap):
    """Push any vertex closer to the skin than gap back out, along the skin's normal."""
    for v in bm.verts:
        hit, normal, _, dist = BODY_BVH.find_nearest(v.co)
        if hit is None:
            continue
        side = (v.co - hit).dot(normal)
        if side < gap:
            v.co = hit + normal * gap


def smooth_rims(bm, iterations, factor, select=lambda v: True, keep_z=False):
    """Even out open edges (hems): each rim vertex moves towards its two rim neighbours."""
    rims = [v for v in bm.verts if v.is_boundary and select(v)]
    for _ in range(iterations):
        new = {}
        for v in rims:
            ns = [e.other_vert(v).co for e in v.link_edges if e.is_boundary]
            if len(ns) == 2:
                co = v.co.lerp((ns[0] + ns[1]) / 2, factor)
                if keep_z:
                    co.z = v.co.z
                new[v] = co
        for v, co in new.items():
            v.co = co


def rim_fold(bm, depth, select=lambda v: True):
    """Turn open edges in by depth, so a hem or a torn edge has some thickness."""
    bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary and all(select(v) for v in e.verts)]
    if not edges:
        return
    normals = {v: v.normal.copy() for e in edges for v in e.verts}
    ret = bmesh.ops.extrude_edge_only(bm, edges=edges)
    new = {g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)}
    for nv in new:
        for e in nv.link_edges:
            ov = e.other_vert(nv)
            if ov not in new and ov in normals:
                nv.co = ov.co - normals[ov] * depth
                break
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def set_attribute(obj, name, values):
    """A number per vertex, for paint.py (hems that are not level, say)."""
    a = obj.data.attributes.get(name) or obj.data.attributes.new(name, 'FLOAT', 'POINT')
    a.data.foreach_set('value', values)


def finish(obj, bm):
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    for p in obj.data.polygons:
        p.use_smooth = True


# ---------- the tee ----------
TORSO = {'pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'neck_01', 'thigh_l', 'thigh_r'}
tee = copy_of(tights, 'Tee')
bm = bmesh.new()
bm.from_mesh(tee.data)
dom = dominant(tee, bm)
TEE_BONES = TORSO | {'upperarm_l', 'upperarm_r', 'neck_01', 'thigh_l', 'thigh_r'}
keep_faces(bm, lambda f: all(dom[v] in TEE_BONES for v in f.verts)
           and all(v.co.z > Z_HEM - 0.1 for v in f.verts))
dom = dominant(tee, bm)
body_faces = [f for f in bm.faces if not any(dom[v].startswith('upperarm') for v in f.verts)]
cut(bm, body_faces, Vector((0, 0, Z_HEM)), Vector((0, 0, -1)))
# The crew neck: everything round the neck goes now; once the shirt has its
# shape, a clean oval is laid in the plane of the neckline (tipped forward:
# lower at the front) and the gap is filled with a band of faces.
neck_base, neck_top = bone('neck_01')
neck_dir = (neck_top - neck_base).normalized()
NECK = {'drop': 0.016, 'tilt': math.radians(30), 'across': 0.082, 'depth': 0.076, 'forward': 0.012}
neck_no = Vector((0, -math.sin(NECK['tilt']), math.cos(NECK['tilt'])))
neck_x = Vector((1, 0, 0))
neck_y = neck_no.cross(neck_x).normalized()
if neck_y.y > 0:
    neck_y = -neck_y
neck_c = neck_base - Vector((0, 0, NECK['drop'])) + neck_y * NECK['forward']


def neck_local(co):
    d = co - neck_c
    return d.dot(neck_x), d.dot(neck_y), d.dot(neck_no)


def round_neck(co):
    d = co - neck_base
    radial = d - neck_dir * d.dot(neck_dir)
    return radial.length < 0.118 and neck_local(co)[2] > -0.03


bmesh.ops.delete(bm, geom=[f for f in bm.faces if round_neck(f.calc_center_median())], context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
for side in ('l', 'r'):
    dom = dominant(tee, bm)
    head, tail = bone(f'upperarm_{side}')
    axis = (tail - head).normalized()
    sleeve = [f for f in bm.faces if any(dom[v] == f'upperarm_{side}' for v in f.verts)]
    # The sleeve's end, square to the arm, a little above the elbow.
    cut(bm, sleeve, tail - axis * SLEEVE_FROM_ELBOW, axis)
dom = dominant(tee, bm)

# The torso's middle line, to measure round it.
spine = [bone(n)[0] for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03')] + [bone('neck_01')[0]]


def centre_at(z):
    pts = sorted(spine, key=lambda p: p.z)
    for a, b in zip(pts, pts[1:]):
        if a.z <= z <= b.z:
            t = (z - a.z) / max(b.z - a.z, 1e-6)
            return a.lerp(b, t)
    return pts[0] if z < pts[0].z else pts[-1]


# Loose: 2 cm off the chest, more lower down; the sleeves wide.
def tee_offset(v):
    if dom[v] and dom[v].startswith('upperarm'):
        return 0.02
    t = max(0.0, min(1.0, (1.30 - v.co.z) / (1.30 - Z_HEM)))
    # On top of the shoulders the cloth lies on the body.
    on_top = max(0.0, min(1.0, (v.normal.z - 0.45) / 0.35)) * max(0.0, min(1.0, (v.co.z - 1.30) / 0.06))
    return 0.020 + 0.024 * t - 0.013 * on_top


inflate(bm, tee_offset)

# Hang: below the chest the shirt drops straight, so at each angle round the
# body it is at least as far out as anywhere above it (down from the chest).
Z_CHEST = 1.30
torso_verts = [v for v in bm.verts if dom[v] in TORSO]
BINS = 72
reach = [0.0] * BINS
for v in sorted(torso_verts, key=lambda v: -v.co.z):
    c = centre_at(v.co.z)
    d = Vector((v.co.x - c.x, v.co.y - c.y))
    ang = math.atan2(d.y, d.x)
    k = int((ang + math.pi) / (2 * math.pi) * BINS) % BINS
    if v.co.z <= Z_CHEST:
        r = max(d.length, 0.92 * max(reach[(k - 1) % BINS], reach[(k + 1) % BINS]), reach[k])
        if r > d.length and d.length > 1e-6:
            d = d * (r / d.length)
            v.co.x, v.co.y = c.x + d.x, c.y + d.y
    if v.co.z <= Z_CHEST + 0.02:
        reach[k] = max(reach[k], d.length)

# Sleeves: a wide tube, wider towards the opening.
for side in ('l', 'r'):
    head, tail = bone(f'upperarm_{side}')
    axis = (tail - head).normalized()
    length = (tail - head).length
    for v in bm.verts:
        if dom[v] != f'upperarm_{side}':
            continue
        rel = v.co - head
        t = rel.dot(axis) / length
        radial = rel - axis * rel.dot(axis)
        want = 0.056 + 0.016 * max(0.0, min(1.0, (t - 0.2) / 0.6))
        if 1e-6 < radial.length < want:
            v.co = head + axis * rel.dot(axis) + radial * (want / radial.length)

smooth(bm, bm.verts, 12, 0.45)
smooth_rims(bm, 6, 0.5, lambda v: v.co.z < Z_HEM + 0.03, keep_z=True)
smooth_rims(bm, 4, 0.5, lambda v: v.co.z > Z_HEM + 0.1 and (v.co - neck_c).length > 0.2)
smooth(bm, [v for v in bm.verts if v.co.z < Z_HEM + 0.12], 4, 0.4)
clear_of_body(bm, 0.012)
smooth(bm, bm.verts, 3, 0.3)
clear_of_body(bm, 0.010)


def ordered_loop(edges):
    """The longest closed loop among some boundary edges, in order."""
    nbr = {}
    for e in edges:
        a, b = e.verts
        nbr.setdefault(a, []).append(b)
        nbr.setdefault(b, []).append(a)
    seen, best = set(), []
    for start in nbr:
        if start in seen:
            continue
        loop, prev, cur = [start], None, start
        seen.add(start)
        while True:
            nxt = [n for n in nbr[cur] if n is not prev and n not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
        if len(loop) > len(best):
            best = loop
    return best


def angle_of(co):
    x, y, _ = neck_local(co)
    return math.atan2(y / NECK['depth'], x / NECK['across'])


# The oval, a little off the neck, then the band between it and the shirt.
outer = ordered_loop([e for e in bm.edges if e.is_boundary
                      and all((v.co - neck_c).length < 0.22 for v in e.verts)])
N = 40
ring = []
for k in range(N):
    t = 2 * math.pi * k / N
    ring.append(bm.verts.new(neck_c + neck_x * NECK['across'] * math.cos(t) + neck_y * NECK['depth'] * math.sin(t)))
TAU = 2 * math.pi
ang_o = [angle_of(v.co) for v in outer]
# Walk the outer loop the same way round as the oval (increasing angle).
steps = sum(((ang_o[(i + 1) % len(outer)] - ang_o[i] + math.pi) % TAU) - math.pi for i in range(len(outer)))
if steps < 0:
    outer.reverse()
    ang_o.reverse()
i0 = min(range(len(outer)), key=lambda i: abs(((ang_o[i] + math.pi) % TAU) - math.pi))
outer = outer[i0:] + outer[:i0]
ang_o = ang_o[i0:] + ang_o[:i0]
base = ang_o[0]
ua = [((a - base) % TAU) for a in ang_o] + [TAU]
ub = [((TAU * k / N - base) % TAU) for k in range(N)]
j0 = min(range(N), key=lambda k: min(ub[k], TAU - ub[k]))
ring_o = ring[j0:] + ring[:j0]
ub = ub[j0:] + ub[:j0]
ub = [0.0 if (k == 0 and u > math.pi) else u for k, u in enumerate(ub)] + [TAU]
i = j = 0
no, nr = len(outer), N
while i < no or j < nr:
    a0, a1 = outer[i % no], outer[(i + 1) % no]
    b0, b1 = ring_o[j % nr], ring_o[(j + 1) % nr]
    if j >= nr or (i < no and ua[i + 1] <= ub[j + 1]):
        bm.faces.new((a0, a1, b0))
        i += 1
    else:
        bm.faces.new((a0, b1, b0))
        j += 1
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
band = {v for f in bm.faces for v in f.verts if any(r in f.verts for r in ring)} - set(ring)
smooth(bm, list(band), 6, 0.35, keep_boundary=False)
clear_of_body(bm, 0.009)

# The collar's rib: a band up from the oval, hugging the neck a little.
rim = [e for e in bm.edges if e.is_boundary and all(v in ring for v in e.verts)]
ext = bmesh.ops.extrude_edge_only(bm, edges=rim)
for v in [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]:
    inward = neck_c - v.co
    inward -= neck_no * inward.dot(neck_no)
    v.co += neck_no * 0.014 + inward.normalized() * 0.004
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
rim_fold(bm, 0.003, lambda v: v.co.z < 1.35)
finish(tee, bm)

# ---------- the shorts ----------
LEGS = {'pelvis', 'thigh_l', 'thigh_r'}
shorts = copy_of(tights, 'Shorts')
bm = bmesh.new()
bm.from_mesh(shorts.data)
dom = dominant(shorts, bm)
keep_faces(bm, lambda f: all(dom[v] in LEGS | {'spine_01'} for v in f.verts))
dom = dominant(shorts, bm)
cut(bm, list(bm.faces), Vector((0, 0, Z_WAIST)), Vector((0, 0, 1)))
HEMS = {}
for side in ('l', 'r'):
    dom = dominant(shorts, bm)
    head, tail = bone(f'thigh_{side}')
    axis = (tail - head).normalized()
    leg = [f for f in bm.faces if all(dom[v] == f'thigh_{side}' for v in f.verts)]
    # Square to the thigh, at the hem's height.
    t = (Z_SHORTS - head.z) / (tail.z - head.z)
    HEMS[side] = (head.lerp(tail, t), axis)
    cut(bm, leg, head.lerp(tail, t), axis)
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
dom = dominant(shorts, bm)


def shorts_offset(v):
    t = max(0.0, min(1.0, (Z_WAIST - v.co.z) / (Z_WAIST - Z_SHORTS)))
    return 0.010 + 0.022 * t


inflate(bm, shorts_offset)
# Baggy legs: straight and wide, a round opening, not the thigh's shape.
for side in ('l', 'r'):
    head, tail = bone(f'thigh_{side}')
    axis = (tail - head).normalized()
    length = (tail - head).length
    for v in bm.verts:
        if dom[v] != f'thigh_{side}':
            continue
        rel = v.co - head
        t = rel.dot(axis) / length
        radial = rel - axis * rel.dot(axis)
        want = 0.078 + 0.012 * max(0.0, min(1.0, (t - 0.3) / 0.45))
        if 1e-6 < radial.length < want:
            v.co = head + axis * rel.dot(axis) + radial * (want / radial.length)
smooth(bm, bm.verts, 6, 0.4)
smooth_rims(bm, 4, 0.5)
clear_of_body(bm, 0.008)
rnd = random.Random(11)
threads = []          # (points, radius) for the loose threads


def leg_frame(side, z):
    head, tail = bone(f'thigh_{side}')
    axis = (tail - head).normalized()
    t = (z - head.z) / (tail.z - head.z)
    c = head.lerp(tail, t)
    front = Vector((0, -1, 0))
    front = (front - axis * front.dot(axis)).normalized()
    outer = axis.cross(front).normalized()
    if outer.x * (1 if side == 'l' else -1) < 0:
        outer = -outer
    return c, axis, front, outer


# The rips: a torn slit over each knee, a little to the outside, with the
# white cross threads of the denim left hanging across it.
RIP_W, RIP_H = 0.040, 0.016          # half width (round the leg), half height
for side in ('l', 'r'):
    c, axis, front, outer = leg_frame(side, Z_RIP)
    centre_ang = math.radians(12)
    towards = front * math.cos(centre_ang) + outer * math.sin(centre_ang)
    wobble = [rnd.uniform(-0.2, 0.2) for _ in range(6)]

    def rip_coords(co):
        rel = co - c
        h = rel.dot(axis)
        radial = rel - axis * h
        ang = math.atan2(radial.dot(outer), radial.dot(front)) - centre_ang
        return ang * radial.length, h, ang

    # Finer faces round the rip, so its edge can be ragged.
    for _ in range(2):
        near = [e for e in bm.edges if all(abs((v.co - c).dot(axis)) < 0.035
                                           and (v.co - c - axis * (v.co - c).dot(axis)).normalized().dot(towards) > 0.55
                                           for v in e.verts)]
        bmesh.ops.subdivide_edges(bm, edges=near, cuts=1, use_grid_fill=True)
    tree = BVHTree.FromBMesh(bm)

    def inside(co):
        arc, h, ang = rip_coords(co)
        if abs(ang) > 1.2:
            return False
        x = arc / RIP_W
        if abs(x) >= 1:
            return False
        ragged = 1 + sum(w * math.sin((k + 3) * x * 3.1 + k * 1.7) for k, w in enumerate(wobble))
        return abs(h) < RIP_H * (1 - x ** 4) * ragged
    hole = [f for f in bm.faces if inside(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=hole, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # The cross threads: across the slit, in the cloth's own surface, sagging a little.
    rows = 5
    for k in range(rows):
        hk = RIP_H * 0.85 * (-1 + 2 * k / (rows - 1)) + rnd.uniform(-0.0015, 0.0015)
        span = RIP_W * max(0.0, 1 - abs(hk) / RIP_H) ** 0.25 * 1.04
        pts = []
        for j in range(9):
            f = j / 8
            ang = centre_ang + (-span + 2 * span * f) / 0.09
            d = front * math.cos(ang) + outer * math.sin(ang)
            sag = 0.003 * math.sin(math.pi * f) * rnd.uniform(0.5, 1.5)
            origin = c + axis * (hk - sag) + d * 0.3
            hit, normal, _, _ = tree.ray_cast(origin, -d, 0.4)
            if hit is None:
                continue
            pts.append(hit - d * 0.0012 * math.sin(math.pi * f))
        if len(pts) > 2:
            threads.append((pts, 0.0008))
smooth_rims(bm, 1, 0.3, lambda v: abs(v.co.z - Z_RIP) < 0.03)
# The frayed hem: short threads hanging all round each leg's opening.
bm.normal_update()
hem = [v for v in bm.verts if v.is_boundary and v.co.z < Z_SHORTS + 0.03]
for v in hem:
    if rnd.random() < 0.55:
        continue
    _, axis, _, _ = leg_frame('l' if v.co.x > 0 else 'r', v.co.z)
    down = -axis
    outward = v.normal
    length = rnd.uniform(0.004, 0.014)
    a = v.co + down * 0.001
    b = a + down * length * 0.5 + outward * rnd.uniform(-0.001, 0.002) + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.0015
    c2 = b + down * length * 0.5 + outward * rnd.uniform(-0.001, 0.003)
    threads.append(([a, b, c2], 0.0006))
# Under the tee: wherever the tee hangs over the shorts, the shorts stay
# inside it, so they never show through.
tee_tree = BVHTree.FromPolygons([v.co for v in tee.data.vertices], [p.vertices[:] for p in tee.data.polygons])
moved = []
for v in bm.verts:
    if v.co.z < Z_HEM + 0.003:
        continue
    hit, normal, _, dist = tee_tree.find_nearest(v.co)
    if hit is None or dist > 0.1:
        continue
    if (v.co - hit).dot(normal) > -0.007:
        v.co = hit - normal * 0.007
        moved.append(v)
smooth(bm, moved, 2, 0.3)
print('SHORTS PULLED IN', len(moved))
rim_fold(bm, 0.003, lambda v: v.co.z < Z_WAIST - 0.05)
finish(shorts, bm)


def above_hem(co):
    """How far up the thigh from the shorts' hem (each leg's own)."""
    side = 'l' if co.x > (HEMS['l'][0].x + HEMS['r'][0].x) / 2 else 'r'
    p, axis = HEMS[side]
    return (p - co).dot(axis)


set_attribute(shorts, 'hem', [above_hem(v.co) for v in shorts.data.vertices])


def tube(bm, pts, radius, sides=4):
    rings = []
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        t = (b - a).normalized()
        side = t.cross(Vector((0, 0, 1)))
        if side.length < 1e-3:
            side = t.cross(Vector((1, 0, 0)))
        side.normalize()
        up = side.cross(t).normalized()
        rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / sides) + up * math.sin(2 * math.pi * k / sides)) * radius)
                      for k in range(sides)])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


tb = bmesh.new()
for pts, radius in threads:
    tube(tb, pts, radius)
me = bpy.data.meshes.new('Shorts.threads')
tb.to_mesh(me)
tb.free()
shorts_threads = bpy.data.objects.new('Shorts.threads', me)
scene.collection.objects.link(shorts_threads)
shorts_threads.parent = rig


def bind_like(obj, source):
    """Each vertex takes the weights of the nearest vertex of source."""
    kd = KDTree(len(source.data.vertices))
    for v in source.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    names = {g.index: g.name for g in source.vertex_groups}
    groups = {}
    for v in obj.data.vertices:
        _, i, _ = kd.find(v.co)
        for g in source.data.vertices[i].groups:
            n = names[g.group]
            if n not in groups:
                groups[n] = obj.vertex_groups.new(name=n)
            groups[n].add([v.index], g.weight, 'REPLACE')
    obj.modifiers.new('Armature', 'ARMATURE').object = rig


bind_like(shorts_threads, shorts)
shorts_threads.color = (0.86, 0.85, 0.8, 1)

# ---------- the socks ----------
socks = copy_of(tights, 'Socks')
bm = bmesh.new()
bm.from_mesh(socks.data)
dom = dominant(socks, bm)
FEET = {'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'}
keep_faces(bm, lambda f: all(dom[v] in FEET for v in f.verts))
TOPS = {}
for side in ('l', 'r'):
    head, tail = bone(f'calf_{side}')
    axis = (tail - head).normalized()
    t = (Z_SOCK - head.z) / (tail.z - head.z)
    TOPS[side] = (head.lerp(tail, t), axis)
    dom = dominant(socks, bm)
    leg = [f for f in bm.faces if all((dom[v] or '').endswith('_' + side) for v in f.verts)]
    cut(bm, leg, head.lerp(tail, t), -axis)
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
dom = dominant(socks, bm)


def below_top(co):
    """How far down the shin from the sock's top."""
    side = 'l' if co.x > (TOPS['l'][0].x + TOPS['r'][0].x) / 2 else 'r'
    p, axis = TOPS[side]
    return (co - p).dot(axis)


def sock_offset(v):
    d = below_top(v.co)
    band = 0.004 * max(0.0, min(1.0, (0.04 - d) / 0.04))          # the ribbed top, thicker
    # Slouch: two soft rolls of sock above the ankle, uneven round the leg.
    a = math.atan2(v.co.y, v.co.x)
    rolls = sum(0.0026 * math.exp(-((d - dr) / 0.009) ** 2) * (0.6 + 0.4 * math.sin(3 * a + k))
                for k, dr in enumerate((0.11, 0.155)))
    return 0.003 + band + rolls


inflate(bm, sock_offset)
smooth(bm, bm.verts, 2, 0.3)
clear_of_body(bm, 0.0035)
finish(socks, bm)
set_attribute(socks, 'top', [max(0.0, below_top(v.co)) for v in socks.data.vertices])

for o, colour in ((tee, (0.18, 0.18, 0.19, 1)), (shorts, (0.33, 0.42, 0.55, 1)),
                  (socks, (0.88, 0.86, 0.8, 1)), (body, (0.72, 0.5, 0.38, 1))):
    o.color = colour

print('TEE', len(tee.data.polygons), 'SHORTS', len(shorts.data.polygons), 'SOCKS', len(socks.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=out)
