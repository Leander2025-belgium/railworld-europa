# RailWorld Europe 10.0 – reizigers: eigen lichaamsdelen in Blender (CC0, eigen werk), zelfde draaipunten als
# src/passengers/people.js (instancing + loop-/zitanimatie blijven ongewijzigd).
# blender -b --factory-startup -P tools/blender/people100.py -- <uit.glb> [--preview uit.png]
# Spelstelsel: x = links/rechts, y = omhoog, z = voorkant (+z). Blender is z-omhoog: (x, y, z)_spel -> (x, -z, y)_blender.
# Maten: volwassene ~1,75 m (people.js schaalt per persoon). Draaipunten:
#   torso: taille (y 0 .. 0,62)  head: midden hoofd  hair: midden hoofd  leg/shin: heup (0 .. -0,86)  arm: schouder (0 .. -0,62)
#   hand: schouder (zelfde matrix als de arm; hand op -0,62 .. -0,80)  shoe: heup (zool op -0,86 .. -0,93)
import bpy, bmesh, math, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
PI = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene

def to_b(p): return (p[0], -p[2], p[1])

def loft(rings, n=16, cap0=True, cap1=True):
    """rings: [(y, rx, zf, zb, zc)] – ellips-achtige doorsnede: halve breedte rx, voorkant zf, achterkant zb, centrum zc.
    Superellips (e) maakt schouders/heupen voller dan een cilinder."""
    v = []; f = []
    for (y, rx, zf, zb, zc, *e) in rings:
        ex = e[0] if e else 2.4
        for i in range(n):
            a = 2 * PI * i / n; c, s = math.cos(a), math.sin(a)
            x = rx * math.copysign(abs(c) ** (2 / ex), c); zz = (zf if s > 0 else zb) * math.copysign(abs(s) ** (2 / ex), s)
            v.append((x, y, zc + zz))
    R = len(rings)
    for r in range(R - 1):
        for i in range(n): f.append((r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i))
    if cap0: v.append((0, rings[0][0], rings[0][4])); c0 = len(v) - 1; f += [(c0, (i + 1) % n, i) for i in range(n)]
    if cap1: v.append((0, rings[-1][0], rings[-1][4])); c1 = len(v) - 1; f += [(c1, (R - 1) * n + i, (R - 1) * n + (i + 1) % n) for i in range(n)]
    return v, f

def obj(name, parts, smooth=True, colors=None):
    """parts: [(v, f, kleur)] samengevoegd tot één mesh met vertexkleur (instance-kleur vermenigvuldigt: wit = volle kleur)."""
    V = []; F = []; C = []
    for v, f, c in parts:
        o = len(V); V += v; F += [tuple(i + o for i in ff) for ff in f]; C += [c] * len(f)
    me = bpy.data.meshes.new(name); me.from_pydata([to_b(p) for p in V], [], F); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()  # normalen naar buiten
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly, c in zip(me.polygons, C):
        for li in poly.loop_indices: ca.data[li].color = (*c, 1)
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob)
    m = bpy.data.materials.new(name + '_m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    vc = m.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.8; me.materials.append(m)
    return ob

W = (1, 1, 1); SH = (0.78, 0.78, 0.78); DK = (0.25, 0.25, 0.25)

def sphere(c, r, n=10, m=7, sx=1, sy=1, sz=1):
    v = []; f = []
    for j in range(1, m):
        t = PI * j / m
        for i in range(n): a = 2 * PI * i / n; v.append((c[0] + r * sx * math.sin(t) * math.cos(a), c[1] + r * sy * math.cos(t), c[2] + r * sz * math.sin(t) * math.sin(a)))
    v.append((c[0], c[1] + r * sy, c[2])); v.append((c[0], c[1] - r * sy, c[2])); top, bot = len(v) - 2, len(v) - 1
    for j in range(m - 2):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f += [(top, (i + 1) % n, i) for i in range(n)]; L = (m - 2) * n; f += [(bot, L + i, L + (i + 1) % n) for i in range(n)]
    return v, f

# ---------------------------------------------------------------- torso (taille 0 → nek 0,62): heup, taille, borst, schouders, kraag
torso = loft([(0.00, 0.165, 0.10, 0.11, 0.0, 2.6), (0.10, 0.155, 0.095, 0.10, 0.0, 2.6), (0.22, 0.160, 0.105, 0.095, 0.005, 2.8),
              (0.36, 0.180, 0.115, 0.10, 0.01, 3.0), (0.47, 0.205, 0.105, 0.095, 0.0, 3.4), (0.54, 0.215, 0.085, 0.085, -0.005, 3.6),
              (0.585, 0.20, 0.075, 0.078, -0.01, 3.2), (0.61, 0.15, 0.065, 0.068, -0.01, 2.6), (0.622, 0.08, 0.058, 0.058, -0.01, 2.2)], n=20)
collar = loft([(0.60, 0.07, 0.062, 0.065, -0.008), (0.64, 0.058, 0.052, 0.056, -0.01)], n=14, cap0=False)  # hemd-/jaskraag
neck = loft([(0.60 - 0.76, 0.052, 0.05, 0.05, -0.012), (0.70 - 0.76, 0.048, 0.046, 0.048, -0.014)], n=12, cap0=False, cap1=False)
belt = loft([(0.005, 0.168, 0.103, 0.113, 0.0, 2.6), (0.045, 0.166, 0.102, 0.112, 0.0, 2.6)], n=20, cap0=False, cap1=False)
obj('torso', [(*torso, W), (*collar, SH), (*belt, DK)])

# ---------------------------------------------------------------- hoofd: schedel, kaak/kin, neus, oren, ogen en wenkbrauwen (donkere vertexkleur)
hv, hf = [], []
skull = loft([(-0.125, 0.035, 0.03, 0.03, 0.02), (-0.115, 0.058, 0.055, 0.045, 0.012), (-0.085, 0.072, 0.082, 0.07, 0.008), (-0.04, 0.08, 0.098, 0.088, 0.0),
              (0.0, 0.088, 0.104, 0.098, -0.004), (0.045, 0.092, 0.103, 0.104, -0.008), (0.085, 0.086, 0.09, 0.098, -0.01), (0.115, 0.066, 0.065, 0.075, -0.012),
              (0.135, 0.035, 0.035, 0.04, -0.012)], n=22)
nose = loft([(-0.03, 0.016, 0.022, 0.0, 0.098), (-0.005, 0.011, 0.016, 0.0, 0.103), (0.025, 0.007, 0.006, 0.0, 0.104)], n=8, cap1=True)
earL = sphere((0.088, 0.0, -0.01), 0.028, 8, 5, 0.35, 1.2, 0.8); earR = sphere((-0.088, 0.0, -0.01), 0.028, 8, 5, 0.35, 1.2, 0.8)
eyeL = sphere((0.034, 0.018, 0.093), 0.011, 8, 5, 1.2, 0.7, 0.45); eyeR = sphere((-0.034, 0.018, 0.093), 0.011, 8, 5, 1.2, 0.7, 0.45)
browL = sphere((0.036, 0.040, 0.094), 0.016, 6, 4, 1.4, 0.3, 0.4); browR = sphere((-0.036, 0.040, 0.094), 0.016, 6, 4, 1.4, 0.3, 0.4)
mouth = sphere((0.0, -0.058, 0.090), 0.016, 8, 4, 1.4, 0.22, 0.35)
obj('head', [(*neck, W), (*skull, W), (*nose, W), (*earL, SH), (*earR, SH), (*eyeL, (0.08, 0.07, 0.07)), (*eyeR, (0.08, 0.07, 0.07)),
             (*browL, (0.35, 0.3, 0.28)), (*browR, (0.35, 0.3, 0.28)), (*mouth, (0.62, 0.42, 0.40))])

# ---------------------------------------------------------------- haar: kap met pony en achterhoofd (iets groter dan de schedel)
hair = loft([(-0.04, 0.084, 0.0, 0.10, -0.02, 2.2), (0.0, 0.094, 0.06, 0.107, -0.012, 2.4), (0.035, 0.099, 0.106, 0.112, -0.008, 2.4),
             (0.07, 0.095, 0.108, 0.108, -0.01, 2.3), (0.105, 0.08, 0.088, 0.09, -0.012, 2.2), (0.13, 0.055, 0.058, 0.062, -0.012), (0.148, 0.02, 0.02, 0.024, -0.012)], n=22, cap0=False)
obj('hair', [(*hair, W)])

# ---------------------------------------------------------------- been (heup 0 → enkel -0,86): dij, knie, kuit, enkel
leg = loft([(0.0, 0.082, 0.08, 0.082, 0.0), (-0.12, 0.076, 0.078, 0.075, 0.005), (-0.30, 0.064, 0.066, 0.06, 0.006), (-0.43, 0.052, 0.054, 0.052, 0.006),
            (-0.56, 0.054, 0.052, 0.062, -0.002), (-0.70, 0.044, 0.044, 0.046, 0.0), (-0.84, 0.034, 0.036, 0.036, 0.0), (-0.86, 0.033, 0.035, 0.035, 0.0)], n=12)
obj('leg', [(*leg, W)])

# ---------------------------------------------------------------- arm (schouder 0 → pols -0,62): mouw met boord
arm = loft([(0.02, 0.056, 0.058, 0.058, 0.0), (-0.06, 0.064, 0.056, 0.056, 0.0), (-0.28, 0.046, 0.048, 0.046, 0.004), (-0.33, 0.044, 0.046, 0.044, 0.008),
            (-0.55, 0.037, 0.04, 0.036, 0.012), (-0.60, 0.040, 0.043, 0.039, 0.012), (-0.62, 0.036, 0.039, 0.035, 0.012)], n=10)
obj('arm', [(*arm, W)])

# ---------------------------------------------------------------- hand (pols -0,62 → vingertoppen -0,80), duim naar voren
palm = loft([(-0.615, 0.028, 0.022, 0.02, 0.012), (-0.66, 0.038, 0.017, 0.016, 0.014), (-0.71, 0.039, 0.014, 0.014, 0.016), (-0.75, 0.032, 0.012, 0.012, 0.018),
             (-0.79, 0.022, 0.01, 0.01, 0.02), (-0.80, 0.012, 0.006, 0.006, 0.02)], n=10)
thumb = loft([(-0.64, 0.012, 0.012, 0.012, 0.034), (-0.69, 0.010, 0.010, 0.010, 0.044), (-0.715, 0.008, 0.008, 0.008, 0.046)], n=6)
obj('hand', [(*palm, W), (*thumb, W)])

# ---------------------------------------------------------------- schoen (zool -0,93, neus naar voren)
shoe = loft([(-0.93, 0.05, 0.16, 0.055, 0.04, 3.0), (-0.905, 0.052, 0.165, 0.058, 0.04, 3.0), (-0.88, 0.046, 0.15, 0.055, 0.03, 2.6), (-0.855, 0.038, 0.06, 0.048, 0.0, 2.2)], n=14)
sole = loft([(-0.935, 0.052, 0.165, 0.058, 0.04, 3.0), (-0.92, 0.053, 0.167, 0.06, 0.04, 3.0)], n=14)
obj('shoe', [(*shoe, W), (*sole, (0.55, 0.55, 0.55))])

# ---------------------------------------------------------------- bagage: trolley met wielen en handgreep, rugzak, schoudertas
def rbox(cx, cy, cz, sx, sy, sz, r=0.03, n=4):
    ring = []
    for qx, qz, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)):
        for i in range(n + 1): a = a0 + i / n * PI / 2; ring.append((cx + qx * (sx / 2 - r) + r * math.cos(a), cz + qz * (sz / 2 - r) + r * math.sin(a)))
    k = len(ring); v = [(x, cy - sy / 2, z) for x, z in ring] + [(x, cy + sy / 2, z) for x, z in ring]
    f = [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [tuple(range(k)), tuple(reversed(range(k, 2 * k)))]
    return v, f
def cylz(cx, cy, cz, r, l, n=10):
    v = [(cx - l / 2, cy + r * math.cos(2 * PI * i / n), cz + r * math.sin(2 * PI * i / n)) for i in range(n)] + [(cx + l / 2, cy + r * math.cos(2 * PI * i / n), cz + r * math.sin(2 * PI * i / n)) for i in range(n)]
    return v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
case = rbox(0, 0.3, 0, 0.4, 0.55, 0.22, 0.04); ribs = [rbox(x, 0.3, 0.112, 0.03, 0.5, 0.01, 0.004) for x in (-0.1, 0.0, 0.1)]
rod = [rbox(x, 0.68, -0.09, 0.018, 0.30, 0.018, 0.006, 2) for x in (-0.12, 0.12)]; grip = rbox(0, 0.83, -0.09, 0.28, 0.03, 0.035, 0.012, 2)
wheels = [cylz(x, 0.025, -0.09, 0.025, 0.02) for x in (-0.16, 0.16)]
obj('suitcase', [(*case, W)] + [(*r, SH) for r in ribs] + [(*r, (0.6, 0.6, 0.62)) for r in rod] + [(*grip, DK)] + [(*w, (0.15, 0.15, 0.15)) for w in wheels], smooth=False)
pack = rbox(0, 0, 0, 0.30, 0.42, 0.15, 0.06); pocket = rbox(0, -0.08, -0.085, 0.22, 0.18, 0.05, 0.03); straps = [rbox(x, 0.0, 0.085, 0.04, 0.38, 0.015, 0.006, 2) for x in (-0.09, 0.09)]
obj('backpack', [(*pack, W), (*pocket, SH)] + [(*s, DK) for s in straps])
bag = rbox(0, 0, 0, 0.34, 0.30, 0.12, 0.04); flap = rbox(0, 0.08, 0.062, 0.32, 0.14, 0.01, 0.01, 2); strap = rbox(-0.14, 0.32, 0.0, 0.03, 0.40, 0.012, 0.005, 2)
obj('bag', [(*bag, W), (*flap, SH), (*strap, DK)])

# ---------------------------------------------------------------- export
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_colors=True, export_attributes=True, export_extras=False)
print('people100: geschreven', OUT, sum(len(o.data.polygons) for o in scn.objects if o.type == 'MESH'), 'vlakken')

if PREVIEW:  # controlebeeld: staande figuur samengesteld uit de delen
    for o in list(scn.objects): o.location = (0, 0, 0)
    pose = {'torso': (0, 0, 0.92), 'head': (0, 0, 0.92 + 0.76), 'hair': (0, 0, 0.92 + 0.8 - 0.04), 'leg': (0.09, 0, 0.92), 'shoe': (0.09, 0, 0.92),
            'arm': (0.22, 0, 0.92 + 0.58), 'hand': (0.22, 0, 0.92 + 0.58), 'suitcase': (-0.6, 0, 0), 'backpack': (0.8, 0, 1.0), 'bag': (1.3, 0, 1.0)}
    for n, (x, y, z) in pose.items(): scn.objects[n].location = (x, y, z)
    for n in ('leg', 'shoe', 'arm', 'hand'):
        d = scn.objects[n].copy(); scn.collection.objects.link(d); d.location.x = -d.location.x
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); cam.location = (1.1, -2.6, 1.3); cam.rotation_euler = (math.radians(86), 0, math.radians(18)); scn.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (0.7, 0.2, 0.6); scn.collection.objects.link(sun)
    scn.world = bpy.data.worlds.new('w'); scn.world.color = (0.5, 0.55, 0.6)
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 32; scn.cycles.use_denoising = False; scn.render.resolution_x, scn.render.resolution_y = 900, 900; scn.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
