# Paints Dr Gonzo: a material for every part, made in nodes from noise, so
# nothing is copied from anywhere. Worn, washed out and dirty, as the owner
# asked: faded cloth everywhere, stains on the tee (fewer where the shop's
# prints go, which cover them), the shorts, socks, shoes and hat grubbiest.
#
# Every mask here works in the part's own space (the rig's, where the soles
# of his feet sit at z = 0 and the rubber's bottom a little below), so the
# same nodes can later be baked to textures for the game.
#
#   Blender -b stage-head.blend -P scripts/character/paint.py -- stage-paint.blend
import math
import sys

import bpy
from mathutils import Vector

out = sys.argv[sys.argv.index('--') + 1]

# Heights in the rig's space (see clothes.py and shoes.py).
Z_HEM, Z_WAIST, Z_SHORTS, Z_SOCK = 0.885, 1.02, 0.585, 0.29
# Where things went in the pose (he stands with his weight on one leg).
rig = bpy.data.objects['Gonzo.rig']
NECK = rig.data.bones['neck_01'].head_local.copy()
CX = NECK.x                                   # the chest's middle line
_eyes = [sum((v.co for v in bpy.data.objects[n].data.vertices), Vector()) / len(bpy.data.objects[n].data.vertices)
         for n in ('Eye.L', 'Eye.R')]
EYE_MID = (_eyes[0] + _eyes[1]) / 2
_hb = rig.data.bones['head']
HEAD_U = (_hb.tail_local - _hb.head_local).normalized()
HEAD_X = (_eyes[0] - _eyes[1])
HEAD_X = (HEAD_X - HEAD_U * HEAD_X.dot(HEAD_U)).normalized()
HEAD_F = HEAD_X.cross(HEAD_U).normalized()


class Nodes:
    """A small helper to wire a material's nodes."""

    def __init__(self, name, colour=None):
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        self.mat = m
        self.nt = m.node_tree
        self.nt.nodes.clear()
        self.out = self.n('ShaderNodeOutputMaterial')
        self.bsdf = self.n('ShaderNodeBsdfPrincipled')
        self.link(self.bsdf.outputs[0], self.out.inputs['Surface'])
        tc = self.n('ShaderNodeTexCoord')
        self.obj = tc.outputs['Object']
        self.normal = tc.outputs['Normal']          # in the object's space
        sep = self.n('ShaderNodeSeparateXYZ')
        self.link(self.obj, sep.inputs[0])
        self.x, self.y, self.z = sep.outputs[0], sep.outputs[1], sep.outputs[2]
        sepn = self.n('ShaderNodeSeparateXYZ')
        self.link(self.normal, sepn.inputs[0])
        self.nx, self.ny, self.nz = sepn.outputs[0], sepn.outputs[1], sepn.outputs[2]
        if colour:
            m.diffuse_color = colour

    def n(self, kind, **props):
        node = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(node, k, v)
        return node

    def link(self, a, b):
        self.nt.links.new(a, b)

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.link(value, socket)
        elif isinstance(value, (tuple, list)) and len(value) == 3 and socket.type == 'RGBA':
            socket.default_value = (*value, 1.0)
        else:
            socket.default_value = value

    def noise(self, scale, detail=3.0, rough=0.55, vec=None, distortion=0.0, w=None):
        node = self.n('ShaderNodeTexNoise')
        if w is not None:
            node.noise_dimensions = '4D'
            node.inputs['W'].default_value = w
        self.put(node.inputs['Vector'], vec if vec is not None else self.obj)
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        node.inputs['Roughness'].default_value = rough
        node.inputs['Distortion'].default_value = distortion
        return node.outputs['Fac']

    def stretched(self, sx, sy, sz):
        node = self.n('ShaderNodeVectorMath', operation='MULTIPLY')
        self.link(self.obj, node.inputs[0])
        node.inputs[1].default_value = (sx, sy, sz)
        return node.outputs[0]

    def wave(self, scale, direction='X', profile='SIN', vec=None, distortion=0.0, detail=0.0):
        node = self.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction=direction, wave_profile=profile)
        self.put(node.inputs['Vector'], vec if vec is not None else self.obj)
        node.inputs['Scale'].default_value = scale
        node.inputs['Distortion'].default_value = distortion
        node.inputs['Detail'].default_value = detail
        return node.outputs['Fac']

    def math(self, op, a, b=0.0, clamp=False):
        node = self.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(node.inputs[0], a)
        self.put(node.inputs[1], b)
        return node.outputs[0]

    def step(self, value, lo, hi):
        """0 below lo, 1 above hi, smooth between (hi < lo flips it)."""
        node = self.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', clamp=True)
        self.put(node.inputs['Value'], value)
        node.inputs['From Min'].default_value = lo
        node.inputs['From Max'].default_value = hi
        return node.outputs['Result']

    def mul(self, *values):
        r = values[0]
        for v in values[1:]:
            r = self.math('MULTIPLY', r, v, clamp=True)
        return r

    def add(self, *values):
        r = values[0]
        for v in values[1:]:
            r = self.math('ADD', r, v, clamp=True)
        return r

    def inv(self, v):
        return self.math('SUBTRACT', 1.0, v, clamp=True)

    def mix(self, a, b, fac, blend='MIX'):
        node = self.n('ShaderNodeMix', data_type='RGBA', blend_type=blend, clamp_result=False)
        self.put(node.inputs[0], fac)
        self.put(node.inputs[6], a)
        self.put(node.inputs[7], b)
        return node.outputs[2]

    def ao(self, distance, inside=False):
        node = self.n('ShaderNodeAmbientOcclusion', samples=8, inside=inside, only_local=False)
        node.inputs['Distance'].default_value = distance
        return node.outputs['AO']

    def radial(self, cx, cy, sx=1.0, sy=1.0):
        """Distance from the vertical line through (cx, cy), scaled per axis."""
        dx = self.math('MULTIPLY', self.math('SUBTRACT', self.x, cx), sx)
        dy = self.math('MULTIPLY', self.math('SUBTRACT', self.y, cy), sy)
        return self.math('SQRT', self.add_raw(self.math('MULTIPLY', dx, dx), self.math('MULTIPLY', dy, dy)))

    def add_raw(self, a, b):
        return self.math('ADD', a, b)

    def attr(self, name):
        node = self.n('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name=name)
        return node.outputs['Fac']

    def along(self, origin, axis, vec=None):
        """How far along axis from origin (a plane's distance)."""
        sub = self.n('ShaderNodeVectorMath', operation='SUBTRACT')
        self.put(sub.inputs[0], vec if vec is not None else self.obj)
        sub.inputs[1].default_value = tuple(origin)
        dot = self.n('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.link(sub.outputs[0], dot.inputs[0])
        dot.inputs[1].default_value = tuple(axis)
        return dot.outputs['Value']

    def combine(self, x, y, z):
        node = self.n('ShaderNodeCombineXYZ')
        for sock, v in zip(node.inputs, (x, y, z)):
            self.put(sock, v)
        return node.outputs[0]

    def undo_hips(self):
        """The point as it was before the hips moved in the pose, so masks laid
        out round the hips (pockets, whiskers) move with them."""
        move = rig.get('pelvis_move')
        if not move:
            return self.obj
        at = Vector(rig['pelvis_from'])
        now = at + Vector(move[:3])
        m = self.n('ShaderNodeMapping', vector_type='TEXTURE')
        self.link(self.obj, m.inputs['Vector'])
        m.inputs['Location'].default_value = tuple(now)
        m.inputs['Rotation'].default_value = (0.0, math.radians(move[3]), 0.0)
        add = self.n('ShaderNodeVectorMath', operation='ADD')
        self.link(m.outputs[0], add.inputs[0])
        add.inputs[1].default_value = tuple(at)
        return add.outputs[0]

    def xyz(self, vec):
        sep = self.n('ShaderNodeSeparateXYZ')
        self.link(vec, sep.inputs[0])
        return sep.outputs[0], sep.outputs[1], sep.outputs[2]

    def bump(self, height, strength=0.2, distance=0.001):
        node = self.n('ShaderNodeBump')
        self.put(node.inputs['Height'], height)
        node.inputs['Strength'].default_value = strength
        node.inputs['Distance'].default_value = distance
        self.link(node.outputs['Normal'], self.bsdf.inputs['Normal'])

    def surface(self, colour, rough=0.8, metal=0.0, **extra):
        self.put(self.bsdf.inputs['Base Color'], colour)
        self.put(self.bsdf.inputs['Roughness'], rough)
        self.put(self.bsdf.inputs['Metallic'], metal)
        for k, v in extra.items():
            self.put(self.bsdf.inputs[k], v)


def assign(obj_names, mat):
    for name in obj_names:
        o = bpy.data.objects.get(name)
        if not o:
            continue
        o.data.materials.clear()
        o.data.materials.append(mat)
        o.color = mat.diffuse_color


DIRT = (0.21, 0.17, 0.12)          # dust and grime
DIRT_DARK = (0.09, 0.07, 0.05)

# ---------- skin: tanned and weathered ----------
s = Nodes('Skin', (0.56, 0.3, 0.17, 1))
blotch = s.step(s.noise(14, 4, 0.6), 0.45, 0.72)
base = s.mix((0.57, 0.31, 0.175), (0.52, 0.24, 0.14), blotch)
base = s.mix(base, (0.42, 0.21, 0.12), s.mul(s.noise(160, 2, 0.5), 0.3))
# A day's stubble on the chin, the jaw and the upper lip (fine, grey-brown).
fu = s.along(EYE_MID, HEAD_U)
fx = s.math('ABSOLUTE', s.along(EYE_MID, HEAD_X))
ff = s.along(EYE_MID, HEAD_F)
jaw = s.mul(s.step(fu, -0.045, -0.06), s.step(fu, -0.135, -0.115), s.step(fx, 0.075, 0.055), s.step(ff, -0.075, -0.05))
base = s.mix(base, (0.25, 0.17, 0.13), s.mul(jaw, s.add(0.55, s.mul(s.noise(300, 2, 0.5), 0.45)), 0.55))
# Sun on the face, neck and forearms: a little darker, redder.
s.surface(base, s.math('ADD', 0.48, s.mul(s.noise(40, 2), 0.18)),
          **{'Subsurface Weight': 0.12, 'Subsurface Radius': (1.0, 0.35, 0.2), 'Subsurface Scale': 0.008})
s.bump(s.noise(420, 3, 0.6), 0.12, 0.0006)
assign(['Gonzo'], s.mat)

eye = Nodes('Eyes', (0.8, 0.78, 0.74, 1))
eye.surface((0.8, 0.77, 0.72), 0.15)
assign(['Eye.L', 'Eye.R'], eye.mat)

# ---------- hair ----------
h = Nodes('Hair', (0.045, 0.038, 0.032, 1))
strands = h.noise(90, 6, 0.7, distortion=1.5)
h.surface(h.mix((0.035, 0.03, 0.026), (0.075, 0.062, 0.05), strands), 0.55)
h.bump(strands, 0.4, 0.001)
assign(['Hair'], h.mat)

# ---------- the tee: washed-out charcoal (the shop's colour goes here) ----------
t = Nodes('Tee', (0.075, 0.075, 0.08, 1))
TEE = (0.07, 0.07, 0.075)
ax = t.math('ABSOLUTE', t.math('SUBTRACT', t.x, CX))        # out from the middle line
# Washed too often: the black gone grey and patchy, in big soft clouds and small mottles.
wash = t.step(t.noise(2.2, 4, 0.62, distortion=0.3), 0.42, 0.8)
cloth = t.mix(TEE, (0.145, 0.142, 0.14), t.mul(wash, 0.85))
cloth = t.mix(cloth, (0.115, 0.112, 0.108), t.mul(t.step(t.noise(12, 5, 0.6), 0.4, 0.75), 0.45))
# Sun-faded on top (the shoulders, the tops of the sleeves): browner.
sun = t.mul(t.step(t.nz, 0.3, 0.85), t.step(t.z, NECK.z - 0.25, NECK.z - 0.13))
cloth = t.mix(cloth, (0.21, 0.185, 0.16), t.mul(sun, 0.5))
# Pilling: fine light specks.
cloth = t.mix(cloth, (0.2, 0.2, 0.2), t.mul(t.step(t.noise(150, 2, 0.5), 0.6, 0.72), 0.2))
# The print areas (chest and back): stains mostly go round them.
print_area = t.mul(t.step(t.z, 0.98, 1.02), t.step(t.z, 1.40, 1.36), t.step(ax, 0.17, 0.14))
spare = t.math('SUBTRACT', 1.0, t.mul(print_area, 0.75), clamp=True)
# Dust and grime low down, on the sleeves and round the collar.
lower = t.step(t.z, 1.02, Z_HEM)
sleeves = t.step(ax, 0.19, 0.25)
collar = t.mul(t.step(t.z, NECK.z - 0.09, NECK.z - 0.05), t.step(t.radial(NECK.x, NECK.y + 0.005), 0.12, 0.09))
where = t.add(t.mul(lower, 0.85), t.mul(sleeves, 0.55), t.mul(collar, 0.8))
blots = t.step(t.noise(9, 6, 0.65, distortion=0.4), 0.5, 0.68)
specks = t.step(t.noise(60, 2, 0.5), 0.62, 0.7)
dirt = t.mul(t.add(t.mul(where, blots), t.mul(specks, 0.3, where)), spare, 0.9)
cloth = t.mix(cloth, (0.17, 0.145, 0.11), dirt)
# Stains: grease and food spots, dark with a brown tide-mark round them.
spot_n = t.noise(14, 2, 0.5, distortion=0.8, w=3.7)
spots = t.mul(t.step(spot_n, 0.695, 0.71), spare)
rim = t.mul(t.math('SUBTRACT', t.step(spot_n, 0.665, 0.68), t.step(spot_n, 0.695, 0.71), clamp=True), spare)
cloth = t.mix(cloth, (0.06, 0.05, 0.04), t.mul(spots, 0.6))
cloth = t.mix(cloth, (0.18, 0.14, 0.1), t.mul(rim, 0.45))
# Dried sweat: pale tide lines under the arms and down the back from the collar.
pits = t.mul(t.step(ax, 0.10, 0.15), t.step(t.z, 1.12, 1.2), t.step(t.z, NECK.z - 0.16, NECK.z - 0.22))
nape = t.mul(t.step(t.ny, 0.2, 0.6), t.step(t.z, NECK.z - 0.18, NECK.z - 0.09))
salt_n = t.noise(7, 3, 0.55, w=1.3)
tide = t.math('SUBTRACT', t.step(salt_n, 0.47, 0.49), t.step(salt_n, 0.51, 0.53), clamp=True)
salt = t.mul(t.add(pits, t.mul(nape, 0.7)), t.add(t.mul(tide, 0.8), t.mul(t.step(salt_n, 0.5, 0.6), 0.3)))
cloth = t.mix(cloth, (0.25, 0.24, 0.215), t.mul(salt, 0.6))
# The hem: rubbed lighter.
hem = t.step(t.z, Z_HEM + 0.02, Z_HEM)
cloth = t.mix(cloth, (0.16, 0.16, 0.16), t.mul(hem, t.noise(30, 2), 0.9))
t.surface(cloth, 0.92, **{'Sheen Weight': 0.25, 'Sheen Roughness': 0.6})
t.bump(t.noise(260, 2, 0.6), 0.15, 0.0005)
assign(['Tee'], t.mat)

# ---------- the shorts: old denim, stone-washed, stained, with rips ----------
d = Nodes('Denim', (0.22, 0.28, 0.36, 1))
DARK, LIGHT, BLEACH = (0.05, 0.072, 0.115), (0.24, 0.29, 0.36), (0.46, 0.5, 0.55)
hips = d.undo_hips()                         # as if he stood straight: pockets, seat, whiskers
hx, hy, hz = d.xyz(hips)
hem_up = d.attr('hem')                       # up the thigh from the hem (each leg its own)
# Faded on the fronts of the thighs and the seat, darker in the creases.
front = d.step(d.ny, -0.1, -0.7)
seat = d.mul(d.step(d.ny, 0.2, 0.7), d.step(hz, 0.72, 0.85))
thigh = d.step(hem_up, 0.0, 0.19)
fade = d.add(d.mul(front, thigh, 0.6), d.mul(seat, 0.5), d.mul(d.noise(5, 3, 0.6), 0.4))
fade = d.mul(fade, d.ao(0.05))
base = d.mix(DARK, LIGHT, fade)
# Stone-washed: big pale patches.
patches = d.step(d.noise(3.2, 4, 0.6, distortion=0.5, w=2.0), 0.52, 0.75)
base = d.mix(base, (0.34, 0.39, 0.45), d.mul(patches, 0.55))
# Twill (in the bump) and the denim's vertical streaks of lighter and darker blue.
twill = d.wave(700, 'DIAGONAL', 'SIN')
streaks = d.noise(1.0, 4, 0.6, vec=d.stretched(60, 60, 5))
base = d.mix(base, d.mix(base, BLEACH, 0.5), d.mul(d.step(streaks, 0.45, 0.75), 0.45))
base = d.mix(base, DARK, d.mul(d.step(streaks, 0.4, 0.2), 0.3))
# Whiskers: pale creases across the front of the hips, rising to the sides.
hax = d.math('ABSOLUTE', d.math('SUBTRACT', hx, CX))
slant = d.combine(hx, hy, d.math('SUBTRACT', hz, d.math('MULTIPLY', hax, 0.45)))
zone = d.mul(front, d.step(hz, 0.74, 0.8), d.step(hz, 0.96, 0.9), d.step(hax, 0.02, 0.05), d.step(hax, 0.17, 0.13))
whisk = d.step(d.wave(24, 'Z', 'SIN', vec=slant, distortion=2.5, detail=1.0), 0.86, 0.99)
breakup = d.step(d.noise(6, 2, 0.5, w=8.3), 0.45, 0.7)          # short, broken creases, not stripes
base = d.mix(base, BLEACH, d.mul(zone, whisk, breakup, 0.4))
# The cut-off hem: frayed white.
hem = d.step(hem_up, 0.016, 0.0)
base = d.mix(base, (0.72, 0.74, 0.76), d.mul(hem, d.step(d.noise(120, 2), 0.35, 0.6), 0.85))
# Back pockets, just under the tee: a pointed bottom, thin tan stitching.
back = d.step(d.ny, 0.15, 0.4)
for cx in (CX + 0.095, CX - 0.095):
    dx = d.math('ABSOLUTE', d.math('SUBTRACT', hx, cx))
    bottom = d.math('ADD', 0.748, d.math('MULTIPLY', dx, 0.33))      # the point in the middle

    def pocket(margin):
        across = d.step(dx, 0.056 - margin, 0.054 - margin)
        above = d.step(d.math('SUBTRACT', hz, bottom), margin, margin + 0.0015)
        return d.mul(across, above, d.step(hz, 0.95, 0.93))
    outer, inner = pocket(0.0), pocket(0.0032)
    line = d.math('SUBTRACT', outer, inner, clamp=True)
    base = d.mix(base, (0.06, 0.085, 0.13), d.mul(inner, back, 0.15))
    base = d.mix(base, (0.5, 0.36, 0.18), d.mul(line, back, 0.55))
    # The pocket's edges worn pale.
    base = d.mix(base, BLEACH, d.mul(line, back, d.noise(40, 2), 0.35))
# Dirt: grease (dark) and dust (brown), more low down and round the rips.
grease = d.step(d.noise(11, 2, 0.5, distortion=0.9, w=5.1), 0.69, 0.72)
base = d.mix(base, (0.025, 0.03, 0.04), d.mul(grease, 0.7))
stains = d.step(d.noise(7, 6, 0.68, distortion=0.5), 0.52, 0.66)
low = d.step(hem_up, 0.165, 0.0)
grime = d.add(d.mul(stains, 0.6), d.mul(low, d.step(d.noise(25, 4), 0.45, 0.6), 0.5))
base = d.mix(base, DIRT, d.mul(grime, 0.7))
base = d.mix(base, DIRT_DARK, d.mul(d.inv(d.ao(0.03)), 0.6))
# The crotch between the legs, facing down, in its own shadow (the room's pink
# floor light would make a bright patch of it). Not his seat, seen from behind.
crotch = d.mul(d.step(d.nz, -0.1, -0.55), d.step(d.z, 0.72, 0.78), d.step(d.radial(CX, 0, 1, 0), 0.09, 0.05),
               d.step(d.ny, 0.6, 0.3))
base = d.mix(base, (0.03, 0.035, 0.05), d.mul(crotch, 0.75))
d.surface(base, 0.9)
d.bump(d.add(d.mul(twill, 0.5), d.mul(d.noise(200, 3), 0.5)), 0.25, 0.0006)
assign(['Shorts'], d.mat)

th = Nodes('Denim threads', (0.82, 0.82, 0.78, 1))
th.surface(th.mix((0.85, 0.85, 0.8), (0.55, 0.6, 0.66), th.noise(300)), 0.9)
assign(['Shorts.threads'], th.mat)

# ---------- socks: once white ----------
k = Nodes('Socks', (0.85, 0.83, 0.76, 1))
base = k.mix((0.89, 0.87, 0.8), (0.79, 0.76, 0.68), k.noise(12, 3))
# Washed with the darks: greyish clouds.
base = k.mix(base, (0.68, 0.67, 0.63), k.mul(k.step(k.noise(4, 3, 0.6, w=0.7), 0.5, 0.75), 0.35))
rib = k.mul(k.step(k.attr('top'), 0.04, 0.033), k.wave(180, 'X', 'SIN'))
base = k.mix(base, (0.66, 0.63, 0.56), k.mul(rib, 0.45))
grey = k.step(k.z, 0.15, 0.06)
base = k.mix(base, (0.56, 0.51, 0.42), k.mul(grey, k.add(0.4, k.noise(9, 4)), 0.65))
base = k.mix(base, DIRT, k.mul(k.step(k.noise(8, 6, 0.65), 0.55, 0.68), 0.55))
base = k.mix(base, (0.35, 0.3, 0.24), k.mul(k.inv(k.ao(0.03)), 0.7))
k.surface(base, 0.95, **{'Sheen Weight': 0.4})
k.bump(k.add(k.mul(rib, 0.6), k.mul(k.noise(300, 2), 0.4)), 0.3, 0.0008)
assign(['Socks', 'Socks.full'], k.mat)

# ---------- the shoes: black canvas, white rubber, all of it dusty ----------
SOLE_Z = -rig.location.z   # the rubber's bottom, in the rig's space (shoes.py stood him on it)
c = Nodes('Shoe canvas', (0.025, 0.025, 0.028, 1))
weave = c.mul(c.wave(900, 'X', 'TRI'), c.wave(900, 'Z', 'TRI'))
base = c.mix((0.03, 0.03, 0.034), (0.07, 0.068, 0.068), c.add(c.mul(weave, 0.5), c.mul(c.noise(6, 3), 0.5)))
base = c.mix(base, (0.1, 0.095, 0.09), c.mul(c.step(c.noise(3, 3, 0.6, w=4.2), 0.5, 0.8), 0.6))
dust = c.add(c.mul(c.step(c.z, SOLE_Z + 0.05, SOLE_Z + 0.015), 0.6), c.mul(c.step(c.noise(14, 5, 0.65), 0.55, 0.65), 0.45))
base = c.mix(base, (0.2, 0.17, 0.14), c.mul(dust, c.noise(40, 3), 0.55))
scuffs = c.step(c.noise(30, 6, 0.7, distortion=0.8), 0.64, 0.7)
base = c.mix(base, (0.28, 0.26, 0.23), c.mul(scuffs, 0.4))
c.surface(base, 0.85)
c.bump(c.add(c.mul(weave, 0.7), c.mul(scuffs, 0.3)), 0.3, 0.0005)
assign(['Shoe.L', 'Shoe.R'], c.mat)

r = Nodes('Shoe rubber', (0.8, 0.77, 0.68, 1))
base = r.mix((0.86, 0.83, 0.74), (0.74, 0.67, 0.5), r.step(r.noise(5, 3), 0.35, 0.75))
grime = r.add(r.mul(r.step(r.z, SOLE_Z + 0.007, SOLE_Z + 0.001), 0.9), r.mul(r.step(r.noise(18, 6, 0.65), 0.52, 0.64), 0.5))
base = r.mix(base, (0.4, 0.34, 0.25), r.mul(grime, r.add(0.3, r.noise(35, 3)), 0.8))
base = r.mix(base, (0.2, 0.17, 0.13), r.mul(r.inv(r.ao(0.02)), 0.6))
r.surface(base, 0.75)
r.bump(r.noise(150, 4, 0.6), 0.2, 0.0006)
assign(['Shoe.L.sole', 'Shoe.R.sole'], r.mat)

st = Nodes('Shoe stripe', (0.85, 0.82, 0.75, 1))
base = st.mix((0.88, 0.85, 0.77), (0.6, 0.55, 0.45), st.mul(st.step(st.noise(20, 5, 0.6), 0.45, 0.65), 0.8))
st.surface(base, 0.6)
assign(['Shoe.L.stripe', 'Shoe.R.stripe'], st.mat)

la = Nodes('Shoe laces', (0.82, 0.79, 0.7, 1))
la.surface(la.mix((0.84, 0.81, 0.73), (0.5, 0.46, 0.38), la.mul(la.noise(60, 4), 0.8)), 0.9)
assign(['Shoe.L.laces', 'Shoe.R.laces'], la.mat)

# ---------- the hat: cream canvas, sweat-stained and grubby ----------
ht = Nodes('Hat canvas', (0.8, 0.75, 0.62, 1))
_hat = bpy.data.objects['Hat']
_hc = Vector(_hat['band_centre'])
_rx = max(abs(v.co.x - _hc.x) for v in _hat.data.vertices)
_ry = max(abs(v.co.y - _hc.y) for v in _hat.data.vertices)
base = ht.mix((0.86, 0.81, 0.69), (0.74, 0.69, 0.56), ht.noise(6, 3))
blots = ht.step(ht.noise(5, 6, 0.65, distortion=0.4), 0.52, 0.66)
base = ht.mix(base, (0.6, 0.53, 0.38), ht.mul(blots, 0.45))
# A sweat stain round the band, and the brim's edge rubbed dark.
_bz = _hc.z
band = ht.mul(ht.step(ht.z, _bz - 0.012, _bz + 0.002), ht.step(ht.z, _bz + 0.055, _bz + 0.035))
base = ht.mix(base, (0.58, 0.47, 0.3), ht.mul(band, ht.add(0.35, ht.noise(16, 4)), 0.75))
edge = ht.step(ht.radial(_hc.x, _hc.y, 1.0, _rx / _ry), _rx - 0.022, _rx - 0.004)
base = ht.mix(base, (0.42, 0.37, 0.28), ht.mul(edge, ht.noise(25, 4), 1.0))
base = ht.mix(base, (0.3, 0.26, 0.2), ht.mul(ht.inv(ht.ao(0.04)), 0.5))
ht.surface(base, 0.92)
ht.bump(ht.add(ht.mul(ht.wave(500, 'Z', 'TRI'), 0.5), ht.mul(ht.noise(220, 3), 0.5)), 0.25, 0.0006)
assign(['Hat'], ht.mat)

# ---------- the glasses ----------
g = Nodes('Glasses gold', (0.83, 0.66, 0.36, 1))
g.surface(g.mix((0.86, 0.68, 0.38), (0.5, 0.4, 0.25), g.mul(g.noise(80, 3), 0.5)), 0.28, 1.0)
assign(['Glasses'], g.mat)
ln = Nodes('Glasses lens', (0.03, 0.045, 0.04, 1))
ln.surface((0.015, 0.025, 0.02), 0.06, **{'Coat Weight': 0.6})
assign(['Glasses.lenses'], ln.mat)

bpy.ops.wm.save_as_mainfile(filepath=out)
print('PAINT DONE', len(bpy.data.materials))
