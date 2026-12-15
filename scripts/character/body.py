# Dr Gonzo's body: a MakeHuman (MPFB 2) human shaped after the sketch
# (assets-src/character/reference/sketch.jpg), with the game-engine skeleton
# (Unreal-style names: pelvis, spine_01, hand_l, index_01_l ...), which
# src/props.js already uses.
#
# Run with Blender 5.3 and MPFB 2 installed:
#   Blender -b -P scripts/character/body.py -- assets-src/character/stage-body.blend
import json
import sys

import bpy

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
# Optional JSON for trying values: {"macros": {...}, "targets": {...}}
tweak = json.loads(args[1]) if len(args) > 1 else {}

# An empty scene (the startup file's cube, light and camera go).
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# Macro sliders, 0..1. Age 0.5 is 25 years and 1.0 is 90, so 0.66 is about 45.
# Weight 0 is the thinnest MakeHuman goes; muscle 0.5 is average.
MACROS = {
    'gender': 1.0, 'age': 0.66, 'muscle': 0.42, 'weight': 0.08,
    'proportions': 0.4, 'height': 0.53, 'cupsize': 0.5, 'firmness': 0.5,
    'race': {'asian': 0.0, 'caucasian': 1.0, 'african': 0.0},
}

# The sketch's face and build: a long, gaunt face with hollow cheeks, high
# cheekbones, a long nose with a slight hump, thin lips turned down, a strong
# narrow jaw, ears that stand out a little; a long thin neck and low,
# sloping shoulders (the sketch shows a good hand's width of neck between the
# chin and the collar); long thin sinewy arms and legs; big bony hands.
TARGETS = {
    'head-rectangular': 0.45, 'head-oval': 0.25, 'head-scale-vert-incr': 0.22,
    'head-fat-decr': 0.8, 'head-age-incr': 0.35, 'head-scale-horiz-decr': 0.12,
    'l-cheek-volume-decr': 0.85, 'r-cheek-volume-decr': 0.85,
    'l-cheek-bones-incr': 0.55, 'r-cheek-bones-incr': 0.55,
    'l-cheek-inner-decr': 0.5, 'r-cheek-inner-decr': 0.5,
    'chin-prominent-incr': 0.35, 'chin-height-incr': 0.3, 'chin-bones-incr': 0.45,
    'chin-width-decr': 0.1,
    'nose-scale-vert-incr': 0.45, 'nose-hump-incr': 0.35, 'nose-scale-depth-incr': 0.35,
    'nose-point-down': 0.2, 'nose-volume-decr': 0.2, 'nose-width1-decr': 0.2,
    'mouth-angles-down': 0.45, 'mouth-upperlip-volume-decr': 0.5,
    'mouth-lowerlip-volume-decr': 0.35, 'mouth-laugh-lines-in': 0.6,
    'mouth-scale-horiz-incr': 0.1,
    'l-ear-scale-incr': 0.25, 'r-ear-scale-incr': 0.25,
    'l-ear-flap-incr': 0.35, 'r-ear-flap-incr': 0.35,
    'neck-scale-horiz-decr': 0.35, 'measure-neck-height-incr': 1.0,
    'neck-scale-depth-decr': 0.2,
    'measure-upperarm-length-decr': 0.15, 'measure-lowerarm-length-decr': 0.1,
    'l-upperarm-fat-decr': 1.0, 'r-upperarm-fat-decr': 1.0,
    'l-lowerarm-fat-decr': 1.0, 'r-lowerarm-fat-decr': 1.0,
    'l-lowerarm-muscle-incr': 0.35, 'r-lowerarm-muscle-incr': 0.35,
    'l-upperleg-fat-decr': 1.0, 'r-upperleg-fat-decr': 1.0,
    'l-lowerleg-fat-decr': 1.0, 'r-lowerleg-fat-decr': 1.0,
    'measure-thigh-circ-decr': 0.45, 'measure-knee-circ-incr': 0.25,
    'measure-upperleg-height-decr': 0.2,
    'l-hand-scale-incr': 0.25, 'r-hand-scale-incr': 0.25,
    'l-hand-fingers-length-incr': 0.3, 'r-hand-fingers-length-incr': 0.3,
    'l-hand-fingers-diameter-decr': 0.15, 'r-hand-fingers-diameter-decr': 0.15,
    'stomach-pregnant-decr': 0.4, 'torso-muscle-pectoral-decr': 0.3,
}

MACROS.update(tweak.get('macros', {}))
TARGETS.update(tweak.get('targets', {}))

human = HumanService.create_human(
    mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
    feet_on_ground=True, scale=0.1, macro_detail_dict=MACROS)
human.name = 'Gonzo'

missing = []
for name, value in TARGETS.items():
    path = TargetService.target_full_path(name)
    if not path:
        missing.append(name)
        continue
    TargetService.load_target(human, path, weight=value)

rig = HumanService.add_builtin_rig(human, 'game_engine', import_weights=True)
rig.name = rig.data.name = 'Gonzo.rig'

# Feet on the floor again after the targets (they move the soles a little).
bpy.context.view_layer.update()
ev = human.evaluated_get(bpy.context.evaluated_depsgraph_get())
mesh = ev.to_mesh()
zs = [(ev.matrix_world @ v.co).z for v in mesh.vertices]
ev.to_mesh_clear()
rig.location.z -= min(zs)
print('BODY HEIGHT', round(max(zs) - min(zs), 4))

bpy.ops.wm.save_as_mainfile(filepath=out)
print('MISSING TARGETS', missing)
print('BONES', len(rig.data.bones), [b.name for b in rig.data.bones][:80])
