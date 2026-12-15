# Renders the character front, side (his left) and back with orthographic
# cameras at the sketch's scale, so each view lines up with the sketch's
# figure: 1150 px from the hat's top to the soles is 1.80 m, and the floor
# is at row 1192 of the 1333-px-high sketch.
#
#   Blender -b file.blend -P scripts/character/preview.py -- OUTDIR [workbench|eevee|cycles] [views]
# Writes OUTDIR/front.png, side.png, back.png (700 x 1333, transparent).
import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
outdir = args[0]
engine = args[1] if len(args) > 1 else 'workbench'
views = args[2].split(',') if len(args) > 2 else ['front', 'side', 'back']
os.makedirs(outdir, exist_ok=True)

MM_PER_PX = 1800 / 1150
W, H = 700, 1333
FLOOR_ROW = 1192

scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'

if engine == 'workbench':
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'OBJECT'
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = False
    scene.display.render_aa = '8'
elif engine == 'eevee':
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 64
else:
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = 'GPU'
    except Exception as e:  # CPU is fine too
        print('GPU setup failed', e)

cam_data = bpy.data.cameras.new('PreviewCam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = H * MM_PER_PX / 1000
cam = bpy.data.objects.new('PreviewCam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
centre_z = (FLOOR_ROW - H / 2) * MM_PER_PX / 1000

# Lights for EEVEE and Cycles: a soft key from the front-left, a fill and a rim.
if engine != 'workbench' and not any(o.type == 'LIGHT' for o in scene.objects):
    def light(name, kind, energy, loc, size=1.0, colour=(1, 1, 1)):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = colour
        if kind == 'AREA':
            d.size = size
        o = bpy.data.objects.new(name, d)
        o.location = loc
        direction = Vector((0, 0, 1.0)) - Vector(loc)
        o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    light('Key', 'AREA', 600, (-2.5, -3.0, 3.2), 2.5, (1.0, 0.96, 0.9))
    light('Fill', 'AREA', 220, (3.0, -2.5, 1.6), 3.0, (0.9, 0.95, 1.0))
    light('Rim', 'AREA', 350, (1.0, 3.5, 2.8), 2.0)
    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (0.86, 0.85, 0.80, 1)
        bg.inputs[1].default_value = 0.35

POSES = {
    # camera location, rotation (camera looks down its -Z)
    'front': ((0, -10, centre_z), (math.pi / 2, 0, 0)),
    'side': ((10, 0, centre_z), (math.pi / 2, 0, math.pi / 2)),
    'back': ((0, 10, centre_z), (math.pi / 2, 0, math.pi)),
}
for view in views:
    loc, rot = POSES[view]
    cam.location = loc
    cam.rotation_euler = rot
    scene.render.filepath = os.path.join(outdir, view + '.png')
    bpy.ops.render.render(write_still=True)

# Report the figure's height (all visible meshes, evaluated).
dg = bpy.context.evaluated_depsgraph_get()
zs = []
for o in scene.objects:
    if o.type == 'MESH' and not o.hide_render:
        ev = o.evaluated_get(dg)
        m = ev.to_mesh()
        zs += [(ev.matrix_world @ v.co).z for v in m.vertices]
        ev.to_mesh_clear()
print('HEIGHT', round(max(zs) - min(zs), 4), 'MIN', round(min(zs), 4))
