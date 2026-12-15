# Makes the idle pose the rest pose: the body's shape (MPFB's targets) and
# the pose are baked into the mesh, the skeleton's rest pose becomes the
# idle pose, and the body is bound again. Clothes are then made round the
# body as he stands, so they hang right in the idle; the idle animation only
# moves him a little from there.
#
# The helper meshes MakeHuman carries (a body-hugging suit, the eyes) come
# out as their own objects for clothes.py; the body keeps only skin.
#
#   Blender -b stage-body.blend -P scripts/character/rest.py -- stage-rest.blend
import os
import sys

import bmesh
import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import pose  # noqa: E402

out = sys.argv[sys.argv.index('--') + 1]
rig = bpy.data.objects['Gonzo.rig']
body = bpy.data.objects['Gonzo']
view = bpy.context.view_layer


def select_only(obj):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    obj.select_set(True)
    view.objects.active = obj


pose.apply(rig)

# Shape keys into the mesh, then the pose.
select_only(body)
bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
for m in list(body.modifiers):
    if m.type == 'MASK':
        body.modifiers.remove(m)
bpy.ops.object.modifier_apply(modifier='Armature')

select_only(rig)
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')

mod = body.modifiers.new('Armature', 'ARMATURE')
mod.object = rig


def split_group(name, new_name):
    """A copy of the body holding only the vertices of one vertex group."""
    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = obj.data.name = new_name
    bpy.context.scene.collection.objects.link(obj)
    gi = obj.vertex_groups[name].index
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    deform = bm.verts.layers.deform.active
    drop = [v for v in bm.verts if v[deform].get(gi, 0.0) < 0.5]
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.parent = rig
    return obj


helpers = bpy.data.collections.new('Helpers')
bpy.context.scene.collection.children.link(helpers)
for group, name in (('helper-tights', 'Tights'), ('helper-l-eye', 'Eye.L'),
                    ('helper-r-eye', 'Eye.R'), ('helper-hair', 'HairHelper')):
    obj = split_group(group, name)
    bpy.context.scene.collection.objects.unlink(obj)
    helpers.objects.link(obj)
helpers.hide_render = True
view.layer_collection.children['Helpers'].hide_viewport = True

# The body: skin only.
bm = bmesh.new()
bm.from_mesh(body.data)
deform = bm.verts.layers.deform.active
gi = body.vertex_groups['body'].index
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[deform].get(gi, 0.0) < 0.5], context='VERTS')
bm.to_mesh(body.data)
bm.free()
body.data.name = 'Gonzo'
print('BODY VERTS', len(body.data.vertices))

bpy.ops.wm.save_as_mainfile(filepath=out)
