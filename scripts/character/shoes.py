# The shoes: black canvas low-top skate shoes with a white vulcanized sole,
# a white side stripe (our own wave), cream laces and a padded collar,
# built round each foot as he stands.
#
#   Blender -b stage-clothes.blend -P scripts/character/shoes.py -- stage-shoes.blend
import math
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

out = sys.argv[sys.argv.index('--') + 1]
rig = bpy.data.objects['Gonzo.rig']
body = bpy.data.objects['Gonzo']
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()
BODY_BVH = BVHTree.FromObject(body, dg)   # in the body's own space (the rig's)
SOCK_BVH = BVHTree.FromObject(bpy.data.objects['Socks'], dg) if 'Socks' in bpy.data.objects else None
UPPERS = {}

LIFT = 0.030          # sole height under the foot
SOLE_TOP = -0.008     # where the canvas meets the rubber (below the foot's sole)
UPPER_GAP = 0.009     # canvas and padding round the foot
# Everything here is in the rig's space, where the soles of his feet are at FLOOR.
_foot = [v.co.z for v in body.data.vertices if v.co.z < 0.05]
FLOOR = min(_foot)
SOLE_TOP_Z = FLOOR + SOLE_TOP
BOTTOM_Z = FLOOR - LIFT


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


CANVAS = material('Shoe canvas', (0.025, 0.025, 0.028, 1), 0.85)
RUBBER = material('Shoe rubber', (0.82, 0.79, 0.72, 1), 0.7)
STRIPE = material('Shoe stripe', (0.86, 0.84, 0.78, 1), 0.6)
LACE = material('Shoe lace', (0.84, 0.81, 0.73, 1), 0.9)


def names(obj):
    return {g.index: g.name for g in obj.vertex_groups}


def dominant_bone(obj, v, gnames):
    best, w = None, 0.0
    for g in v.groups:
        n = gnames.get(g.group)
        if n in rig.data.bones and g.weight > w:
            best, w = n, g.weight
    return best


def smooth(bm, verts, iterations, factor):
    verts = [v for v in verts if not v.is_boundary]
    for _ in range(iterations):
        new = {}
        for v in verts:
            ns = [e.other_vert(v).co for e in v.link_edges]
            if ns:
                new[v] = v.co.lerp(sum(ns, Vector()) / len(ns), factor)
        for v, co in new.items():
            v.co = co


def push_out(bm, gap):
    for tree in (BODY_BVH, SOCK_BVH):
        if tree is None:
            continue
        for v in bm.verts:
            hit, normal, _, d = tree.find_nearest(v.co)
            if hit is not None and d < 0.05 and (v.co - hit).dot(normal) < gap:
                v.co = hit + normal * gap


def new_object(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def bind(obj, side):
    """Rigid on the foot; the toe part on the ball bone."""
    obj.parent = rig
    foot = obj.vertex_groups.new(name=f'foot_{side}')
    ball = obj.vertex_groups.new(name=f'ball_{side}')
    y_ball = rig.data.bones[f'ball_{side}'].head_local.y
    for v in obj.data.vertices:
        t = max(0.0, min(1.0, (y_ball + 0.015 - v.co.y) / 0.03))
        if t < 1:
            foot.add([v.index], 1 - t, 'REPLACE')
        if t > 0:
            ball.add([v.index], t, 'REPLACE')
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig


def stripe_path(y_heel, y_toe, z_top):
    """Our side stripe in side view (y, z, width): low along the heel, then a
    wave up to the laces. y_heel > y_toe (the heel is at +y)."""
    L = y_heel - y_toe
    pts = [
        (0.03, 0.016, 0.013), (0.14, 0.017, 0.014), (0.26, 0.022, 0.014),
        (0.36, 0.031, 0.013), (0.44, 0.042, 0.011), (0.51, 0.051, 0.009),
        (0.56, 0.055, 0.007), (0.60, 0.054, 0.005),
    ]
    # (fraction from the heel, height, width)
    out = []
    for f, z, w in pts:
        out.append((y_heel - f * L, SOLE_TOP_Z + min(z + 0.014, z_top - SOLE_TOP_Z - 0.006), w))
    return out


def catmull(points, per=6):
    res = []
    n = len(points)
    for i in range(n - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, n - 1)]
        for k in range(per):
            t = k / per
            res.append(tuple(
                0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                       + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in range(len(p1))))
    res.append(points[-1])
    return res


# The shoe's last: half-width and height (above the rubber's top) along its
# length, heel (0) to toe (1). A low-top skate shoe: a vertical heel, a
# collar below the ankle bones, a tall padded tongue, a low round toe box.
HALF_WIDTH = [(0.0, 0.0), (0.015, 0.019), (0.04, 0.029), (0.09, 0.035), (0.2, 0.037), (0.33, 0.039),
              (0.47, 0.044), (0.6, 0.05), (0.7, 0.053), (0.8, 0.052), (0.88, 0.047), (0.94, 0.038),
              (0.975, 0.026), (0.993, 0.013), (1.0, 0.0)]
HEIGHT = [(0.0, 0.088), (0.08, 0.088), (0.2, 0.09), (0.3, 0.099), (0.38, 0.109), (0.46, 0.104),
          (0.56, 0.09), (0.66, 0.076), (0.76, 0.064), (0.86, 0.053), (0.94, 0.041), (0.98, 0.03), (1.0, 0.022)]
SECTION = 3.3          # superellipse exponent: a boxy toe, flat on top


def profile(table, u):
    for (u0, v0), (u1, v1) in zip(table, table[1:]):
        if u0 <= u <= u1:
            t = (u - u0) / max(u1 - u0, 1e-9)
            t = t * t * (3 - 2 * t)
            return v0 + (v1 - v0) * t
    return table[-1][1]


def make_shoe(side):
    s = 1 if side == 'l' else -1
    gn = names(body)
    feet = {f'foot_{side}', f'ball_{side}'}
    pts = [v.co.copy() for v in body.data.vertices if dominant_bone(body, v, gn) in feet]
    low = [p for p in pts if p.z < FLOOR + 0.03]
    heel = max(low, key=lambda p: p.y)
    toe = min(low, key=lambda p: p.y)
    ankle = rig.data.bones[f'foot_{side}'].head_local.copy()
    tip = rig.data.bones[f'ball_{side}'].tail_local.copy()
    fwd = Vector((tip.x - ankle.x, tip.y - ankle.y, 0)).normalized()
    lat = Vector((-fwd.y, fwd.x, 0))
    if lat.x * s < 0:
        lat = -lat
    origin = Vector((heel.x, heel.y, 0)) + fwd * (-(heel - Vector((heel.x, heel.y, 0))).dot(fwd)) * 0
    # Along the foot from just behind the heel to beyond the toes.
    s_heel = (heel - ankle).dot(fwd) - 0.008
    s_toe = (toe - ankle).dot(fwd) + 0.016
    L = s_toe - s_heel
    base = Vector((ankle.x, ankle.y, 0)) + fwd * s_heel
    # The ball's width sets the shoe's width.
    ball_s = (rig.data.bones[f'ball_{side}'].head_local - ankle).dot(fwd)
    band = [p for p in pts if abs((p - ankle).dot(fwd) - ball_s) < 0.01 and p.z < FLOOR + 0.04]
    ts = [(p - base).dot(lat) for p in band]
    t_mid = (min(ts) + max(ts)) / 2 if ts else 0.0
    width_scale = ((max(ts) - min(ts)) / 2 + 0.009) / 0.052 if ts else 1.0
    centre = base + lat * t_mid

    def world(u, t, h):
        return Vector((centre.x, centre.y, 0)) + fwd * (u * L) + lat * t + Vector((0, 0, SOLE_TOP_Z + h))

    # The collar: behind the tongue the top is cut along a line that dips
    # below the ankle bones and rises to the heel.
    s_split = 0.40
    geom = lambda fs: list(fs) + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts})
    local_s = lambda co: (co - centre).dot(fwd) / L
    h_split, h_heel = 0.070, 0.086
    p0 = world(s_split, 0, h_split)
    p1 = world(0.0, 0, h_heel)
    along = (p1 - p0)
    no = along.cross(lat).normalized()
    if no.z < 0:
        no = -no

    def build_upper(NU, NV, fine):
        bm = bmesh.new()
        us = [0.5 - 0.5 * math.cos(math.pi * k / (NU - 1)) for k in range(NU)]   # denser at the ends
        grid = []
        for u in us:
            a = profile(HALF_WIDTH, u) * width_scale
            hgt = profile(HEIGHT, u)
            row = []
            for j in range(NV):
                th = math.pi * j / (NV - 1)
                c, sn = math.cos(th), math.sin(th)
                x = a * math.copysign(abs(c) ** (2 / SECTION), c)
                z = hgt * abs(sn) ** (2 / SECTION)
                row.append(bm.verts.new(world(u, x, z)))
            grid.append(row)
        for i in range(NU - 1):
            for j in range(NV - 1):
                bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # Make sure the normals point out (away from the shoe's middle line).
        f0 = max(bm.faces, key=lambda f: f.calc_center_median().z)
        if f0.normal.z < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        push_out(bm, 0.006)
        if fine:
            smooth(bm, bm.verts, 2, 0.3)
        push_out(bm, 0.005)
        back = [f for f in bm.faces if local_s(f.calc_center_median()) < s_split]
        bmesh.ops.bisect_plane(bm, geom=geom(back), dist=1e-5, plane_co=p0, plane_no=no, clear_outer=True)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        for f in bm.faces:
            f.material_index = 0
        return bm

    bm = build_upper(48, 24, True)
    y_toe = (world(1, 0, 0)).y
    y_heel = (world(0, 0, 0)).y
    y_split = world(s_split, 0, 0).y
    xc = centre.x
    z0 = SOLE_TOP_Z + h_split
    upper_bvh = BVHTree.FromBMesh(bm)
    UPPERS[side] = upper_bvh

    # ---- the sole: the canvas's bottom edge, a little wider, down to the ground ----
    def make_sole(ubm, heights, smooth_outline, points=None):
        rim = [e for e in ubm.edges if e.is_boundary and all(abs(v.co.z - SOLE_TOP_Z) < 0.004 for v in e.verts)]
        nbr = {}
        for e in rim:
            a, b = e.verts
            nbr.setdefault(a, []).append(b)
            nbr.setdefault(b, []).append(a)
        start = next(iter(nbr))
        loop, prev, cur = [start], None, start
        while True:
            nxt = [n for n in nbr[cur] if n is not prev]
            if not nxt or nxt[0] is start:
                break
            prev, cur = cur, nxt[0]
            loop.append(cur)
        outline = [v.co.copy() for v in loop]
        # Even out the outline: the loft's ends are denser than its sides.
        for _ in range(smooth_outline):
            outline = [outline[i].lerp((outline[i - 1] + outline[(i + 1) % len(outline)]) / 2, 0.5) for i in range(len(outline))]
        if points:
            # Fewer, evenly spaced points round it.
            lengths = [0.0]
            for i in range(len(outline)):
                lengths.append(lengths[-1] + (outline[(i + 1) % len(outline)] - outline[i]).length)
            total, res, j = lengths[-1], [], 0
            for k in range(points):
                d = total * k / points
                while lengths[j + 1] < d:
                    j += 1
                t = (d - lengths[j]) / max(lengths[j + 1] - lengths[j], 1e-9)
                res.append(outline[j].lerp(outline[(j + 1) % len(outline)], t))
            outline = res
        cx = sum((p.x for p in outline)) / len(outline)
        cy = sum((p.y for p in outline)) / len(outline)
        sole = bmesh.new()
        rings = []
        for z, grow in heights:
            ring = []
            for i, p in enumerate(outline):
                a, b = outline[i - 1], outline[(i + 1) % len(outline)]
                tangent = (b - a)
                tangent.z = 0
                n = Vector((tangent.y, -tangent.x, 0)).normalized()
                if n.dot(Vector((p.x - cx, p.y - cy, 0))) < 0:
                    n = -n
                zz = z
                # The toe bumper rises over the front.
                toe = max(0.0, min(1.0, (y_toe + 0.05 - p.y) / 0.05))
                if z > SOLE_TOP_Z - 0.005:
                    zz = z + 0.016 * toe ** 1.5
                ring.append(sole.verts.new((p.x + n.x * grow, p.y + n.y * grow, zz)))
            rings.append(ring)
        for r0, r1 in zip(rings, rings[1:]):
            n = len(r0)
            for i in range(n):
                sole.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
        sole.faces.new(list(reversed(rings[0])))
        bmesh.ops.recalc_face_normals(sole, faces=sole.faces)
        for f in sole.faces:
            f.material_index = 1
        return sole, rings

    sole, rings = make_sole(bm, [(BOTTOM_Z, 0.006), (BOTTOM_Z + 0.003, 0.0085), (SOLE_TOP_Z - 0.006, 0.009),
                                 (SOLE_TOP_Z + 0.001, 0.0072), (SOLE_TOP_Z + 0.003, 0.0042)], 6)
    # The toe bumper's top meets the canvas: pull it onto the canvas.
    for v in rings[-1] + rings[-2]:
        hit, normal, _, _ = upper_bvh.find_nearest(v.co)
        if hit is not None and (v.co - hit).length < 0.012 and v.co.z > SOLE_TOP_Z + 0.004:
            v.co = hit + normal * 0.002

    # ---- the stripe: a ribbon laid on both sides of the canvas ----
    z_top = max(v.co.z for v in bm.verts if v.co.y > y_split)
    path = catmull(stripe_path(y_heel - 0.012, y_toe, z0 + 0.01), per=8)
    strip = bmesh.new()
    for outward in (1, -1):
        pairs = []
        for i, (y, z, w) in enumerate(path):
            a = path[max(i - 1, 0)]
            b = path[min(i + 1, len(path) - 1)]
            t = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
            n = Vector((0, -t.z, t.y))
            pts = []
            for k in (-0.5, 0.5):
                q = Vector((0, y, z)) + n * (w * k)
                u = (q.y - y_heel) / (y_toe - y_heel)
                origin = world(u, outward * 0.25, q.z - SOLE_TOP_Z)
                hit, normal, _, _ = upper_bvh.ray_cast(origin, -lat * outward)
                if hit is None:
                    pts = None
                    break
                pts.append(hit + normal * 0.0008)
            if pts:
                pairs.append((strip.verts.new(pts[0]), strip.verts.new(pts[1])))
        for (a0, a1), (b0, b1) in zip(pairs, pairs[1:]):
            strip.faces.new((a0, b0, b1, a1))
    bmesh.ops.recalc_face_normals(strip, faces=strip.faces)

    # ---- laces: five rows criss-crossing up the tongue, and a bow ----
    laces = bmesh.new()
    rows = 5
    eyelets = []
    for k in range(rows):
        f = k / (rows - 1)
        u = 0.66 - f * (0.66 - (s_split + 0.03))
        half = 0.019 + 0.006 * f
        row = []
        for side_x in (-1, 1):
            origin = world(u, side_x * half, 0.3)
            hit, normal, _, _ = upper_bvh.ray_cast(origin, Vector((0, 0, -1)))
            if hit is None:
                continue
            row.append(hit + normal * 0.0025)
        if len(row) == 2:
            eyelets.append(row)
    rows = len(eyelets)

    def lace(p, q, r=0.003):
        d = q - p
        if d.length < 1e-5:
            return
        res = bmesh.ops.create_cone(laces, cap_ends=False, segments=6, radius1=r, radius2=r, depth=d.length)
        z = Vector((0, 0, 1))
        rot = z.rotation_difference(d.normalized()).to_matrix().to_4x4()
        mid = (p + q) / 2
        for v in res['verts']:
            v.co = mid + (rot @ v.co.to_4d()).to_3d()
            # flatten the lace a little
    for k in range(rows):
        lace(eyelets[k][0], eyelets[k][1])
        if k + 1 < rows:
            lace(eyelets[k][0], eyelets[k + 1][1])
            lace(eyelets[k][1], eyelets[k + 1][0])
    # The bow: two loops and two ends at the top.
    top = (eyelets[-1][0] + eyelets[-1][1]) / 2 + Vector((0, 0, 0.004))
    for sx in (-1, 1):
        res = bmesh.ops.create_circle(laces, cap_ends=False, segments=10, radius=0.014)
        loop_v = res['verts']
        for v in loop_v:
            c = v.co.copy()
            v.co = top + Vector((sx * (0.012 + c.x * 0.6), c.y * 0.9 + 0.004, 0.002 + abs(c.x) * 0.15))
        lace(top, top + Vector((sx * 0.012, 0.035, -0.035)), 0.0022)

    shoe_name = f'Shoe.{side.upper()}'
    low_bm = build_upper(11, 7, False)
    # Its collar a little in round the ankle (the low-poly sock fills it).
    hug = SOCK_BVH or BODY_BVH
    for v in low_bm.verts:
        if v.is_boundary and v.co.z > SOLE_TOP_Z + 0.03:
            hit, normal, _, d = hug.find_nearest(v.co)
            if hit is not None and d < 0.035:
                v.co = v.co.lerp(hit + normal * 0.014, 0.6)
    low_sole, _ = make_sole(low_bm, [(BOTTOM_Z, 0.0065), (SOLE_TOP_Z - 0.004, 0.0085), (SOLE_TOP_Z + 0.0015, 0.0025)], 2, points=14)
    bmesh.ops.triangulate(low_bm, faces=low_bm.faces[:])
    bmesh.ops.triangulate(low_sole, faces=low_sole.faces[:])
    for name, lbm in ((shoe_name + '.low', low_bm), (shoe_name + '.sole.low', low_sole)):
        o = new_object(name, lbm, [CANVAS, RUBBER])
        bind(o, side)
        o.hide_render = True                # (for lowpoly.py only)
        o.hide_set(True)
    upper = new_object(shoe_name, bm, [CANVAS, RUBBER])
    sole_obj = new_object(shoe_name + '.sole', sole, [CANVAS, RUBBER])
    stripe_obj = new_object(shoe_name + '.stripe', strip, [STRIPE])
    lace_obj = new_object(shoe_name + '.laces', laces, [LACE])
    for o in (upper, sole_obj, stripe_obj, lace_obj):
        bind(o, side)
    upper.color = (0.03, 0.03, 0.03, 1)
    sole_obj.color = (0.85, 0.83, 0.77, 1)
    stripe_obj.color = (0.9, 0.9, 0.86, 1)
    lace_obj.color = (0.86, 0.82, 0.74, 1)
    return upper


for side in ('l', 'r'):
    make_shoe(side)

# The socks' feet are inside the shoes: what the canvas hides goes.
socks = bpy.data.objects.get('Socks')
if socks:
    full = socks.copy()
    full.data = socks.data.copy()
    full.name = 'Socks.full'
    scene.collection.objects.link(full)
    full.hide_render = True
    full.hide_set(True)
    uppers = list(UPPERS.values())

    def hidden(co):
        # Inside a shoe: canvas on both sides of it, at its own height.
        if co.z < SOLE_TOP_Z + 0.004:
            return True
        for t in uppers:
            a = t.ray_cast(co, Vector((1, 0, 0)), 0.09)[0]
            b = t.ray_cast(co, Vector((-1, 0, 0)), 0.09)[0]
            if a is not None and b is not None:
                return True
        return False
    bm = bmesh.new()
    bm.from_mesh(socks.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if hidden(f.calc_center_median())], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(socks.data)
    bm.free()

# Stand him on his soles: the rubber's bottom on the floor.
rig.location.z = -BOTTOM_Z
print('FLOOR', round(FLOOR, 4), 'RIG Z', round(rig.location.z, 4))
bpy.ops.wm.save_as_mainfile(filepath=out)
print('SHOES DONE')
