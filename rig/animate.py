"""Keyframe IcarusRig with the website's flight and fall.

Run inside Blender on a scene that holds IcarusRig (Scripting tab > open > run).
The numbers mirror src/timeline.js, src/rig.js and placeFigure() in src/main.js.
"""
import math
import bpy
from mathutils import Quaternion, Vector

SECONDS_PER_CHAPTER = 3.0
STEP = 2  # keyframe every n frames

# stops: hero, dream, ascent, sun, fracture, fall, silence, end
KEYS = {
    'drop':  [0, 0, .03, .07, 0, -.08, -.32, -1.15],
    'tip':   [0, 0, 0, -.12, 0, -.75, -1.15, -1.35],
    'spin':  [0, 0, 0, .2, -.25, .55, 1, 1.5],
    'roll':  [0, 0, 0, 0, .08, .35, .6, .8],
    'flap':  [0, -9, 9, 13, -4, -24, -32, -34],
    'sweep': [0, 6, -4, -6, 8, 10, 14, 14],
    'arms':  [0, -7, 0, 7, -4, -22, -30, -32],
    'head':  [0, 6, 0, -4, 4, 14, 20, 22],
    'limp':  [0, 0, 0, 0, .3, 1, 1, 1],
}

# the website's X, Y (up), Z (front) expressed in Blender's axes
X, Y, Z = Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, -1, 0))


def sample(t):
    i = min(6, int(t))
    f = min(1.0, max(0.0, t - i))
    f = f * f * (3 - 2 * f)
    return {k: v[i] + (v[i + 1] - v[i]) * f for k, v in KEYS.items()}


def turn(*turns):
    q = Quaternion()
    for axis, deg in turns:
        q = Quaternion(axis, math.radians(deg)) @ q
    return q


def poses(s, time):
    life = 1 - s['limp'] * 0.6

    def beat(lag):
        return math.sin(time * 1.15 - lag) * life

    out = {}
    for side, x in (('L', 1), ('R', -1)):
        loose = s['limp'] * (1.15 if side == 'L' else 0.85)
        out[f'wing_root.{side}'] = turn((Z, x * (s['flap'] * .5 + beat(0) * 3)), (Y, x * (s['sweep'] * .5 + beat(.4) * 2)))
        out[f'wing_mid.{side}'] = turn((Z, x * (s['flap'] * .35 + beat(.7) * 3 - loose * 5)), (Y, x * s['sweep'] * .3))
        out[f'wing_tip.{side}'] = turn((Z, x * (s['flap'] * .25 + beat(1.4) * 4 - loose * 7)), (Y, x * s['sweep'] * .2))
        out[f'wing_primaries.{side}'] = turn((Z, x * (beat(1.9) * 2 - loose * 5)))
        out[f'upper_arm.{side}'] = turn((Z, x * (s['arms'] * .65 + beat(.5))))
        out[f'forearm.{side}'] = turn((Z, x * s['arms'] * .35), (X, -loose * 8))
        out[f'hand.{side}'] = turn((Z, x * (beat(1) * 2 - loose * 8)))
    out['chest'] = turn((X, -s['head'] * .2 + beat(.2) * .8))
    out['neck'] = turn((X, -s['head'] * .35))
    out['head'] = turn((X, -s['head'] * .5))
    out['thigh.L'] = turn((X, -s['limp'] * 14))
    out['shin.L'] = turn((X, s['limp'] * 16 + beat(1)))
    out['thigh.R'] = turn((X, -s['limp'] * 6))
    out['shin.R'] = turn((X, s['limp'] * 9))
    wind = 1 + s['limp'] * 2
    for i, name in enumerate(('cloth_01', 'cloth_02', 'cloth_03')):
        out[name] = turn((Z, -s['limp'] * 9 + math.sin(time * 2.1 * wind - i * 1.1) * (1.5 + i)),
                         (Y, math.sin(time * 1.6 * wind - i) * 2))
    return out


def animate():
    scene = bpy.context.scene
    rig = scene.objects['IcarusRig']
    fps = scene.render.fps / scene.render.fps_base
    per_chapter = round(SECONDS_PER_CHAPTER * fps)
    end = 1 + per_chapter * 7

    rig.animation_data_clear()
    rig.rotation_mode = 'QUATERNION'
    previous = {}

    def continuous(name, q):
        if name in previous:
            q.make_compatible(previous[name])
        previous[name] = q
        return q

    for frame in sorted(set(range(1, end + 1, STEP)) | {end}):
        time = (frame - 1) / fps
        s = sample((frame - 1) / per_chapter)
        rig.location.z = s['drop'] + math.sin(time * .8) * .008
        body = (Quaternion(X, s['tip']) @ Quaternion(Y, s['spin']) @ Quaternion(Z, s['roll']))
        rig.rotation_quaternion = continuous('body', body)
        rig.keyframe_insert('location', frame=frame)
        rig.keyframe_insert('rotation_quaternion', frame=frame)
        for name, q in poses(s, time).items():
            bone = rig.pose.bones.get(name)
            if bone is None:
                continue
            rest = bone.bone.matrix_local.to_quaternion()
            bone.rotation_mode = 'QUATERNION'
            bone.rotation_quaternion = continuous(name, rest.inverted() @ q @ rest)
            bone.keyframe_insert('rotation_quaternion', frame=frame)

    scene.frame_start, scene.frame_end = 1, end
    scene.frame_set(1)
    print(f'Icarus animated: frames 1-{end} at {fps:g} fps')


animate()
