# Exports Dr Gonzo for the game: the skeleton, the body (one low-poly mesh
# with its texture atlas) and the tee (its own mesh and texture, for the print
# and the shirt colours), with an idle animation.
#
#   Blender -b stage-retro.blend -P scripts/character/export.py -- dr-gonzo.glb
#
# Then `npm run model -- assets-src/character/dr-gonzo.glb public/models/dr-gonzo.glb`.
#
# The skeleton's rest pose is his stance (rest.py), so the idle only moves him
# a little from it: he breathes (chest, shoulders), sways gently from the waist,
# looks about, and his arms swing a touch. The hips and legs keep still, so his
# feet stay on the floor, and the hands keep their grip (the case, the
# cigarette: the game's own props, hung on the hand bones).
import math
import sys

import bpy
from mathutils import Quaternion, Vector

out = sys.argv[sys.argv.index('--') + 1]
scene = bpy.context.scene
rig = bpy.data.objects['Gonzo.rig']
KEEP = {'Gonzo.low': 'Gonzo', 'Tee.low': 'Tee'}

# Only the skeleton and the two low-poly meshes go out, under plain names.
for o in list(bpy.data.objects):
    if o is not rig and o.name not in KEEP:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
for old, new in KEEP.items():
    o = bpy.data.objects[old]
    o.name = o.data.name = new
    o.hide_render = False
    o.hide_set(False)
    for mat in o.data.materials:
        # The plain dielectric shine, so the export needs no specular
        # extension (the game draws a standard material).
        mat.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.5

# ---------- the idle ----------
FPS, SECONDS = 24, 8
FRAMES = FPS * SECONDS
scene.render.fps = FPS
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
# He faces -Y, his left is +X, Z is up. A positive turn about X bends forward,
# about Z turns him to his left, about Y leans him to his left.


def wave(t, k, phase=0.0):
    """A sine that repeats k times in the loop, so the loop is seamless."""
    return math.sin(2 * math.pi * k * t / SECONDS + phase)


def breath(t):
    """0 → 1 → 0 twice in the loop (a breath every 4 seconds)."""
    return 0.5 - 0.5 * math.cos(2 * math.pi * 2 * t / SECONDS)


def look(t):
    """A slow look to his left and back, with a little hold, once a loop."""
    s = wave(t, 1, -0.6)
    return math.copysign(abs(s) ** 0.7, s)


# Each bone's turns, in degrees about the skeleton's own axes, at time t.
MOTION = {
    'spine_01': lambda t: [(Z, 0.8 * wave(t, 1)), (X, 0.3 * wave(t, 2, 1.0))],
    'spine_02': lambda t: [(X, -0.6 * breath(t)), (Y, 0.6 * wave(t, 1, 0.8))],
    'spine_03': lambda t: [(X, -1.1 * breath(t)), (Z, 0.5 * wave(t, 1, 0.4))],
    'clavicle_l': lambda t: [(Y, -1.3 * breath(t))],
    'clavicle_r': lambda t: [(Y, 1.3 * breath(t))],
    'neck_01': lambda t: [(X, 1.0 * breath(t)), (Z, -0.6 * wave(t, 1))],
    'head': lambda t: [(Z, 5.0 * look(t)), (X, 1.2 * wave(t, 2, 2.2)), (Y, -0.8 * wave(t, 1, 1.4))],
    'upperarm_l': lambda t: [(X, -0.9 * wave(t, 1, 1.9)), (Y, 0.4 * wave(t, 2, 0.3))],
    'upperarm_r': lambda t: [(X, 0.8 * wave(t, 1, 1.7)), (Y, -0.5 * wave(t, 2, 0.9))],
    'lowerarm_r': lambda t: [(X, -1.6 * wave(t, 2, 2.6))],
}

action = bpy.data.actions.new('idle')
action.use_fake_user = True
rig.animation_data_create()
rig.animation_data.action = action
for name in MOTION:
    rig.pose.bones[name].rotation_mode = 'QUATERNION'

for f in range(FRAMES + 1):
    t = f / FPS
    for name, motion in MOTION.items():
        pb = rig.pose.bones[name]
        to_local = pb.bone.matrix_local.to_3x3().inverted()
        q = Quaternion()
        for axis, deg in motion(t):
            q = Quaternion((to_local @ axis).normalized(), math.radians(deg)) @ q
        pb.rotation_quaternion = q
        pb.keyframe_insert('rotation_quaternion', frame=f)
action.use_frame_range = True
action.frame_start, action.frame_end = 0, FRAMES
scene.frame_start, scene.frame_end = 0, FRAMES
scene.frame_set(0)

# ---------- export ----------
for o in bpy.data.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_cameras=False,
    export_lights=False,
    export_extras=False,
    export_morph=False,
    export_skins=True,
    export_influence_nb=4,
    export_def_bones=False,
    export_leaf_bone=False,
    export_animations=True,
    export_animation_mode='ACTIONS',
    export_force_sampling=True,
    export_anim_slide_to_zero=True,
    export_optimize_animation_size=False,
    export_reset_pose_bones=True,
)
print('EXPORTED', out, FRAMES, 'frames')
