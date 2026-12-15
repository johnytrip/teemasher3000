# Renders Dr Gonzo properly (Cycles, soft studio light, a shadow on the floor)
# for looking at: front, side and back at the sketch's scale, so they line up
# with it, plus a three-quarter view and a close-up of the head.
#
#   Blender -b stage-preview.blend -P scripts/character/turnaround.py -- OUTDIR [views] [samples]
# views: any of front,side,back,threequarter,head (default: all)
import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
outdir = args[0]
views = args[1].split(',') if len(args) > 1 and args[1] else ['front', 'side', 'back', 'threequarter', 'head']
samples = int(args[2]) if len(args) > 2 else 128
os.makedirs(outdir, exist_ok=True)

MM_PER_PX = 1800 / 1150
W, H = 700, 1333
FLOOR_ROW = 1192

scene = bpy.context.scene
r = scene.render
r.engine = 'CYCLES'
r.film_transparent = True
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
cy = scene.cycles
cy.samples = samples
cy.use_denoising = True
cy.max_bounces = 6
cy.diffuse_bounces = 3
cy.glossy_bounces = 2
cy.transmission_bounces = 4
cy.volume_bounces = 0
cy.caustics_reflective = cy.caustics_refractive = False
cy.use_adaptive_sampling = True
r.resolution_percentage = int(os.environ.get('PCT', '100'))
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'          # the GPU only: mixing in the CPU is slower here
    cy.device = 'GPU'
except Exception as e:
    print('GPU setup failed, using the CPU:', e)

# The floor catches his shadow only.
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
floor = bpy.context.active_object
floor.name = 'Floor'
floor.is_shadow_catcher = True

for o in [o for o in scene.objects if o.type == 'LIGHT' and o.name.startswith(('Key', 'Fill', 'Rim'))]:
    bpy.data.objects.remove(o)


def light(name, energy, loc, size, colour):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy = energy
    d.color = colour
    d.size = size
    o = bpy.data.objects.new(name, d)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    return o


rig_lights = [
    light('Key', 190, (-2.2, -3.2, 3.4), 2.2, (1.0, 0.94, 0.86)),
    light('Fill', 45, (3.2, -2.4, 1.5), 3.0, (0.86, 0.92, 1.0)),
    light('Rim', 170, (1.6, 3.4, 3.0), 1.6, (1.0, 0.97, 0.92)),
    light('Back', 60, (-2.4, 3.0, 2.2), 2.0, (0.9, 0.95, 1.0)),
]
world = scene.world or bpy.data.worlds.new('World')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (0.92, 0.89, 0.83, 1)
bg.inputs[1].default_value = 0.16

cam_data = bpy.data.cameras.new('TurnCam')
cam = bpy.data.objects.new('TurnCam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
centre_z = (FLOOR_ROW - H / 2) * MM_PER_PX / 1000


def look(cam, target, frm):
    cam.location = frm
    cam.rotation_euler = (Vector(target) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()


for view in views:
    if view in ('front', 'side', 'back'):
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = H * MM_PER_PX / 1000
        r.resolution_x, r.resolution_y = W, H
        frm = {'front': (0, -10, centre_z), 'side': (10, 0, centre_z), 'back': (0, 10, centre_z)}[view]
        look(cam, (0, 0, centre_z), frm)
    elif view == 'threequarter':
        cam_data.type = 'PERSP'
        cam_data.lens = 85
        r.resolution_x, r.resolution_y = 900, 1400
        az = math.radians(-35)          # from his left front
        dist = 6.2
        look(cam, (0, 0, 0.9), (math.sin(-az) * dist * -1, -math.cos(az) * dist, 1.25))
    elif view == 'head':
        cam_data.type = 'PERSP'
        cam_data.lens = 100
        r.resolution_x, r.resolution_y = 1000, 1000
        az = math.radians(-28)
        dist = 1.95
        target = Vector((0, -0.17, 1.66))
        look(cam, target, target + Vector((-math.sin(az) * dist * -1, -math.cos(az) * dist, 0.08)))
    elif view == 'knees':
        cam_data.type = 'PERSP'
        cam_data.lens = 85
        r.resolution_x, r.resolution_y = 1000, 700
        target = Vector((0, -0.06, 0.62))
        look(cam, target, target + Vector((0.3, -1.4, 0.15)))
    r.filepath = os.path.join(outdir, view + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', view)
