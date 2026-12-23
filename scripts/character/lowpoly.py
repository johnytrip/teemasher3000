# The low-poly Dr Gonzo: the detailed model (stage-paint) is the source; this
# makes a version with a few thousand triangles and flat facets, like the
# owner's sketch, and paints everything small into textures, the way late-90s
# console games did: the dirt, the rips, the side stripes and laces, the
# socks, the hair. The skin weights carry over, so it still moves with the rig.
#
#   Blender -b stage-paint.blend -P scripts/character/lowpoly.py -- stage-lowpoly.blend [level] [texture size]
# level: mid (about 3,000 triangles) or low (about 1,700). Writes the textures
# to assets-src/character/lowpoly/.
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
level = args[1] if len(args) > 1 else 'mid'
TEX = int(args[2]) if len(args) > 2 else 1024
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEXDIR = os.path.join(ROOT, 'assets-src', 'character', 'lowpoly')
os.makedirs(TEXDIR, exist_ok=True)

# Triangles for each part.
BUDGETS = {
    'mid': {'Head': 700, 'Palms': 120, 'Fingers': 380, 'Limbs': 560, 'Collar': 150, 'Tee': 420, 'Shorts': 360, 'Shoes': 380, 'Hat': 220, 'Glasses': 140},
    'low': {'Head': 420, 'Palms': 70, 'Fingers': 240, 'Limbs': 360, 'Collar': 90, 'Tee': 270, 'Shorts': 220, 'Shoes': 320, 'Hat': 140, 'Glasses': 80},
}
budget = BUDGETS[level]
# Each low-poly part, made from these detailed parts...
PARTS = {
    'Body': ['Gonzo'],
    'Tee': ['Tee'],
    'Shorts': ['Shorts'],
    'Shoes': ['Shoe.L.low', 'Shoe.L.sole.low', 'Shoe.R.low', 'Shoe.R.sole.low'],   # made low (shoes.py)
    'Hat': ['Hat'],
    'Glasses': ['Glasses', 'Glasses.lenses'],
}
# ...and painted from these (the socks and hair become paint on the skin,
# the stripes and laces paint on the shoes, the rips paint on the shorts).
SOURCES = {
    'Body': ['Gonzo', 'Hair', 'Socks.full'],
    'Tee': ['Tee'],
    'Shorts': ['Shorts', 'Shorts.threads', 'Gonzo.knees'],      # the skin only round the rips
    'Shoes': ['Shoe.L', 'Shoe.L.sole', 'Shoe.L.stripe', 'Shoe.L.laces',
              'Shoe.R', 'Shoe.R.sole', 'Shoe.R.stripe', 'Shoe.R.laces'],
    'Hat': ['Hat'],
    'Glasses': ['Glasses', 'Glasses.lenses'],
}
Z_SHORTS = 0.585
SLEEVE_FROM_ELBOW = 0.055

scene = bpy.context.scene
view_layer = bpy.context.view_layer
rig = bpy.data.objects['Gonzo.rig']
low_coll = bpy.data.collections.new('Low poly')
scene.collection.children.link(low_coll)


def select_only(objs, active=None):
    for o in view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    view_layer.objects.active = active or objs[0]


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def duplicate(name):
    src = bpy.data.objects[name]
    o = src.copy()
    o.data = src.data.copy()
    o.name = name + '.lowsrc'
    o.hide_render = False
    low_coll.objects.link(o)
    select_only([o])
    for m in list(o.modifiers):
        if m.type == 'ARMATURE':
            o.modifiers.remove(m)
        else:
            bpy.ops.object.modifier_apply(modifier=m.name)
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)
    return o


def dominant(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    bones = set(rig.data.bones.keys())
    out = []
    for v in obj.data.vertices:
        best, w = None, 0.0
        for g in v.groups:
            n = names.get(g.group)
            if n in bones and g.weight > w:
                best, w = n, g.weight
        out.append(best)
    return out


def bone(name):
    b = rig.data.bones[name]
    return b.head_local.copy(), b.tail_local.copy()


# ---------- the body: only what shows ----------
def trim_body(o):
    """Delete the skin the clothes, shoes and hat hide (it would only poke through)."""
    dom = dominant(o)
    hat = bpy.data.objects['Hat']
    band_c, band_n = Vector(hat['band_centre']), Vector(hat['band_normal'])
    sleeves = {}
    for s in 'lr':
        h, t = bone(f'upperarm_{s}')
        axis = (t - h).normalized()
        sleeves[s] = (t - axis * SLEEVE_FROM_ELBOW, axis)

    neck = rig.data.bones['neck_01'].head_local

    def hidden(i, co):
        b = dom[i] or ''
        if b in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'):
            # Except the skin the tee's low crew neck shows.
            near_neck = Vector((co.x - neck.x, co.y - neck.y)).length < 0.095 and co.z > neck.z - 0.085
            return not near_neck
        if b.startswith('upperarm'):
            end, axis = sleeves[b[-1]]
            return (co - end).dot(axis) < -0.025
        if b.startswith('thigh'):
            return co.z > Z_SHORTS + 0.035
        if b.startswith(('foot', 'ball')):
            return co.z < 0.07                # the ankle stays, down into the shoe
        if b.startswith('calf'):
            return co.z < 0.06
        if b == 'head':
            return (co - band_c).dot(band_n) > 0.012
        return False
    hide = [hidden(v.index, v.co) for v in o.data.vertices]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hide[v.index] for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()


HAND_BONES = ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')
Z_SOCK = 0.29


def thicken_socks(o):
    """The skin under the socks moves out by their thickness, so the painted
    socks are as thick as the real ones (more round the ankle's slouch)."""
    tops = {}
    for side in 'lr':
        h, t = bone(f'calf_{side}')
        axis = (t - h).normalized()
        tops[side] = (h.lerp(t, (Z_SOCK - h.z) / (t.z - h.z)), axis)
    mid_x = (tops['l'][0].x + tops['r'][0].x) / 2
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    for v in bm.verts:
        p, axis = tops['l' if v.co.x > mid_x else 'r']
        d = (v.co - p).dot(axis)
        if d > 0 and v.co.z > 0.03:
            ankle = max(0.0, min(1.0, (0.135 - v.co.z) / 0.04)) if v.co.z > 0.07 else 0.0
            v.co += v.normal * (0.006 + 0.003 * max(0.0, min(1.0, (d - 0.08) / 0.06)) + 0.006 * ankle)
    bm.to_mesh(o.data)
    bm.free()


def decimate(o, target):
    have = tris(o)
    if have <= target:
        return
    select_only([o])
    m = o.modifiers.new('Decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = target / have
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=m.name)


def decimate_region(o, in_region, target):
    """Thin out one region only (vertex weight 1 there, 0 elsewhere: Blender
    leaves the rest alone), down to target triangles in it."""
    dom = dominant(o)
    region = {v.index for v in o.data.vertices if in_region(dom[v.index] or '', v.co)}
    inside = sum(len(p.vertices) - 2 for p in o.data.polygons if all(i in region for i in p.vertices))
    if inside <= target:
        return
    g = o.vertex_groups.new(name='lowpoly-region')
    g.add(list(region), 1.0, 'REPLACE')
    total = tris(o)
    select_only([o])
    m = o.modifiers.new('Decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = (total - inside + target) / total
    m.use_collapse_triangulate = True
    m.vertex_group = g.name
    m.vertex_group_factor = 10.0
    bpy.ops.object.modifier_apply(modifier=m.name)
    o.vertex_groups.remove(o.vertex_groups['lowpoly-region'])
    print('REGION', inside, '->', target, 'total', tris(o))


def make_glasses():
    """Low-poly aviators: a flat lens each (its outline grown by the rim, so
    the rim gets painted round it), a top bar and a nose bridge, two temples
    back over the ears. Painted from the detailed glasses."""
    src = bpy.data.objects['Glasses.lenses'].data
    head_pts = bpy.data.objects['Gonzo']
    ears = head_pts.vertex_groups['ears'].index
    eye_l = sum((v.co for v in bpy.data.objects['Eye.L'].data.vertices), Vector()) / len(bpy.data.objects['Eye.L'].data.vertices)
    eye_r = sum((v.co for v in bpy.data.objects['Eye.R'].data.vertices), Vector()) / len(bpy.data.objects['Eye.R'].data.vertices)
    mid, across = (eye_l + eye_r) / 2, (eye_l - eye_r).normalized()
    ear_pts = [v.co for v in head_pts.data.vertices if any(g.group == ears and g.weight > 0.5 for g in v.groups)]
    ears_at = {}
    for side in (1, -1):
        pts = [p for p in ear_pts if (p - mid).dot(across) * side > 0]
        ears_at[side] = sum(pts, Vector()) / len(pts)
    bm = bmesh.new()
    bm.from_mesh(src)
    bm.normal_update()
    gm = bmesh.new()
    lens = {}
    for side in (1, -1):
        faces = [f for f in bm.faces if (f.calc_center_median() - mid).dot(across) * side > 0]
        verts = {v for f in faces for v in f.verts}
        ring = [v for v in verts if v.is_boundary]
        centre = sum((v.co for v in ring), Vector()) / len(ring)
        n = sum((f.normal for f in faces), Vector()).normalized()
        a = (ring[0].co - centre)
        a = (a - n * a.dot(n)).normalized()
        b = n.cross(a)
        ring.sort(key=lambda v: math.atan2((v.co - centre).dot(b), (v.co - centre).dot(a)))
        step = max(1, len(ring) // 12)
        pts = []
        for v in ring[::step]:
            d = v.co - centre
            d -= n * d.dot(n)
            pts.append(centre + d + d.normalized() * 0.0016 + n * 0.0004)
        gm.faces.new([gm.verts.new(p) for p in pts])
        top = [p for p in pts if p.z > centre.z + 0.008]
        out_of_mid = lambda p: abs((p - mid).dot(across))
        lens[side] = {
            'inner_top': min(top, key=out_of_mid),
            'outer_top': max(top, key=out_of_mid),
            'inner_mid': min((p for p in pts if abs(p.z - centre.z - 0.004) < 0.012), key=out_of_mid),
        }

    def bar(points, w=0.0019, h=0.0013):
        """A thin four-sided bar along the points."""
        rings = []
        for i, p in enumerate(points):
            t = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
            side = t.cross(Vector((0, 0, 1)))
            if side.length < 1e-3:
                side = t.cross(Vector((0, 1, 0)))
            side.normalize()
            up = side.cross(t).normalized()
            rings.append([gm.verts.new(p + side * sx * w / 2 + up * sy * h / 2)
                          for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
        for r0, r1 in zip(rings, rings[1:]):
            for k in range(4):
                gm.faces.new((r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4], r1[k]))
        gm.faces.new(list(reversed(rings[0])))
        gm.faces.new(rings[-1])

    L, R = lens[1], lens[-1]
    mid_top = (L['inner_top'] + R['inner_top']) / 2 + Vector((0, -0.001, 0.002))
    bar([R['inner_top'], mid_top, L['inner_top']])
    mid_arch = (L['inner_mid'] + R['inner_mid']) / 2 + Vector((0, -0.001, 0.004))
    bar([R['inner_mid'], mid_arch, L['inner_mid']])
    for side in (1, -1):
        start = lens[side]['outer_top']
        hinge = start + across * (side * 0.002) + Vector((0, 0.007, 0))
        ear = ears_at[side]
        over = ear + across * (side * 0.004) + Vector((0, 0.006, 0.020))
        behind = over + Vector((0, 0.022, -0.026))
        bar([start, hinge, hinge.lerp(over, 0.5) + across * (side * 0.003), over, behind])
    bmesh.ops.triangulate(gm, faces=gm.faces[:])
    me = bpy.data.meshes.new('Glasses.low')
    gm.to_mesh(me)
    gm.free()
    bm.free()
    o = bpy.data.objects.new('Glasses.low', me)
    low_coll.objects.link(o)
    o.parent = rig
    o.vertex_groups.new(name='head').add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    return o


def close_small_holes(o, longest):
    """Close the rips (the paint shows them): every open loop shorter than
    longest metres gets a face; the hems and the waist stay open."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    edges = {e for e in bm.edges if e.is_boundary}
    done = set()
    closed = 0
    for start in list(edges):
        if start in done:
            continue
        loop, e, v = [], start, start.verts[0]
        while e not in done:
            done.add(e)
            loop.append(e)
            v = e.other_vert(v)
            nxt = [x for x in v.link_edges if x in edges and x not in done]
            if not nxt:
                break
            e = nxt[0]
        if sum(x.calc_length() for x in loop) < longest:
            bmesh.ops.holes_fill(bm, edges=loop, sides=0)
            closed += 1
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data)
    bm.free()
    print('HOLES CLOSED', closed)


lows = {}
for part, names in PARTS.items():
    if part == 'Glasses':
        o = make_glasses()
        o.data.uv_layers.new(name='UVMap')
        lows[part] = o
        print('LOW', part, tris(o))
        continue
    pieces = [duplicate(n) for n in names]
    select_only(pieces, pieces[0])
    if len(pieces) > 1:
        bpy.ops.object.join()
    o = view_layer.objects.active
    o.name = o.data.name = part + '.low'
    if part == 'Shorts':
        close_small_holes(o, 0.35)
    if part == 'Tee':
        # The crew neck keeps enough points to stay round (not a V).
        nb = rig.data.bones['neck_01'].head_local
        collar = lambda b, co: co.z > nb.z - 0.07 and Vector((co.x - nb.x, co.y - nb.y)).length < 0.12
        decimate_region(o, lambda b, co: not collar(b, co), budget['Tee'] - budget['Collar'])
        decimate_region(o, collar, budget['Collar'])
    if part == 'Body':
        trim_body(o)
        thicken_socks(o)
        is_head = lambda b, co: b in ('head', 'neck_01')
        is_hand = lambda b, co: b.startswith(HAND_BONES)
        decimate_region(o, lambda b, co: not is_head(b, co) and not is_hand(b, co), budget['Limbs'])
        decimate_region(o, is_head, budget['Head'])
        # Palms and fingers apart, so each finger keeps a few sides (not a spike).
        decimate_region(o, lambda b, co: b.startswith('hand'), budget['Palms'])
        decimate_region(o, lambda b, co: b.startswith(HAND_BONES[1:]), budget['Fingers'])
    elif part not in ('Tee', 'Shoes'):      # (those are done above)
        decimate(o, budget[part])
    o.data.uv_layers.new(name='UVMap')
    lows[part] = o
    print('LOW', part, tris(o))

# ---------- UVs: one shared texture for everything but the tee ----------
atlas_parts = [p for p in lows if p != 'Tee']


def unwrap(objs, margin):
    select_only(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=margin, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def scale_islands(o, wanted, factor):
    """Give some islands more pixels (the face most): scale them up before packing."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    parent = list(range(len(bm.faces)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        f1, f2 = e.link_faces
        a = {l.vert: l[uv].uv for l in f1.loops if l.vert in e.verts}
        b = {l.vert: l[uv].uv for l in f2.loops if l.vert in e.verts}
        if all((a[v] - b[v]).length < 1e-6 for v in a):
            parent[find(f1.index)] = find(f2.index)
    islands = {}
    for f in bm.faces:
        islands.setdefault(find(f.index), []).append(f)
    for faces in islands.values():
        if sum(1 for f in faces if wanted(f)) * 2 < len(faces):
            continue
        loops = [l for f in faces for l in f.loops]
        c = sum((l[uv].uv for l in loops), Vector((0, 0))) / len(loops)
        for l in loops:
            l[uv].uv = c + (l[uv].uv - c) * factor
    bm.to_mesh(o.data)
    bm.free()


unwrap([lows[p] for p in atlas_parts], 0.004)
body = lows['Body']
bdom = dominant(body)
face_verts = {v.index for v in body.data.vertices if (bdom[v.index] or '') == 'head'}
hand_verts = {v.index for v in body.data.vertices
              if (bdom[v.index] or '').startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))}
scale_islands(body, lambda f: all(v.index in face_verts for v in f.verts), 2.4)
scale_islands(body, lambda f: all(v.index in hand_verts for v in f.verts), 1.4)
scale_islands(lows['Glasses'], lambda f: True, 1.5)
scale_islands(lows['Shoes'], lambda f: True, 1.3)
select_only([lows[p] for p in atlas_parts])
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
bpy.ops.object.mode_set(mode='OBJECT')
unwrap([lows['Tee']], 0.01)

# ---------- paint: bake the detailed model's colours onto the low-poly ----------
# Each detailed material shows its base colour as light for the bake (so metal
# and sheen don't get in the way), then goes back as it was.
r = scene.render
r.engine = 'CYCLES'
scene.cycles.samples = 24
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    scene.cycles.device = 'GPU'
except Exception as e:
    print('GPU setup failed:', e)

# How much shade each material gets painted in: (strength, reach in metres).
SHADE = {'Skin': (0.6, 0.035), 'Hair': (0.35, 0.03), 'Tee': (0.5, 0.08), 'Denim': (0.35, 0.05),
         'Denim threads': (0.3, 0.02), 'Socks': (0.45, 0.03), 'Shoe canvas': (0.4, 0.025),
         'Shoe rubber': (0.3, 0.02), 'Shoe stripe': (0.35, 0.02), 'Shoe laces': (0.45, 0.012),
         'Hat canvas': (0.45, 0.05)}
# The skin the shorts are painted from: only round the knees, where the rips
# show it. (With the whole body, the crotch between the legs came out skin.)
knees = bpy.data.objects['Gonzo'].copy()
knees.data = knees.data.copy()
knees.name = knees.data.name = 'Gonzo.knees'
scene.collection.objects.link(knees)
bm = bmesh.new()
bm.from_mesh(knees.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if not 0.55 < f.calc_center_median().z < 0.72], context='FACES')
bm.to_mesh(knees.data)
bm.free()

restore = []
sources = sorted({n for ns in SOURCES.values() for n in ns})    # one order, so every build comes out the same
for name in sources:
    src = bpy.data.objects[name]
    src.hide_render = False                 # (some are kept hidden for this only)
    src.hide_set(False)
for name in sources:
    for mat in bpy.data.objects[name].data.materials:
        if not mat or any(mat == m for m, _ in restore):
            continue
        nt = mat.node_tree
        outn = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        old = outn.inputs['Surface'].links[0].from_socket if outn.inputs['Surface'].links else None
        em = nt.nodes.new('ShaderNodeEmission')
        bc = bsdf.inputs['Base Color']
        added = [em]
        if bc.links:
            colour = bc.links[0].from_socket
        else:
            rgb = nt.nodes.new('ShaderNodeRGB')
            rgb.outputs[0].default_value = bc.default_value
            colour = rgb.outputs[0]
            added.append(rgb)
        strength, distance = SHADE.get(mat.name, (0.0, 0.0))
        if strength > 0:
            ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
            ao.only_local = True
            ao.samples = 16
            ao.inputs['Distance'].default_value = distance
            shade = nt.nodes.new('ShaderNodeMapRange')
            shade.inputs['To Min'].default_value = 1.0 - strength
            nt.links.new(ao.outputs['AO'], shade.inputs['Value'])
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
            mul.inputs[0].default_value = 1.0
            nt.links.new(colour, mul.inputs[6])
            nt.links.new(shade.outputs['Result'], mul.inputs[7])
            colour = mul.outputs[2]
            added += [ao, shade, mul]
            if mat.name == 'Skin':
                # Ridges a touch lighter, creases darker (cheekbones, nose,
                # knuckles, knees; the folds by the mouth and the eyes).
                geo = nt.nodes.new('ShaderNodeNewGeometry')
                cav = nt.nodes.new('ShaderNodeMapRange')
                cav.inputs['From Min'].default_value = 0.44
                cav.inputs['From Max'].default_value = 0.56
                cav.inputs['To Min'].default_value = 0.8
                cav.inputs['To Max'].default_value = 1.12
                nt.links.new(geo.outputs['Pointiness'], cav.inputs['Value'])
                mul2 = nt.nodes.new('ShaderNodeMix')
                mul2.data_type, mul2.blend_type = 'RGBA', 'MULTIPLY'
                mul2.inputs[0].default_value = 1.0
                nt.links.new(colour, mul2.inputs[6])
                nt.links.new(cav.outputs['Result'], mul2.inputs[7])
                colour = mul2.outputs[2]
                added += [geo, cav, mul2]
        nt.links.new(colour, em.inputs['Color'])
        nt.links.new(em.outputs[0], outn.inputs['Surface'])
        restore.append((mat, (old, added)))
        # The masks' ambient occlusion: only the part itself, so the
        # low-poly copies sitting on top don't darken it.
        for n in nt.nodes:
            if n.type == 'AMBIENT_OCCLUSION':
                n.only_local = True


def new_image(name, size):
    img = bpy.data.images.new(name, size, size, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    return img


atlas = new_image('gonzo-atlas', TEX)
tee_img = new_image('gonzo-tee', TEX // 2)
for i, part in enumerate(atlas_parts + ['Tee']):
    o = lows[part]
    img = tee_img if part == 'Tee' else atlas
    mat = bpy.data.materials.new(f'Bake {part}')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    mat.node_tree.nodes.active = node
    o.data.materials.clear()
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True                 # rays out along smooth normals: no gaps at the facets
    srcs = [bpy.data.objects[n] for n in SOURCES[part]]
    select_only(srcs + [o], o)
    reach = 0.075 if part == 'Shorts' else 0.045       # through the rips to the skin
    bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=0.02, max_ray_distance=reach,
                        margin=3, margin_type='EXTEND', target='IMAGE_TEXTURES',
                        use_clear=(part == atlas_parts[0] or part == 'Tee'))
    print('BAKED', part)


# The shadow on the insides of the legs: from this height up as dark as it
# gets (LEG_SHADE of the colour), from this height down gone.
LEG_DARK, LEG_LIT, LEG_SHADE = 0.84, 0.72, 0.6


def inner_leg(poly, cx):
    """Is it a face on the inside of a leg of the shorts, high up, looking
    across the gap between the legs?"""
    c, n = poly.center, poly.normal
    return (abs(n.x) > 0.55 and abs(n.y) < 0.75 and n.z < 0.1
            and 0.66 <= c.z <= 0.87 and abs(c.x - cx) <= 0.06)


def smooth(v, lo, hi):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def shade_crotch(o, img):
    """The shorts between the legs, darker in the texture: they are in his
    own shadow (the room's pink floor light would make a bright patch of
    them). The faces that look down are dark all over. The insides of the
    legs, which show when he turns, are dark only at the top; it fades down
    the leg and towards the front and back. Dark all over, they read as a
    black strip."""
    W, H = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
    cx = rig.data.bones['neck_01'].head_local.x
    uv = o.data.uv_layers.active.data
    gx, gy = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    shade = np.ones((H, W), np.float32)
    lit = np.zeros((H, W), bool)

    def texels(poly, margin):
        """The texels under a face and `margin` px round it, triangle by
        triangle: a window, which texels in it, and their height on him."""
        pts = [uv[i].uv * Vector((W, H)) for i in poly.loop_indices]
        zs = [o.data.vertices[v].co.z for v in poly.vertices]
        for k in range(1, len(pts) - 1):
            a, b, d = pts[0], pts[k], pts[k + 1]
            x0, x1 = int(max(0, min(a.x, b.x, d.x) - 3)), int(min(W, max(a.x, b.x, d.x) + 4))
            y0, y1 = int(max(0, min(a.y, b.y, d.y) - 3)), int(min(H, max(a.y, b.y, d.y) + 4))
            X, Y = gx[y0:y1, x0:x1], gy[y0:y1, x0:x1]
            den = (b.y - d.y) * (a.x - d.x) + (d.x - b.x) * (a.y - d.y)
            if abs(den) < 1e-9:
                continue
            l1 = ((b.y - d.y) * (X - d.x) + (d.x - b.x) * (Y - d.y)) / den
            l2 = ((d.y - a.y) * (X - d.x) + (a.x - d.x) * (Y - d.y)) / den
            l3 = 1 - l1 - l2
            pad = margin / max(1.0, math.sqrt(abs(den)))
            yield (np.s_[y0:y1, x0:x1], (l1 >= -pad) & (l2 >= -pad) & (l3 >= -pad),
                   l1 * zs[0] + l2 * zs[k] + l3 * zs[k + 1])

    under = inside = 0
    for poly in o.data.polygons:
        c, n = poly.center, poly.normal
        inner = inner_leg(poly, cx)
        down = n.z <= -0.3 and n.y <= 0.6 and c.z >= 0.74 and abs(c.x - cx) <= 0.09
        if not inner and not down:          # the faces next to them keep every texel of
            for at, hit, z in texels(poly, 0.0):    # theirs (his seat too: see hang_cloth)
                lit[at] |= hit
            continue
        for at, hit, z in texels(poly, 3.0):        # with about the bake's 3 px margin
            if inner:
                f = 1 - (1 - LEG_SHADE) * smooth(z, LEG_LIT, LEG_DARK) * (1 - smooth(abs(n.y), 0.3, 0.75))
            else:
                f = np.full(z.shape, 0.4)
            shade[at] = np.where(hit, np.minimum(shade[at], f), shade[at])
        under, inside = under + (not inner), inside + inner
    shade[lit] = 1
    px[:, :, :3] *= shade[:, :, None]
    img.pixels[:] = px.ravel()
    print('CROTCH SHADED', under, 'faces under,', inside, 'inside the legs')


shade_crotch(lows['Shorts'], atlas)

for mat, (old, added) in restore:
    nt = mat.node_tree
    outn = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    if old:
        nt.links.new(old, outn.inputs['Surface'])
    for n in added:
        nt.nodes.remove(n)

suffix = '' if level == 'mid' else '-' + level
for img, fname in ((atlas, f'gonzo{suffix}.png'), (tee_img, f'tee{suffix}.png')):
    img.filepath_raw = os.path.join(TEXDIR, fname)
    img.file_format = 'PNG'
    img.save()
    print('SAVED', img.filepath_raw)

# ---------- the low-poly model as it will be seen ----------
def textured(name, img):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    t.interpolation = 'Linear'
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    b.inputs['Specular IOR Level'].default_value = 0.3
    return m


def hang_cloth(o):
    """His seat, under the tee, and the insides of his legs tilt towards the
    floor, so from behind they would catch only the dim floor light and read
    as dark patches. Those facets take the light as if the cloth hung
    straight, like the legs below them; the shape stays as it is."""
    cx = rig.data.bones['neck_01'].head_local.x
    normals = [Vector() for _ in o.data.loops]          # a zero keeps the facet's own
    hung = 0
    for p in o.data.polygons:
        if p.normal.z < -0.15 and (p.normal.y > 0.6 or inner_leg(p, cx)):
            n = Vector((p.normal.x, p.normal.y, 0)).normalized()
            for i in p.loop_indices:
                normals[i] = n
            hung += 1
    o.data.normals_split_custom_set(normals)
    print('HUNG', hung, 'facets')


gonzo_mat = textured('Gonzo low', atlas)
tee_mat = textured('Tee low', tee_img)
for part, o in lows.items():
    o.data.materials.clear()
    o.data.materials.append(tee_mat if part == 'Tee' else gonzo_mat)
    for p in o.data.polygons:
        p.use_smooth = False                # flat facets
hang_cloth(lows['Shorts'])
select_only([lows[p] for p in atlas_parts], lows['Body'])
bpy.ops.object.join()
gonzo = view_layer.objects.active
gonzo.name = gonzo.data.name = 'Gonzo.low'
tee = lows['Tee']
for o in (gonzo, tee):
    o.modifiers.new('Armature', 'ARMATURE').object = rig

# The detailed model stays in the file (to paint from again), hidden.
high = bpy.data.collections.new('Detailed')
scene.collection.children.link(high)
for o in list(scene.objects):
    if o.type == 'MESH' and o.name not in (gonzo.name, tee.name) and o.users_collection[0].name not in ('Preview props', 'Helpers'):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        high.objects.link(o)
high.hide_render = True
high.hide_viewport = True
print('LOWPOLY DONE', level, 'tris', tris(gonzo) + tris(tee), '(tee', tris(tee), ')')
bpy.ops.wm.save_as_mainfile(filepath=out)
