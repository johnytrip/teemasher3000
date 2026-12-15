# The idle pose, after the owner's sketch: standing easy and upright, the
# neck long and a little forward, arms hanging at his sides (the right
# forearm forward with the cigarette), feet apart, toes out. Bones are aimed in
# armature space (x: his left, -y: forward, z: up), so the rig's own bone
# rolls don't matter.
#
# As a module: import pose; pose.apply(rig). As a script:
#   Blender -b in.blend -P scripts/character/pose.py -- out.blend
import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector


def _update():
    bpy.context.view_layer.update()


def _rotate_about_head(pb, q):
    head = pb.head.copy()
    pb.matrix = Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ pb.matrix
    _update()


def aim(pb, direction):
    """Turn the bone about its head so it points along direction."""
    cur = (pb.tail - pb.head).normalized()
    _rotate_about_head(pb, cur.rotation_difference(Vector(direction).normalized()))


def turn(pb, axis, degrees):
    """Turn the bone about its head round an armature-space axis."""
    _rotate_about_head(pb, Quaternion(Vector(axis).normalized(), math.radians(degrees)))


def curl(rig, side, finger, degrees, spread=0.0):
    """Bend a finger's three joints towards the palm. The bend axis is the
    knuckle line (index to pinky); the sign is chosen so the tip moves
    towards the palm (away from the back of the hand)."""
    pbs = [rig.pose.bones[f'{finger}_0{i}_{side}'] for i in (1, 2, 3)]
    hand = rig.pose.bones[f'hand_{side}']
    knuckles = (rig.pose.bones[f'pinky_01_{side}'].head - rig.pose.bones[f'index_01_{side}'].head).normalized()
    along = (pbs[0].tail - pbs[0].head).normalized()
    # The palm's side: the thumb's base sits on the palm side of the knuckle line.
    thumb = rig.pose.bones[f'thumb_01_{side}'].head
    palm = (thumb - hand.tail)
    palm = (palm - palm.dot(knuckles) * knuckles - palm.dot(along) * along).normalized()
    for i, pb in enumerate(pbs):
        if isinstance(degrees, (list, tuple)):
            d = degrees[i]
        else:
            d = degrees
        axis = knuckles
        # Which way moves the tip towards the palm?
        tip = pb.tail - pb.head
        test = Quaternion(axis, math.radians(10)) @ tip
        sign = 1 if (test - tip).dot(palm) > 0 else -1
        turn(pb, axis, sign * d)


def leg_to(rig, side, ankle, pole):
    """Bend the leg so the ankle lands on the given point: the knee goes the
    pole's way (forward), the thigh and shin keep their lengths."""
    pb = rig.pose.bones
    thigh, calf = pb[f'thigh_{side}'], pb[f'calf_{side}']
    hip = thigh.head.copy()
    l1 = (thigh.tail - thigh.head).length
    l2 = (calf.tail - calf.head).length
    reach = ankle - hip
    dist = min(reach.length, l1 + l2 - 1e-4)
    u = reach.normalized()
    p = Vector(pole) - u * Vector(pole).dot(u)
    p.normalize()
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    a = math.acos(max(-1.0, min(1.0, cos_a)))
    knee = hip + (u * math.cos(a) + p * math.sin(a)) * l1
    aim(thigh, knee - hip)
    aim(calf, ankle - calf.head)


def apply(rig):
    pb = rig.pose.bones
    for b in pb:
        b.matrix_basis = Matrix.Identity(4)
    _update()

    # Stance: feet apart, toes out a little.
    aim(pb['thigh_l'], (0.07, 0.06, -1))
    aim(pb['thigh_r'], (-0.07, 0.06, -1))
    aim(pb['calf_l'], (0.02, 0.0, -1))
    aim(pb['calf_r'], (-0.02, 0.0, -1))
    for side, s in (('l', 1), ('r', -1)):
        turn(pb[f'foot_{side}'], (0, 0, 1), s * 20)

    # Weight on the right leg: the hips slide over it and tip (right hip up),
    # the left knee eases and the left foot rests a little forward and out.
    # The feet stay flat on the floor, the knees bend forward (leg_to).
    feet = {side: pb[f'foot_{side}'].matrix.copy() for side in 'lr'}
    ankles = {side: pb[f'foot_{side}'].head.copy() for side in 'lr'}
    free = Vector((0.012, -0.045, 0.0))
    pelvis = pb['pelvis']
    shift, tilt = (-0.024, 0.004, -0.012), 3.5
    # (Kept on the rig: paint.py puts the back pockets where the hips went.)
    rig['pelvis_from'] = list(pelvis.head)
    rig['pelvis_move'] = [*shift, tilt]
    pelvis.matrix = Matrix.Translation(shift) @ pelvis.matrix
    _update()
    turn(pelvis, (0, 1, 0), tilt)             # the left hip drops
    leg_to(rig, 'r', ankles['r'], (0.08, -1, 0))
    leg_to(rig, 'l', ankles['l'] + free, (-0.18, -1, 0))
    pb['foot_r'].matrix = feet['r']
    pb['foot_l'].matrix = Matrix.Translation(free) @ feet['l']
    _update()
    turn(pb['foot_l'], (0, 0, 1), 6)          # the resting foot turns out more

    # Upright and easy: the back straight, the neck long and a little forward
    # (as in the sketch), the face level. (+x turns the top forward.)
    turn(pb['spine_01'], (0, 1, 0), -2.5)
    turn(pb['spine_02'], (0, 1, 0), -1.5)
    turn(pb['spine_02'], (1, 0, 0), 1)
    turn(pb['spine_03'], (1, 0, 0), 2)
    turn(pb['neck_01'], (1, 0, 0), 14)
    turn(pb['head'], (1, 0, 0), -12)
    # The head a touch tilted, not quite square to the body: alive, not stiff.
    turn(pb['neck_01'], (0, 1, 0), 1.5)
    turn(pb['head'], (0, 0, 1), -4)
    # Shoulders relaxed: dropped a little, not rolled forward.
    turn(pb['clavicle_l'], (0, 1, 0), 5)
    turn(pb['clavicle_r'], (0, 1, 0), -3)
    for side, s in (('l', 1), ('r', -1)):
        turn(pb[f'clavicle_{side}'], (0, 0, 1), -s * 2)

    # Arms hanging at his sides, elbows a little bent: the left one carries
    # the case, the right forearm comes forward with the cigarette.
    aim(pb['upperarm_l'], (0.30, -0.02, -0.95))
    aim(pb['lowerarm_l'], (0.15, -0.12, -0.98))
    aim(pb['hand_l'], (0.05, -0.06, -1))
    aim(pb['upperarm_r'], (-0.32, -0.06, -0.94))
    aim(pb['lowerarm_r'], (-0.20, -0.52, -0.83))
    aim(pb['hand_r'], (-0.16, -0.42, -0.89))

    # Left hand: a fist round the case's handle.
    for f in ('index', 'middle', 'ring', 'pinky'):
        curl(rig, 'l', f, (55, 75, 45))
    # Right hand: relaxed, the cigarette between the index and middle
    # fingers, the other two curled in, the thumb resting against them.
    curl(rig, 'r', 'index', (22, 30, 18))
    curl(rig, 'r', 'middle', (28, 35, 20))
    curl(rig, 'r', 'ring', (55, 65, 40))
    curl(rig, 'r', 'pinky', (65, 70, 40))
    curl(rig, 'r', 'thumb', (10, 20, 15))
    return rig


if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]
    rig = bpy.data.objects['Gonzo.rig']
    apply(rig)
    bpy.ops.wm.save_as_mainfile(filepath=out)
