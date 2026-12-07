"""Add the website's camera moves to the scene as IcarusCamera.

Run inside Blender. Leaves other cameras and the rig animation alone.
The numbers mirror src/timeline.js and the camera code in src/main.js
(without the opening reveal that plays when you enter the site).
"""
import math
import bpy
from mathutils import Vector

SECONDS_PER_CHAPTER = 3.0  # keep equal to animate.py
STEP = 2

# stops: hero, dream, ascent, sun, fracture, fall, silence, end (website axes, Y up)
EYE = [(0, -.21, 2.95), (.28, .2, .72), (.85, .34, -1.15), (-.35, -.45, 1.55),
       (.8, .38, .82), (.35, 1.15, 1.35), (0, .2, 2.9), (0, .1, 3.4)]
LOOK = [(0, -.31, 0), (0, .24, 0), (.08, .16, -.05), (0, .08, 0),
        (.2, .2, -.08), (0, -.03, 0), (0, -.1, 0), (0, -.1, 0)]
SHIFT = [0, -.17, .17, -.15, .14, -.15, .14, 0]  # + puts the figure left of centre


def blender(v):
    return Vector((v[0], -v[2], v[1]))


ORBIT = {1, 2}  # Dream > Ascent > Sun swing around the figure, as in src/timeline.js


def orbit(i, f, look):
    """Camera position interpolated by angle, distance and height around the target."""
    a = blender(EYE[i]) - blender(LOOK[i])
    b = blender(EYE[i + 1]) - blender(LOOK[i + 1])
    start = math.atan2(a.x, -a.y)
    turn = math.atan2(b.x, -b.y) - start
    angle = start + math.atan2(math.sin(turn), math.cos(turn)) * f  # short way round
    radius = math.hypot(a.x, a.y) * (1 - f) + math.hypot(b.x, b.y) * f
    return look + Vector((math.sin(angle) * radius, -math.cos(angle) * radius, a.z + (b.z - a.z) * f))


def add_camera():
    scene = bpy.context.scene
    render = scene.render
    fps = render.fps / render.fps_base
    per_chapter = round(SECONDS_PER_CHAPTER * fps)
    end = 1 + per_chapter * 7
    aspect = (render.resolution_x * render.pixel_aspect_x) / (render.resolution_y * render.pixel_aspect_y)
    back = max(1.0, 1.1 / aspect)

    cam = scene.objects.get('IcarusCamera')
    if cam is None:
        cam = bpy.data.objects.new('IcarusCamera', bpy.data.cameras.new('IcarusCamera'))
        scene.collection.objects.link(cam)
    data = cam.data
    data.sensor_fit = 'VERTICAL'
    data.angle_y = math.radians(35)
    data.clip_start = 0.02
    cam.animation_data_clear()
    data.animation_data_clear()
    cam.rotation_mode = 'QUATERNION'

    previous = None
    for frame in sorted(set(range(1, end + 1, STEP)) | {end}):
        t = (frame - 1) / per_chapter
        i = min(6, int(t))
        f = min(1.0, max(0.0, t - i))
        f = f * f * (3 - 2 * f)
        eye = blender(EYE[i]).lerp(blender(EYE[i + 1]), f)
        look = blender(LOOK[i]).lerp(blender(LOOK[i + 1]), f)
        if i in ORBIT:
            eye = orbit(i, f, look)
        cam.location = look + (eye - look) * back
        q = (look - eye).to_track_quat('-Z', 'Y')
        if previous:
            q.make_compatible(previous)
        previous = cam.rotation_quaternion = q
        # shift_x is measured in image heights when the sensor fit is vertical
        data.shift_x = (SHIFT[i] + (SHIFT[i + 1] - SHIFT[i]) * f) * aspect
        cam.keyframe_insert('location', frame=frame)
        cam.keyframe_insert('rotation_quaternion', frame=frame)
        data.keyframe_insert('shift_x', frame=frame)

    scene.camera = cam
    scene.frame_start, scene.frame_end = 1, end
    scene.frame_set(1)
    # show the 3D viewports through the new camera
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.region_3d.view_perspective = 'CAMERA'
    print(f'IcarusCamera animated: frames 1-{end}')


add_camera()
