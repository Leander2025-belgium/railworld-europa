# RailWorld Europe 10.0 Train Experience 5.0 – interieurkit (eigen werk, CC0): stoelen per klasse, bagagerek, plafondmodule
# met lichtlijn, raamomlijsting. Wordt per rijtuig geïnstantieerd door src/trains/interiorKit.js.
# blender -b --factory-startup -P tools/blender/interior100.py -- <uit.glb> [--preview uit.png]
# Spelstelsel: x = rijrichting (stoel kijkt naar +x), y = omhoog (0 = vloer), z = opzij. Maten: zithoogte 0,45 m (zoals interior.js).
# Delen per stoeltype: *_fab (bekleding: krijgt de klassekleur per instantie), *_shell (kuip/poot/greep, vertexkleur, niet getint).
import bpy, bmesh, math, sys
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
PI = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
def to_b(p): return (p[0], -p[2], p[1])

def smooth_profile(pts, sub=3):
    """Chaikin-afronding van een gesloten 2D-profiel"""
    for _ in range(sub):
        out = []
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            out += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]), (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        pts = out
    return pts

def extrude(pts, w, r=0.02, zc=0.0, sub=3, inset=None):
    """gesloten profiel (x, y) over breedte w langs z, met afgeronde zijkanten (ringen ingesnoerd naar het zwaartepunt)"""
    P = smooth_profile(pts, sub); n = len(P); cx = sum(p[0] for p in P) / n; cy = sum(p[1] for p in P) / n
    rings = []
    for z, k in ((-w / 2, 1 - (inset or r * 1.6) / max(0.05, w)), (-w / 2 + r * 0.35, 1 - (inset or r) * 0.6 / max(0.05, w)), (-w / 2 + r, 1.0), (w / 2 - r, 1.0), (w / 2 - r * 0.35, 1 - (inset or r) * 0.6 / max(0.05, w)), (w / 2, 1 - (inset or r * 1.6) / max(0.05, w))):
        rings.append([(cx + (x - cx) * k, cy + (y - cy) * k, zc + z) for x, y in P])
    v = [p for rg in rings for p in rg]; f = []
    for j in range(len(rings) - 1):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    v.append((cx, cy, zc - w / 2)); c0 = len(v) - 1; f += [(c0, (i + 1) % n, i) for i in range(n)]
    L = (len(rings) - 1) * n; v.append((cx, cy, zc + w / 2)); c1 = len(v) - 1; f += [(c1, L + i, L + (i + 1) % n) for i in range(n)]
    return v, f

def rbox(cx, cy, cz, sx, sy, sz, r=0.01):
    return extrude([(cx - sx / 2, cy - sy / 2), (cx + sx / 2, cy - sy / 2), (cx + sx / 2, cy + sy / 2), (cx - sx / 2, cy + sy / 2)], sz, r, cz, sub=2)

def cyl(c, axis, r, l, n=12):
    ax = 'xyz'.index(axis); o = [j for j in range(3) if j != ax]; v = []
    for t in (-l / 2, l / 2):
        for i in range(n):
            p = [0, 0, 0]; p[ax] = t; a = 2 * PI * i / n; p[o[0]] = r * math.cos(a); p[o[1]] = r * math.sin(a); v.append(tuple(c[j] + p[j] for j in range(3)))
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    return v, f

MATS = {}
def material(name, rough, metal=0.0, emis=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    vc = m.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emis: m.node_tree.links.new(vc.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emis
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'
    return m

def obj(name, parts, mat):
    V = []; F = []; C = []
    for v, f, c in parts: o = len(V); V += v; F += [tuple(i + o for i in ff) for ff in f]; C += [c] * len(f)
    me = bpy.data.meshes.new(name); me.from_pydata([to_b(p) for p in V], [], F); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()  # normalen naar buiten
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly, c in zip(me.polygons, C):
        for li in poly.loop_indices: ca.data[li].color = (*c, 1)
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(40))
    except Exception: pass
    ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob); me.materials.append(mat); return ob

FAB = material('fabric', 0.95); SHELL = material('shell', 0.45, 0.05); METAL = material('metal', 0.3, 0.9); GLASS = material('glass', 0.05, 0.0, alpha=0.3); LIGHT = material('light', 0.4, 0.0, emis=3.0)
W1 = (1, 1, 1); SEAM = (0.72, 0.72, 0.72); PIPING = (0.55, 0.55, 0.55)
SHG = (0.13, 0.14, 0.16); SHD = (0.05, 0.05, 0.06); AL = (0.75, 0.77, 0.80); BLK = (0.06, 0.06, 0.07); WHITE = (0.93, 0.93, 0.91)

def seat(kind):
    """stoel kijkt naar +x; oorsprong = vloer onder het zitvlak-midden"""
    w = {'reg': 0.45, 'ic': 0.46, 'first': 0.56}[kind]; hb = {'reg': 1.12, 'ic': 1.24, 'first': 1.26}[kind]
    fab = []; sh = []
    th = 0.11 if kind == 'first' else 0.085  # kussendikte
    cushion = [(-0.20, 0.42), (0.20, 0.42), (0.245, 0.445), (0.25, 0.42 + th), (0.18, 0.43 + th + 0.01), (-0.17, 0.43 + th), (-0.21, 0.42 + th * 0.8)]
    fab.append((*extrude(cushion, w - 0.02, 0.035), W1))
    fab.append((*extrude([(0.0, 0.43 + th - 0.002), (0.012, 0.43 + th - 0.002), (0.012, 0.43 + th + 0.004), (0.0, 0.43 + th + 0.004)], w - 0.06, 0.004, sub=1), SEAM))  # stiknaad
    bt = 0.10 if kind == 'first' else 0.075; tilt = 0.10  # rugdikte, achteroverhelling per meter
    def bx(y): return -0.20 - (y - 0.5) * tilt
    back = [(bx(0.48) + 0.02, 0.48), (bx(0.62) + 0.045, 0.62), (bx(0.80) + 0.03, 0.80), (bx(hb - 0.22) + 0.015, hb - 0.22), (bx(hb - 0.05) + 0.04, hb - 0.06),
            (bx(hb), hb), (bx(hb) - bt, hb - 0.01), (bx(0.80) - bt, 0.80), (bx(0.50) - bt + 0.01, 0.50)]
    fab.append((*extrude(back, w - 0.02, 0.04), W1))
    # lendensteun- en schouderlijn (lichte naden) en hoofdsteun
    for y in (0.66, hb - 0.24): fab.append((*extrude([(bx(y) + 0.02, y), (bx(y) + 0.04, y), (bx(y) + 0.04, y + 0.008), (bx(y) + 0.02, y + 0.008)], w - 0.08, 0.004, sub=1), SEAM))
    if kind in ('ic', 'first'):  # witte hoofdsteunhoes (afneembaar)
        sh.append((*extrude([(bx(hb - 0.20) + 0.038, hb - 0.20), (bx(hb - 0.04) + 0.05, hb - 0.05), (bx(hb) + 0.012, hb + 0.012), (bx(hb) - 0.02, hb + 0.012), (bx(hb - 0.2) + 0.02, hb - 0.2)], w * 0.62, 0.02, sub=2), WHITE))
    if kind == 'first':  # oorvleugels
        for s in (-1, 1): fab.append((*extrude([(bx(hb - 0.28) + 0.02, hb - 0.28), (bx(hb - 0.28) + 0.09, hb - 0.24), (bx(hb - 0.05) + 0.09, hb - 0.06), (bx(hb - 0.05) + 0.02, hb - 0.04)], 0.05, 0.015, s * (w / 2 - 0.03), sub=2), W1))
    # kuip achter de rug + onder het zitvlak
    shellc = SHD if kind == 'first' else SHG
    shell = [(bx(0.46) - bt + 0.005, 0.44), (bx(0.46) - bt + 0.03, 0.47), (bx(hb - 0.03) - bt + 0.01, hb - 0.02), (bx(hb) - bt - 0.005, hb + 0.005), (bx(hb) - bt - 0.03, hb - 0.03), (bx(0.46) - bt - 0.025, 0.42)]
    sh.append((*extrude(shell, w + 0.01, 0.03), shellc))
    sh.append((*extrude([(-0.22, 0.385), (0.23, 0.385), (0.25, 0.42), (-0.22, 0.425)], w + 0.005, 0.02), shellc))  # zitkuip
    if kind != 'reg':  # klaptafeltje + tijdschriftnet op de rug
        tx = bx(0.85) - bt - 0.035
        sh.append((*rbox(tx, 0.86, 0, 0.022, 0.30, w * 0.78, 0.008), (0.30, 0.31, 0.33)))
        sh.append((*rbox(tx + 0.005, 0.99, 0, 0.012, 0.03, w * 0.3, 0.004), AL))  # vergrendeling
        sh.append((*rbox(bx(0.58) - bt - 0.03, 0.58, 0, 0.02, 0.16, w * 0.7, 0.008), BLK))  # net
    # armleuningen
    if kind != 'reg':
        for s in (-1, 1) if kind == 'first' else (1,):
            z = s * (w / 2 + 0.025)
            sh.append((*extrude([(-0.22, 0.60), (0.18, 0.62), (0.20, 0.66), (-0.21, 0.665)], 0.05 if kind == 'ic' else 0.07, 0.015, z), (0.25, 0.26, 0.28)))
            sh.append((*rbox(-0.18, 0.52, z, 0.04, 0.18, 0.03, 0.008), shellc))
    # handgreep bovenaan (gangzijde) en poot
    if kind == 'reg': sh.append((*cyl((bx(hb) - bt + 0.03, hb + 0.03, w / 2 - 0.06), 'z', 0.012, 0.12, 8), AL))
    sh.append((*rbox(-0.02, 0.20, 0, 0.09, 0.38, 0.11, 0.015), (0.35, 0.36, 0.38)))  # voet (in werkelijkheid vaak een wandconsole; hier zuil)
    sh.append((*rbox(-0.02, 0.012, 0, 0.32, 0.024, 0.20, 0.008), (0.35, 0.36, 0.38)))
    obj(f'seat_{kind}_fab', fab, FAB); obj(f'seat_{kind}_shell', sh, SHELL)

for k in ('reg', 'ic', 'first'): seat(k)

# ---- bagagerek (module 1 m lang langs x, wand bij z = 0, steekt uit naar -z = naar het gangpad); y = 0 = onderkant rek
rk = []
for x in (-0.48, 0.48): rk.append((*rbox(x, 0.03, -0.20, 0.02, 0.10, 0.42, 0.006), AL))
for x in (-0.48, 0.48): rk.append((*rbox(x, 0.14, -0.02, 0.02, 0.22, 0.04, 0.006), AL))
for z in (-0.41, -0.02): rk.append((*cyl((0, 0.0, z), 'x', 0.012, 1.0, 8), AL))
rk.append((*cyl((0, 0.07, -0.41), 'x', 0.010, 1.0, 8), AL))
obj('rack_metal', rk, METAL)
obj('rack_glass', [(*rbox(0, 0.008, -0.215, 1.0, 0.012, 0.38, 0.002), (0.75, 0.85, 0.9))], GLASS)

# ---- plafondmodule (1 m langs x, breedte genormaliseerd: z = -1 .. 1 = wand tot wand; y = 0 = plafondhoogte midden)
cp = []; nseg = 16
prof = []
for i in range(nseg + 1):  # gebogen plafond: midden vlak, zijkanten (bagagezone) lopen 0,22 m naar beneden
    t = -1 + 2 * i / nseg; y = -0.22 * max(0, abs(t) - 0.35) ** 1.6 / 0.65 ** 1.6; prof.append((t, y))
v = []; f = []
for x in (-0.5, 0.5):
    for z, y in prof: v.append((x, y, z))
n = len(prof); f = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
cp.append((v, f, (0.94, 0.94, 0.92)))
for s in (-1, 1): cp.append((*rbox(0, -0.012, s * 0.34, 1.0, 0.012, 0.05, 0.003), (0.62, 0.64, 0.66)))  # aluminium lijsten naast de lichtlijn
cp.append((*rbox(0.48, -0.006, 0, 0.02, 0.012, 1.2, 0.003), (0.80, 0.81, 0.80)))  # paneelvoeg
obj('ceil_panel', cp, SHELL)
lt = []
for s in (-1, 1): lt.append((*rbox(0, -0.010, s * 0.27, 1.0, 0.01, 0.09, 0.004), (1.0, 0.97, 0.90)))
obj('ceil_light', lt, LIGHT)

# ---- raamomlijsting (raam 1 × 1 m, genormaliseerd; schaal per instantie): afgeronde dagkant, rubber, onderdorpel
def frame_ring(r_in, r_out, depth, z0, col, seg=6):
    def rr(hw, hh, r):
        out = []
        for cx, cy, a0 in ((hw - r, hh - r, 0), (-hw + r, hh - r, PI / 2), (-hw + r, -hh + r, PI), (hw - r, -hh + r, 1.5 * PI)):
            for i in range(seg + 1): a = a0 + i / seg * PI / 2; out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        return out
    A = rr(0.5 + r_in, 0.5 + r_in, 0.09 + r_in); B = rr(0.5 + r_out, 0.5 + r_out, 0.09 + r_out); k = len(A); v = []; f = []
    for (x, y) in A: v.append((x, y, z0))
    for (x, y) in B: v.append((x, y, z0 - depth))
    for i in range(k): f.append((i, (i + 1) % k, k + (i + 1) % k, k + i))
    return v, f, col
wf = [frame_ring(0.0, 0.07, 0.10, 0.0, (0.90, 0.90, 0.88)), frame_ring(-0.01, 0.0, 0.02, 0.005, BLK)]
wf.append((*rbox(0, -0.56, -0.07, 1.06, 0.03, 0.14, 0.008), (0.55, 0.57, 0.6)))  # dorpel
obj('win_frame', wf, SHELL)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_colors=True, export_attributes=True)
print('interior100:', OUT, {o.name: len(o.data.polygons) for o in scn.objects if o.type == 'MESH'})

if PREVIEW:
    X = 0
    for o in scn.objects:
        if o.name.startswith('seat_'): o.location = ({'reg': 0, 'ic': 0.8, 'first': 1.7}[o.name.split('_')[1]], 0, 0)
        elif o.name.startswith('rack'): o.location = (0, 0.8, 1.6)
        elif o.name.startswith('ceil'): o.location = (-1.5, 0, 2.2)
        elif o.name == 'win_frame': o.location = (0.6, 1.2, 1.3); o.rotation_euler = (PI / 2, 0, 0)
    for o in scn.objects:
        if o.name.endswith('_fab'): o.color = (1, 1, 1, 1)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); cam.location = (3.3, -2.2, 1.6); cam.rotation_euler = (math.radians(75), 0, math.radians(52)); scn.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (0.7, 0.2, 2.2); scn.collection.objects.link(sun)
    scn.world = bpy.data.worlds.new('w'); scn.world.color = (0.45, 0.5, 0.55)
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 32; scn.cycles.use_denoising = False; scn.render.resolution_x, scn.render.resolution_y = 1000, 700; scn.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
