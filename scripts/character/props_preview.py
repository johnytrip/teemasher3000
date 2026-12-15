# The game's own props, rebuilt here only to judge the hands in renders: the
# old light-brown leather suitcase in his left hand and the lit cigarette in
# his right, placed the way src/props.js places them (from the finger joints
# in the idle pose). They go in a "Preview props" collection and are never
# exported: the game draws its own.
#
#   Blender -b stage-paint.blend -P scripts/character/props_preview.py -- stage-preview.blend
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

out = sys.argv[sys.argv.index('--') + 1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
scene = bpy.context.scene
rig = bpy.data.objects['Gonzo.rig']
coll = bpy.data.collections.get('Preview props') or bpy.data.collections.new('Preview props')
if coll.name not in scene.collection.children:
    scene.collection.children.link(coll)


def at(bone):
    return rig.matrix_world @ rig.data.bones[bone].head_local


def avg(*names):
    return sum((at(n) for n in names), Vector()) / len(names)


def obj(name, me, mat=None):
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    if mat:
        me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return o


def principled(name, colour, rough=0.6, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit[0], 1)
        b.inputs['Emission Strength'].default_value = emit[1]
    return m


def hang_on(o, bone):
    """Parent to the bone, keeping where it is."""
    mw = o.matrix_world.copy()
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    bpy.context.view_layer.update()
    o.matrix_world = mw


# ---------- the suitcase ----------
W, H, D = 0.40, 0.28, 0.11
TURN = 0.5
knuckles = avg('index_01_l', 'middle_01_l', 'ring_01_l', 'pinky_01_l')
tips = avg('index_03_l', 'middle_03_l', 'ring_03_l', 'pinky_03_l')
grip = knuckles.lerp(tips, 0.55)
up = Vector((0, 0, 1))
across = at('pinky_01_l') - at('index_01_l')
across.z = 0
across.normalize()
across = Matrix.Rotation(-TURN * math.copysign(1, grip.x), 3, up) @ across
depth = up.cross(across).normalized()
hang = H / 2 + 0.048 + 0.012
pos = grip - up * hang
pos.x += math.copysign(1, grip.x) * 0.03
basis = Matrix((across, depth, up)).transposed().to_4x4()
basis.translation = pos

# Leather: the face drawn as the game draws it (patina, worn edges, straps
# with buckles, dark corners, stitching, the logo), made here with nodes and
# the game's own logo image.
leather = bpy.data.materials.new('Case leather')
leather.use_nodes = True
nt = leather.node_tree
nodes, links = nt.nodes, nt.links
bsdf = nodes['Principled BSDF']
tc = nodes.new('ShaderNodeTexCoord')
sep = nodes.new('ShaderNodeSeparateXYZ')
links.new(tc.outputs['Object'], sep.inputs[0])


def m(op, a, b=0.0, clamp=True):
    n = nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if isinstance(v, bpy.types.NodeSocket):
            links.new(v, n.inputs[i])
        else:
            n.inputs[i].default_value = v
    return n.outputs[0]


def band(v, lo, hi, soft=0.002):
    a = nodes.new('ShaderNodeMapRange')
    a.interpolation_type = 'SMOOTHSTEP'
    links.new(v, a.inputs['Value'])
    a.inputs['From Min'].default_value = lo - soft
    a.inputs['From Max'].default_value = lo + soft
    b = nodes.new('ShaderNodeMapRange')
    b.interpolation_type = 'SMOOTHSTEP'
    links.new(v, b.inputs['Value'])
    b.inputs['From Min'].default_value = hi + soft
    b.inputs['From Max'].default_value = hi - soft
    return m('MULTIPLY', a.outputs[0], b.outputs[0])


def mix(a, b, fac):
    n = nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    for i, v in ((0, fac), (6, a), (7, b)):
        if isinstance(v, bpy.types.NodeSocket):
            links.new(v, n.inputs[i])
        else:
            n.inputs[i].default_value = (*v, 1) if i else v
    return n.outputs[2]


def noise(scale, detail=4.0):
    n = nodes.new('ShaderNodeTexNoise')
    links.new(tc.outputs['Object'], n.inputs['Vector'])
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    return n.outputs['Fac']


x, y, z = sep.outputs
srgb = lambda h: tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5))
col = mix(srgb('#b98551'), srgb('#7a4c28'), m('MULTIPLY', noise(6), 0.6))
# worn darker edges, towards the outline of each face
edge = m('MAXIMUM', m('ABSOLUTE', m('MULTIPLY', x, 2 / W)), m('ABSOLUTE', m('MULTIPLY', z, 2 / H)))
er = nodes.new('ShaderNodeMapRange')
links.new(edge, er.inputs['Value'])
er.inputs['From Min'].default_value = 0.78
er.inputs['From Max'].default_value = 1.0
col = mix(col, srgb('#46260f'), m('MULTIPLY', er.outputs[0], 0.5))
# straps (on the faces and over the top), with buckles
for cx in (-0.26 * W, 0.26 * W):
    strap = band(x, cx - 0.0375 * W, cx + 0.0375 * W)
    col = mix(col, srgb('#6a4024'), strap)
    buckle = m('MULTIPLY', band(x, cx - 0.047 * W, cx + 0.047 * W), band(z, -0.16 * H - 0.034 * W, -0.16 * H + 0.034 * W))
    inner = m('MULTIPLY', band(x, cx - 0.04 * W, cx + 0.04 * W), band(z, -0.16 * H - 0.027 * W, -0.16 * H + 0.027 * W))
    col = mix(col, srgb('#b8955a'), m('SUBTRACT', buckle, inner))
# the logo on both big faces, from the game's own image
img = bpy.data.images.load(os.path.join(ROOT, 'src', 'props', 'gonzo-logo.webp'))
tex = nodes.new('ShaderNodeTexImage')
tex.image = img
tex.extension = 'CLIP'
s = H * 0.58
mp = nodes.new('ShaderNodeMapping')
links.new(tc.outputs['Object'], mp.inputs['Vector'])
# image u along x, v along z (object space), centred a little below the
# middle; mirrored on the far face, so it reads right from either side
sepn = nodes.new('ShaderNodeSeparateXYZ')
links.new(tc.outputs['Normal'], sepn.inputs[0])
flip = m('MULTIPLY', m('SIGN', sepn.outputs[1], 0.0, False), -1 / s, False)
uv = nodes.new('ShaderNodeCombineXYZ')
links.new(m('ADD', m('MULTIPLY', x, flip, False), 0.5, False), uv.inputs[0])
links.new(m('ADD', m('MULTIPLY', m('ADD', z, H * 0.04, False), 1 / s, False), 0.5, False), uv.inputs[1])
links.new(uv.outputs[0], tex.inputs['Vector'])
facing = m('GREATER_THAN', m('ABSOLUTE', sepn.outputs[1]), 0.6)
logo = m('MULTIPLY', m('MULTIPLY', tex.outputs['Alpha'], facing), m('ADD', 0.75, m('MULTIPLY', noise(90, 2), 0.3)))
col = mix(col, srgb('#3b2213'), m('MULTIPLY', logo, 0.92))
links.new(col, bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.6
bump = nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.25
links.new(noise(260, 3), bump.inputs['Height'])
links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    v.co = Vector((v.co.x * W, v.co.y * D, v.co.z * H))
me = bpy.data.meshes.new('Case')
bm.to_mesh(me)
bm.free()
case = obj('Case', me, leather)
bev = case.modifiers.new('Round', 'BEVEL')
bev.width = 0.018
bev.segments = 4
bev.limit_method = 'NONE'
case.matrix_world = basis

brass = principled('Case brass', (0.66, 0.52, 0.3), 0.38, 0.85)
dark = principled('Case seam', (0.1, 0.045, 0.02), 0.7)
handle_mat = principled('Case handle', (0.1, 0.045, 0.02), 0.55)


def part(name, me, mat, local):
    o = obj(name, me, mat)
    o.matrix_world = basis @ local
    return o


def box(name, sx, sy, sz, mat, loc):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return part(name, me, mat, Matrix.Translation(loc))


seam = box('Case seam', W + 0.002, D + 0.002, 0.008, dark, Vector((0, 0, H * 0.18)))
seam.modifiers.new('Round', 'BEVEL').width = 0.003
# The handle: a half loop over the top, on two brass mounts.
bm = bmesh.new()
R, r = 0.048, 0.011
rings = []
for i in range(19):
    a = math.pi * i / 18
    c = Vector((math.cos(a) * R, 0, math.sin(a) * R))
    radial = Vector((math.cos(a), 0, math.sin(a)))
    rings.append([bm.verts.new(c + (radial * math.cos(b) + Vector((0, 1, 0)) * math.sin(b)) * r)
                  for b in (2 * math.pi * k / 10 for k in range(10))])
for r0, r1 in zip(rings, rings[1:]):
    for k in range(10):
        bm.faces.new((r0[k], r0[(k + 1) % 10], r1[(k + 1) % 10], r1[k]))
me = bpy.data.meshes.new('Case handle')
bm.to_mesh(me)
bm.free()
part('Case handle', me, handle_mat, Matrix.Translation((0, 0, H / 2 + 0.006)))
for xx in (-0.048, 0.048):
    box('Case mount', 0.024, 0.026, 0.012, brass, Vector((xx, 0, H / 2 + 0.004)))
for xx in (-0.13, 0.13):
    for yy in (-1, 1):
        box('Case clasp', 0.03, 0.008, 0.036, brass, Vector((xx, yy * (D / 2 + 0.003), H * 0.18)))
for o in list(coll.objects):
    if o.name.startswith('Case'):
        hang_on(o, 'hand_l')

# ---------- the cigarette ----------
CR, FILTER, PAPER, ASH = 0.0046, 0.024, 0.056, 0.006
hold = avg('index_02_r', 'middle_02_r')
sgn = math.copysign(1, hold.x)
axis = Vector((sgn * 0.2, -0.85, -0.5)).normalized()       # the game's (x, y, z) = (0.2, -0.5, 0.85), turned Z-up
start = hold - axis * (FILTER * 0.75)
rot = axis.to_track_quat('Z', 'Y').to_matrix().to_4x4()
cig_parts = [('Cig filter', FILTER, 0, principled('Cig filter', (0.58, 0.25, 0.07), 0.8)),
             ('Cig paper', PAPER, FILTER, principled('Cig paper', (0.89, 0.86, 0.8), 0.9)),
             ('Cig ash', ASH, FILTER + PAPER, principled('Cig ash', (0.15, 0.14, 0.13), 1.0))]
for name, length, at0, mat in cig_parts:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=CR, radius2=CR, depth=length)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me, mat)
    o.matrix_world = Matrix.Translation(start + axis * (at0 + length / 2)) @ rot
ember = principled('Cig ember', (1.0, 0.25, 0.05), 0.5, emit=((1.0, 0.32, 0.08), 40.0))
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=CR * 0.98)
me = bpy.data.meshes.new('Cig ember')
bm.to_mesh(me)
bm.free()
tip_at = start + axis * (FILTER + PAPER + ASH)
e = obj('Cig ember', me, ember)
e.matrix_world = Matrix.Translation(tip_at) @ rot
glow = bpy.data.lights.new('Cig glow', 'POINT')
glow.energy = 0.6
glow.color = (1.0, 0.45, 0.15)
glow.shadow_soft_size = 0.004
g = bpy.data.objects.new('Cig glow', glow)
coll.objects.link(g)
g.location = tip_at + axis * 0.006
# A thin wisp of smoke rising from the tip.
smoke = bpy.data.materials.new('Cig smoke')
smoke.use_nodes = True
snt = smoke.node_tree
snt.nodes.remove(snt.nodes['Principled BSDF'])
vol = snt.nodes.new('ShaderNodeVolumePrincipled')
vol.inputs['Color'].default_value = (0.8, 0.82, 0.86, 1)
nz = snt.nodes.new('ShaderNodeTexNoise')
nz.inputs['Scale'].default_value = 60
nz.inputs['Detail'].default_value = 6
nz.inputs['Distortion'].default_value = 1.5
rmp = snt.nodes.new('ShaderNodeMapRange')
snt.links.new(nz.outputs['Fac'], rmp.inputs['Value'])
rmp.inputs['From Min'].default_value = 0.55
rmp.inputs['From Max'].default_value = 0.8
rmp.inputs['To Max'].default_value = 60.0
snt.links.new(rmp.outputs['Result'], vol.inputs['Density'])
snt.links.new(vol.outputs[0], snt.nodes['Material Output'].inputs['Volume'])
bm = bmesh.new()
pts = [tip_at + Vector((0.004 * math.sin(i * 0.9), 0.003 * math.cos(i * 1.3), 0.018 * i)) for i in range(9)]
rings = []
for i, p in enumerate(pts):
    rr = 0.003 + 0.0025 * i
    rings.append([bm.verts.new(p + Vector((math.cos(a) * rr, math.sin(a) * rr, 0)))
                  for a in (2 * math.pi * k / 10 for k in range(10))])
for r0, r1 in zip(rings, rings[1:]):
    for kk in range(10):
        bm.faces.new((r0[kk], r0[(kk + 1) % 10], r1[(kk + 1) % 10], r1[kk]))
bm.faces.new(list(reversed(rings[0])))
bm.faces.new(rings[-1])
me = bpy.data.meshes.new('Cig smoke')
bm.to_mesh(me)
bm.free()
obj('Cig smoke', me, smoke)
for o in list(coll.objects):
    if o.name.startswith('Cig'):
        hang_on(o, 'hand_r')

bpy.ops.wm.save_as_mainfile(filepath=out)
print('PROPS DONE', [o.name for o in coll.objects][:6], 'grip', [round(c, 3) for c in grip])
