"""Rig the Tripo Icarus sculpture. Run: Blender -b --python rig.py -- in.glb out.glb out.blend"""
import bpy, bmesh, sys, heapq, math
from mathutils import Vector as V

src, out_glb, out_blend = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
mw = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = mw
for o in list(bpy.data.objects):
    if o != mesh: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = mesh; mesh.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ---- skeleton (Blender space: Z up, front = -Y, character's left = +X) ----
bones = {}   # name: (head, tail, parent, part, radius)
def chain(part, parent, names, pts, radii):
    for i, n in enumerate(names):
        bones[n] = (V(pts[i]), V(pts[i+1]), parent, part, radii[i]); parent = n

chain('torso', None, ['hips','spine','chest','neck','head'],
      [(.012,-.10,-.02),(.01,-.08,.055),(.006,-.045,.125),(0,.005,.20),(0,.015,.245),(0,.04,.33)],
      [.085,.075,.085,.032,.065])
for s, x in (('L',1),('R',-1)):
    chain('arm'+s, 'chest', [f'upper_arm.{s}',f'forearm.{s}',f'hand.{s}'],
          [(.085*x,.012,.188),(.188*x,.037,.228),(.272*x,.072,.29),(.34*x,.078,.33)], [.038,.027,.032])
    chain('wing'+s, 'chest', [f'wing_root.{s}',f'wing_mid.{s}',f'wing_tip.{s}'],
          [(.035*x,.055,.13),(.145*x,.14,.275),(.26*x,.19,.34),(.42*x,.26,.44)], [.03,.05,.06])
    chain('wing'+s, f'wing_mid.{s}', [f'wing_primaries.{s}'], [(.19*x,.15,.23),(.38*x,.17,.14)], [.07])
chain('legR','hips',['thigh.R','shin.R','foot.R'],
      [(-.032,-.11,-.025),(-.022,-.205,-.18),(-.098,-.225,-.415),(-.112,-.265,-.49)], [.052,.036,.03])
chain('legL','hips',['thigh.L','shin.L','foot.L'],
      [(.046,-.095,-.025),(.012,-.135,-.175),(-.10,-.055,-.41),(-.125,-.065,-.485)], [.052,.036,.03])
chain('cloth','hips',['cloth_01','cloth_02','cloth_03'],
      [(-.07,-.12,-.03),(-.14,-.14,-.12),(-.165,-.115,-.225),(-.155,-.12,-.34)], [.03,.045,.04])

def seg_d(p, a, b):
    ab = b-a; t = max(0, min(1, (p-a).dot(ab)/ab.length_squared)); return (p-a-ab*t).length

# ---- weld by position (UV seams split vertices) ----
verts = mesh.data.vertices
key = {}; rep = []
for v in verts:
    rep.append(key.setdefault(tuple(round(c,5) for c in v.co), len(key)))
N = len(key); pos = [None]*N
for i, v in enumerate(verts): pos[rep[i]] = v.co.copy()
adj = [set() for _ in range(N)]
for e in mesh.data.edges:
    a, b = rep[e.vertices[0]], rep[e.vertices[1]]
    if a != b: adj[a].add(b); adj[b].add(a)

# ---- split into body parts: confident seeds, then grow along the surface ----
arm_segs = [(b[0],b[1]) for b in bones.values() if b[3].startswith('arm')]
head_c = V((0,.035,.28))
def allowed(l, p):
    if not l.startswith('arm') or abs(p.x) < .13: return True
    segs = [(b[0],b[1],b[4]) for b in bones.values() if b[3] == l]
    if min(seg_d(p,a,b)/r for a,b,r in segs) > 1.5: return False
    return not (p.y > segs_y(p.x) + .04)

def segs_y(x):   # depth of the arm axis at this x
    return .012 + (.078-.012)*max(0,min(1,(abs(x)-.085)/(.34-.085)))

def seed(p):
    ax = abs(p.x); s = 'L' if p.x > 0 else 'R'
    arm_d = min(seg_d(p,a,b) for a,b in arm_segs)
    # wings: the sheet behind the figure
    if ax > .12 and p.z > .05 and p.y > .095 and arm_d > .05: return 'wing'+s
    if ax > .17 and p.y > .12: return 'wing'+s
    if p.x < -.125 and -.36 < p.z < -.09: return 'cloth'
    if (p-head_c).length < .062 and p.y < .085: return 'torso'
    best = None
    for n,(a,b,par,part,r) in bones.items():
        if part.startswith('wing') or part == 'cloth': continue
        if part.startswith('arm') and ax < .115: continue
        if part.startswith('leg') and p.z > -.11: continue
        d = seg_d(p,a,b)/r
        if part.startswith('arm') and not allowed(part, p): continue
        if d < 1.0 and (best is None or d < best[0]): best = (d, part)
    return best and best[1]

label = [None]*N; dist = [math.inf]*N; heap = []
for i,p in enumerate(pos):
    s = seed(p)
    if s: dist[i] = 0; label[i] = s; heap.append((0,i,s))
heapq.heapify(heap)
while heap:
    d,i,l = heapq.heappop(heap)
    if d > dist[i]: continue
    for j in adj[i]:
        if not allowed(l, pos[j]): continue
        nd = d + (pos[i]-pos[j]).length
        if nd < dist[j]: dist[j] = nd; label[j] = l; heapq.heappush(heap,(nd,j,l))

# ---- weights inside each part, then smooth across the seams ----
names = list(bones); idx = {n:i for i,n in enumerate(names)}
W = []
for i,p in enumerate(pos):
    part = label[i] or ('wing' + ('L' if p.x > 0 else 'R') if abs(p.x) > .12 and p.z > .05 else 'torso')
    sc = {}
    for n,(a,b,par,pt,r) in bones.items():
        if pt == part:
            sc[idx[n]] = 1.0/((seg_d(p,a,b)/r)**6 + 1e-4)
    t = sum(sc.values())
    W.append({k:v/t for k,v in sc.items()})

def smooth(W, iters):
    for _ in range(iters):
        new = []
        for i in range(N):
            if not adj[i]: new.append(W[i]); continue
            acc = {k:v*.4 for k,v in W[i].items()}
            f = .6/len(adj[i])
            for j in adj[i]:
                for k,v in W[j].items(): acc[k] = acc.get(k,0)+v*f
            top = sorted(acc.items(), key=lambda kv:-kv[1])[:4]
            t = sum(v for _,v in top)
            new.append({k:v/t for k,v in top if v/t > .004})
        W = new
    return W
W = smooth(W, 30)

# ---- armature ----
arm = bpy.data.armatures.new('IcarusRig'); rig = bpy.data.objects.new('IcarusRig', arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for n,(a,b,par,part,r) in bones.items():
    eb = arm.edit_bones.new(n); eb.head = a; eb.tail = b
    if par: eb.parent = arm.edit_bones[par]
bpy.ops.object.mode_set(mode='OBJECT')
mesh.name = 'Icarus'; mesh.vertex_groups.clear()
groups = [mesh.vertex_groups.new(name=n) for n in names]
for i in range(len(verts)):
    for k,v in W[rep[i]].items(): groups[k].add([i], v, 'REPLACE')
mesh.parent = rig
mesh.modifiers.new('Armature','ARMATURE').object = rig

from collections import Counter
print('PARTS', Counter(label))
for img in bpy.data.images:
    if img.size[0] > 2048: img.scale(2048,2048); img.pack()
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
# light copy on the same bones, used only for the wireframe look
wire = mesh.copy(); wire.data = mesh.data.copy(); wire.name = wire.data.name = 'IcarusWire'
bpy.context.scene.collection.objects.link(wire)
wire.data.materials.clear(); wire.modifiers.clear()
bm = bmesh.new(); bm.from_mesh(wire.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(wire.data); bm.free()
bpy.ops.object.select_all(action='DESELECT'); wire.select_set(True); bpy.context.view_layer.objects.active = wire
dec = wire.modifiers.new('decimate', 'DECIMATE'); dec.ratio = 22000 / len(wire.data.polygons)
bpy.ops.object.modifier_apply(modifier='decimate')
# flat feathers come out as a few huge triangles: split every long edge so the lines stay even
bm = bmesh.new(); bm.from_mesh(wire.data)
for _ in range(2):
    long_edges = [e for e in bm.edges if e.calc_length() > .017]
    bmesh.ops.subdivide_edges(bm, edges=long_edges, cuts=1)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(wire.data); bm.free()
wire.modifiers.new('Armature', 'ARMATURE').object = rig
print('WIRE', len(wire.data.polygons))
bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', export_yup=True,
    export_image_format='JPEG', export_jpeg_quality=88,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14)

bpy.data.objects.remove(wire)
# uncompressed copy for Cinema 4D and other editors (many can't read Draco)
bpy.ops.export_scene.gltf(filepath=out_blend.replace('.blend', '.glb'), export_format='GLB', export_yup=True)
