# What he wears on his head: a worn cream bucket hat sitting low and tipped
# back a little, gold aviator glasses with dark lenses, and short dark hair
# showing under the hat at the sides and the back. All in the rig's space,
# bound rigidly to the head bone (the hair follows the skin's weights).
#
#   Blender -b stage-shoes.blend -P scripts/character/head.py -- stage-head.blend
import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

out = sys.argv[sys.argv.index('--') + 1]
rig = bpy.data.objects['Gonzo.rig']
body = bpy.data.objects['Gonzo']
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()
BODY_BVH = BVHTree.FromObject(body, dg)
rnd = random.Random(7)


def material(name, colour, rough=0.8, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = colour
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = colour
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
    return m


HAT = material('Hat canvas', (0.80, 0.76, 0.66, 1), 0.9)
GOLD = material('Glasses gold', (0.83, 0.66, 0.36, 1), 0.28, 1.0)
LENS = material('Glasses lens', (0.03, 0.045, 0.04, 1), 0.04)
HAIR = material('Hair', (0.05, 0.04, 0.035, 1), 0.7)


def new_object(name, bm, mats, colour, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth
    obj.color = colour
    obj.parent = rig
    return obj


def bind_rigid(obj, bone_name):
    g = obj.vertex_groups.new(name=bone_name)
    g.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    obj.modifiers.new('Armature', 'ARMATURE').object = rig


def sweep(bm, points, radius, closed=False, segments=8):
    """A round tube along a polyline."""
    n = len(points)
    rings = []
    prev_side = None
    for i, p in enumerate(points):
        a = points[(i - 1) % n] if (closed or i > 0) else p
        b = points[(i + 1) % n] if (closed or i < n - 1) else p
        t = (b - a).normalized()
        side = t.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = t.cross(Vector((0, 1, 0)))
        side.normalize()
        if prev_side is not None and side.dot(prev_side) < 0:
            side = -side
        prev_side = side
        up = side.cross(t).normalized()
        ring = []
        for k in range(segments):
            a_ = 2 * math.pi * k / segments
            ring.append(bm.verts.new(p + (side * math.cos(a_) + up * math.sin(a_)) * radius))
        rings.append(ring)
    count = n if closed else n - 1
    for i in range(count):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for k in range(segments):
            bm.faces.new((r0[k], r0[(k + 1) % segments], r1[(k + 1) % segments], r1[k]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def catmull_closed(pts, per=6):
    res = []
    n = len(pts)
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        for k in range(per):
            t = k / per
            res.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return res


def catmull_open(pts, per=6):
    res = []
    n = len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        for k in range(per):
            t = k / per
            res.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    res.append(pts[-1])
    return res


# ---------- the head's frame ----------
hb = rig.data.bones['head']
U = (hb.tail_local - hb.head_local).normalized()        # up the head
eyes = []
for name in ('Eye.L', 'Eye.R'):
    o = bpy.data.objects[name]
    vs = [v.co for v in o.data.vertices]
    eyes.append(sum(vs, Vector()) / len(vs))
X = eyes[0] - eyes[1]                                     # his left (the head may be turned a little)
X = (X - U * X.dot(U)).normalized()
F = X.cross(U).normalized()                               # forward (out of the face)
EYE_MID = (eyes[0] + eyes[1]) / 2
EYE_R = max((v.co - eyes[0]).length for v in bpy.data.objects['Eye.L'].data.vertices)
ear_pts = [v.co for v in body.data.vertices
           if any(body.vertex_groups[g.group].name == 'ears' and g.weight > 0.5 for g in v.groups)]
# Each ear on its own: the head may be turned or off the middle line.
EAR = {}
for _s in (1, -1):
    _pts = [p for p in ear_pts if (p - EYE_MID).dot(X) * _s > 0]
    EAR[_s] = sum(_pts, Vector()) / max(1, len(_pts))
EAR_L = EAR[1]
head_pts = [v.co.copy() for v in body.data.vertices
            if any(body.vertex_groups[g.group].name == 'head' and g.weight > 0.6 for g in v.groups)]
SKULL_TOP = max(head_pts, key=lambda p: p.dot(U))

# ---------- the hat ----------
TILT = math.radians(9)          # tipped back: the front of the band higher
N = (U @ Matrix.Rotation(-TILT, 3, X).transposed()).normalized() if False else (Matrix.Rotation(-TILT, 3, X) @ U).normalized()
if N.dot(Vector((0, 1, 0))) < U.dot(Vector((0, 1, 0))):
    N = (Matrix.Rotation(TILT, 3, X) @ U).normalized()
FN = X.cross(N).normalized()    # forward in the band's plane
band_c = EYE_MID + U * 0.036 + (-F) * 0.075
# The band's oval: the head's own section there, with room to spare.
sect = [p for p in head_pts if abs((p - band_c).dot(N)) < 0.01]
if sect:
    ax = max(abs((p - band_c).dot(X)) for p in sect)
    fwd = max((p - band_c).dot(FN) for p in sect)
    bwd = max(-(p - band_c).dot(FN) for p in sect)
else:
    ax, fwd, bwd = 0.075, 0.1, 0.1
band_c += FN * (fwd - bwd) / 2
RX, RY = ax + 0.010, (fwd + bwd) / 2 + 0.010
H_CROWN = max(0.095, (SKULL_TOP - band_c).dot(N) + 0.030)
print('HAT band', [round(c, 3) for c in band_c], 'radii', round(RX, 3), round(RY, 3), 'crown', round(H_CROWN, 3))

M = 56
bm = bmesh.new()
rings = []


def ring_at(scale_x, scale_y, h, out=0.0, drop=0.0, wobble=0.0):
    ring = []
    for k in range(M):
        a = 2 * math.pi * k / M
        radial = X * math.cos(a) * scale_x + FN * math.sin(a) * scale_y
        d = radial.normalized() if radial.length > 1e-9 else radial
        w = wobble * (math.sin(3 * a + 0.7) * 0.6 + math.sin(5 * a + 2.1) * 0.4)
        # The brim droops more at the back and sides than over the eyes.
        back = 0.5 - 0.5 * math.sin(a)          # 0 at the front, 1 at the back
        p = band_c + radial + N * h + d * out * (1 - 0.12 * back) - N * (drop * (0.85 + 0.35 * back) + w)
        ring.append(bm.verts.new(p))
    return ring


def taper(h):
    return 1 - 0.27 * (max(h, 0) / H_CROWN) ** 1.3


# Brim (outer edge first, with a rolled lip), band, crown, top.
BRIM = 0.065
ang = math.radians(43)
for f, extra in ((1.0, 0.0015), (0.97, 0.0), (0.66, 0.0), (0.33, 0.0)):
    rings.append(ring_at(RX, RY, 0, out=BRIM * f * math.cos(ang), drop=BRIM * f * math.sin(ang) - extra,
                         wobble=0.006 * f))
rings.append(ring_at(RX, RY, 0))
# The stitched band: a little ridge round the bottom of the crown.
for h, bump in ((0.012, 0.0), (0.020, 0.0018), (0.026, 0.0)):
    t = taper(h)
    rings.append(ring_at(RX * t + bump, RY * t + bump, h))
for h in (0.045, H_CROWN - 0.016):
    t = taper(h)
    rings.append(ring_at(RX * t, RY * t, h))
t = taper(H_CROWN)
for f, dh in ((0.97, -0.006), (0.86, -0.001), (0.62, 0.002), (0.3, 0.003)):
    rings.append(ring_at(RX * t * f, RY * t * f, H_CROWN + dh))
for r0, r1 in zip(rings, rings[1:]):
    for k in range(M):
        bm.faces.new((r0[k], r0[(k + 1) % M], r1[(k + 1) % M], r1[k]))
top = bm.verts.new(band_c + N * (H_CROWN + 0.0035))
for k in range(M):
    bm.faces.new((rings[-1][k], rings[-1][(k + 1) % M], top))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
if max(bm.faces, key=lambda f: f.calc_center_median().dot(N)).normal.dot(N) < 0:
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
# Worn: a few soft dents in the crown.
for v in bm.verts:
    h = (v.co - band_c).dot(N)
    if h > 0.01:
        a = math.atan2((v.co - band_c).dot(FN), (v.co - band_c).dot(X))
        dent = 0.003 * math.sin(2 * a + 1.3) * math.sin(h * 50) + 0.0015 * math.sin(5 * a + 0.4) * (h / H_CROWN)
        radial = (v.co - band_c) - N * h
        if radial.length > 1e-6:
            v.co += radial.normalized() * dent
# Clear of the head.
for v in bm.verts:
    hit, normal, _, d = BODY_BVH.find_nearest(v.co)
    if hit is not None and d < 0.05 and (v.co - hit).dot(normal) < 0.004:
        v.co = hit + normal * 0.004
hat = new_object('Hat', bm, [HAT], (0.8, 0.76, 0.66, 1))
hat['band_centre'] = list(band_c)          # for later stages: where the hat sits
hat['band_normal'] = list(N)
sol = hat.modifiers.new('Thickness', 'SOLIDIFY')
sol.thickness = 0.003
sol.offset = 1.0
bind_rigid(hat, 'head')

# ---------- the glasses ----------
LENS_2D = [(-0.026, 0.014), (-0.017, 0.019), (0.0, 0.020), (0.018, 0.019), (0.027, 0.015), (0.030, 0.003),
           (0.028, -0.013), (0.020, -0.024), (0.006, -0.029), (-0.008, -0.028), (-0.019, -0.020), (-0.025, -0.006)]
LENS_GAP = 0.021                # the eye's middle to the lens's middle, forward
gm = bmesh.new()
lensm = bmesh.new()
frames = {}
for side, eye in (('l', eyes[0]), ('r', eyes[1])):
    s = 1 if side == 'l' else -1
    rel = eye - EYE_MID
    centre = EYE_MID + X * (s * 0.035) + U * rel.dot(U) + F * rel.dot(F) + F * (LENS_GAP + EYE_R) + U * 0.001
    # Each lens turns a little round the head (wrap) and tips in at the bottom.
    wrap = Matrix.Rotation(s * math.radians(-7), 3, U)
    tilt = Matrix.Rotation(math.radians(8), 3, X)
    ax_a = (wrap @ (X * s)).normalized()                # towards the temple
    ax_b = (tilt @ U).normalized()
    ax_n = ax_a.cross(ax_b).normalized() * s            # out of the lens
    if ax_n.dot(F) < 0:
        ax_n = -ax_n
    def lens_pt(a, b, bulge=0.0):
        return centre + ax_a * a + ax_b * b + ax_n * bulge
    outline = catmull_closed([lens_pt(a, b) for a, b in LENS_2D], per=5)
    frames[side] = (centre, ax_a, ax_b, ax_n, lens_pt)
    sweep(gm, outline, 0.0011, closed=True, segments=6)
    # The lens: a slightly bulging disc inside the rim.
    mid = lensm.verts.new(lens_pt(0.002, -0.004, 0.002))
    ring = [lensm.verts.new(p + ax_n * 0.0003 - (p - centre) * 0.02) for p in outline]
    for k in range(len(ring)):
        lensm.faces.new((mid, ring[k], ring[(k + 1) % len(ring)]))
    # A nose pad on a little arm.
    pad = lens_pt(-0.021, -0.008) - ax_n * 0.009 + ax_a * 0.002
    sweep(gm, [lens_pt(-0.024, -0.002), lens_pt(-0.022, -0.006) - ax_n * 0.005, pad], 0.0006, segments=5)
    res = bmesh.ops.create_uvsphere(gm, u_segments=8, v_segments=6, radius=0.004)
    for v in res['verts']:
        c = v.co.copy()
        v.co = pad + ax_a * c.x * 0.6 + ax_b * c.y * 1.0 + ax_n * c.z * 0.35
    # The temple: from the rim's outer top corner back over the ear, then down behind it.
    ear = EAR[s] + X * (s * 0.004)
    start = lens_pt(0.030, 0.010)
    hinge = start - ax_n * 0.006 + ax_a * 0.004
    over = ear - F * 0.006 + U * 0.020
    behind = over - F * 0.022 - U * 0.026
    temple = catmull_open([start, hinge, hinge.lerp(over, 0.5) + X * s * 0.004, over, behind], per=6)
    sweep(gm, temple, 0.0012, segments=6)
# The double bridge: a top bar across both lenses, and the arch over the nose.
lf, rf = frames['l'][4], frames['r'][4]
bar = catmull_open([rf(-0.016, 0.019), rf(-0.030, 0.022) + F * 0.001, (lf(-0.030, 0.022) + rf(-0.030, 0.022)) / 2 + U * 0.002,
                    lf(-0.030, 0.022) + F * 0.001, lf(-0.016, 0.019)], per=5)
sweep(gm, bar, 0.0011, segments=6)
arch = catmull_open([rf(-0.026, 0.006), (rf(-0.026, 0.006) + lf(-0.026, 0.006)) / 2 + U * 0.004 + F * 0.002, lf(-0.026, 0.006)], per=6)
sweep(gm, arch, 0.0012, segments=6)
frame_obj = new_object('Glasses', gm, [GOLD], (0.83, 0.66, 0.36, 1))
lens_obj = new_object('Glasses.lenses', lensm, [LENS], (0.03, 0.04, 0.04, 1))
bind_rigid(frame_obj, 'head')
bind_rigid(lens_obj, 'head')

# ---------- the hair ----------
# The skin of the back and sides of his head, from the nape up, behind the
# front of the ears (and short sideburns), lifted off the skin; the lower
# edge ragged.
left_ear = [p for p in ear_pts if (p - EYE_MID).dot(X) > 0]
ear_front = max((p - EYE_MID).dot(F) for p in left_ear)
ear_low = min((p - EYE_MID).dot(U) for p in left_ear)
ear_top = max((p - EYE_MID).dot(U) for p in left_ear)
ears_idx = body.vertex_groups['ears'].index
head_idx = body.vertex_groups['head'].index
neck_idx = body.vertex_groups['neck_01'].index


def hairy(v):
    w_head = sum(g.weight for g in v.groups if g.group == head_idx)
    w_neck = sum(g.weight for g in v.groups if g.group == neck_idx)
    if any(g.group == ears_idx and g.weight > 0.3 for g in v.groups):
        return False
    if w_head + w_neck < 0.5:
        return False
    rel = v.co - EYE_MID
    f, u = rel.dot(F), rel.dot(U)
    if f > ear_front + 0.006:                                   # the face
        side_burn = f < ear_front + 0.018 and ear_low + 0.012 < u < ear_top + 0.01 and abs(rel.dot(X)) > 0.055
        return side_burn or u > 0.075
    # The nape: down to below the ears at the back.
    back = max(0.0, min(1.0, (-(f - ear_front) - 0.03) / 0.06))
    return u > ear_low - 0.004 - 0.028 * back


hm = bmesh.new()
hm.from_mesh(body.data)
hm.verts.ensure_lookup_table()
keep = {v.index for v in body.data.vertices if hairy(v)}
bmesh.ops.delete(hm, geom=[f for f in hm.faces if not all(v.index in keep for v in f.verts)], context='FACES')
bmesh.ops.delete(hm, geom=[v for v in hm.verts if not v.link_faces], context='VERTS')
hm.normal_update()
for _ in range(3):
    edge = [v for v in hm.verts if v.is_boundary]
    for v in edge:
        nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
        if len(nb) == 2:
            v.co = v.co.lerp((nb[0].co + nb[1].co) / 2, 0.5)
for v in hm.verts:
    v.co += v.normal * (0.0035 + (0.0 if v.is_boundary else 0.0015))
for v in hm.verts:
    if v.is_boundary:
        rel = v.co - EYE_MID
        if rel.dot(F) < ear_front - 0.04:                     # the nape
            a = math.atan2((v.co - EYE_MID).dot(X), (v.co - EYE_MID).dot(-F))
            v.co -= U * 0.006 * abs(math.sin(a * 9))
hair = new_object('Hair', hm, [HAIR], (0.06, 0.05, 0.045, 1))
# Keep the skin's weights (the copy has them), and bind.
hair.modifiers.new('Armature', 'ARMATURE').object = rig

bpy.ops.wm.save_as_mainfile(filepath=out)
print('HEAD DONE', len(hat.data.vertices), len(frame_obj.data.vertices), len(hair.data.vertices))
