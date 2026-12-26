# RailWorld Europe 9.8 – originele treinmodellen in Blender (eigen modellen, CC0).
# Gebruik (headless):
#   blender -b --factory-startup -P tools/blender/train98.py -- <spec.json> <trein-id> <rijtuigcode> <layout.json> <uit.glb> [--preview uit.png]
# spec.json  : tools/blender/spec98.mjs (maten uit data/trains.json: lengte, breedte, hoogte, deuren, draaistellen, kleuren)
# layout.json: ramen, lampposities, cabine-oog en neusbegin (uit het vorige model, zodat interieur, lampen en doorkijk kloppen)
# Uitvoer: GLB met dezelfde structuur als tools/trainmodels (LOD0/LOD1/LOD2 + WHEELSET + DOOR, extras in 'rw98' als JSON),
# nabewerkt door tools/blender/build98.mjs (manifest, sha256, extras).
# Coördinaten in dit script: spelstelsel (x = rijrichting, +x = voorkant; y = omhoog, 0 = spoorstaaf; z = opzij).
# Blender is z-omhoog: (x, y, z)_spel -> (x, -z, y)_blender; de glTF-export (+Y up) zet het terug.
import bpy, bmesh, json, math, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
SPEC, TID, CODE, LAYOUT, OUT = argv[:5]
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
NOBAKE = '--nobake' in argv
S = json.load(open(SPEC))['trains'][TID]
C = S['cars'][CODE]
LY = json.load(open(LAYOUT)) if os.path.exists(LAYOUT) else {}
L, W, H, BY = C['L'], C['W'], C['H'], C['by']
LIV = S['livery']
PI = math.pi

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)

COL = {'body': srgb(LIV.get('body', '#f0f0f0')), 'stripe': srgb(LIV.get('stripe', '#0a3b8c')), 'front': srgb(LIV.get('front') or LIV.get('stripe') or '#f6c400'),
       'dark': srgb('#0c1118'), 'under': srgb('#4a4e56'), 'roof': srgb('#9aa0a6')}
if C.get('kind') == 'loco':  # 10.0: locomotief in de loc-livrei (romp = loc-kleur, kop/onderband = accent)
    COL['body'] = srgb(C.get('color') or LIV.get('loco') or '#0a3b8c'); COL['front'] = srgb(C.get('accent') or LIV.get('locoAccent') or '#f6c400')
elif C.get('kind') == 'pc' and C.get('color'):
    COL['body'] = srgb(C['color'])

# ------------------------------------------------------------------ scène leeg
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

# ------------------------------------------------------------------ materialen (namen = spelconventie, zie glbTrains.mapMat)
MAT = {}
def mat(name, rgb, rough=0.5, metal=0.0, coat=0.0, emis=None, alpha=1.0, vcol=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.08
    if emis: b.inputs['Emission Color'].default_value = (*emis, 1); b.inputs['Emission Strength'].default_value = 2.0
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'
    if vcol:  # vertexkleur (livrei) × basiskleur wit
        a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    MAT[name] = m; return m
mat('paint', (1, 1, 1), 0.32, 0.0, 0.6, vcol=True)
mat('glass', srgb('#1a232c'), 0.05, 0.0, alpha=0.55)
mat('rubber', srgb('#15171a'), 0.85)
mat('black', srgb('#0d0f12'), 0.6)
mat('frame', srgb('#2b2f35'), 0.55, 0.3)
mat('under', srgb('#3e4248'), 0.8, 0.2, vcol=True)
mat('bogie', srgb('#25282c'), 0.7, 0.3, vcol=True)
mat('spring', srgb('#4f5257'), 0.45, 0.8)
mat('steel', srgb('#9ea3a8'), 0.35, 1.0)
mat('chrome', srgb('#d6dade'), 0.12, 1.0)
mat('wheel', srgb('#6d7176'), 0.35, 1.0)
mat('brakeDisc', srgb('#8c8f93'), 0.4, 1.0)
mat('grille', srgb('#5b6066'), 0.6, 0.6)
mat('roofgrey', srgb('#8e949a'), 0.6, 0.2, vcol=True)
mat('ceramic', srgb('#7a4a2a'), 0.3)
mat('lampHead', srgb('#e8eef5'), 0.1, 0.0, emis=None)
mat('lampTail', srgb('#8a0d0d'), 0.15, 0.0, emis=None)

# ------------------------------------------------------------------ mesh-hulpen
def to_b(p): return (p[0], -p[2], p[1])

class Mesh:
    """verzamelt geometrie per materiaal; vertices in spelcoördinaten"""
    def __init__(self): self.parts = {}
    def part(self, m):
        if m not in self.parts: self.parts[m] = {'v': [], 'f': [], 'c': [], 'fc': []}
        return self.parts[m]
    def add(self, m, verts, faces, colors=None, fcolors=None):
        P = self.part(m); o = len(P['v']); P['v'] += [tuple(v) for v in verts]; P['f'] += [tuple(i + o for i in f) for f in faces]
        c = colors if colors is not None else [None] * len(verts); P['c'] += c
        # vlakkleur (scherpe livreigrenzen): expliciet, of het gemiddelde van de hoekpunten
        P['fc'] += fcolors if fcolors is not None else [(c[f[0]] if c[f[0]] is not None else None) for f in faces]
    def build(self, name, parent, smooth_angle=35):
        objs = []
        for m, P in self.parts.items():
            if not P['f']: continue
            me = bpy.data.meshes.new(name + '_' + m); me.from_pydata([to_b(v) for v in P['v']], [], P['f']); me.validate(clean_customdata=False); me.update()
            if any(c is not None for c in P['fc']):
                ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
                for poly, c in zip(me.polygons, P['fc']):
                    for li in poly.loop_indices: ca.data[li].color = (*(c if c is not None else (1, 1, 1)), 1)
            ob = bpy.data.objects.new(name + '_' + m, me); scn.collection.objects.link(ob); ob.parent = parent
            ob.data.materials.append(MAT[m])
            for p in me.polygons: p.use_smooth = True
            try:
                me.set_sharp_from_angle(angle=math.radians(smooth_angle))
            except Exception:
                pass
            objs.append(ob)
        return objs

def box(M, m, cx, cy, cz, sx, sy, sz, col=None):
    x0, x1, y0, y1, z0, z1 = cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)]
    M.add(m, v, f, [col] * 8 if col else None)

def rbox(M, m, cx, cy, cz, sx, sy, sz, r, seg=4, col=None):
    """afgeronde balk (rond in het x/y-vlak, recht in z) — uitrustingskasten, dakunits"""
    r = min(r, sx / 2 - 1e-3, sy / 2 - 1e-3); ring = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)):
        for i in range(seg + 1):
            a = a0 + i / seg * PI / 2; ring.append((cx + qx * (sx / 2 - r) + r * math.cos(a), cy + qy * (sy / 2 - r) + r * math.sin(a)))
    n = len(ring); v = [(x, y, cz - sz / 2) for x, y in ring] + [(x, y, cz + sz / 2) for x, y in ring]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    M.add(m, v, f, [col] * len(v) if col else None)

def cyl(M, m, c, axis, r, length, seg=16, r2=None, col=None, cap=True):
    r2 = r if r2 is None else r2; ax = {'x': 0, 'y': 1, 'z': 2}[axis]; v = []
    for k, (rr, t) in enumerate(((r, -length / 2), (r2, length / 2))):
        for i in range(seg):
            a = 2 * PI * i / seg; p = [0, 0, 0]; p[ax] = t; o = [j for j in range(3) if j != ax]; p[o[0]] = rr * math.cos(a); p[o[1]] = rr * math.sin(a)
            v.append((c[0] + p[0], c[1] + p[1], c[2] + p[2]))
    f = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    if cap: f += [tuple(reversed(range(seg))), tuple(range(seg, 2 * seg))]
    M.add(m, v, f, [col] * len(v) if col else None)

def torus_ring(M, m, c, axis, R, r, seg=24, tseg=8):
    ax = {'x': 0, 'y': 1, 'z': 2}[axis]; o = [j for j in range(3) if j != ax]; v = []; f = []
    for i in range(seg):
        a = 2 * PI * i / seg
        for j in range(tseg):
            b = 2 * PI * j / tseg; rr = R + r * math.cos(b); p = [0, 0, 0]; p[o[0]] = rr * math.cos(a); p[o[1]] = rr * math.sin(a); p[ax] = r * math.sin(b)
            v.append((c[0] + p[0], c[1] + p[1], c[2] + p[2]))
    for i in range(seg):
        for j in range(tseg): f.append((i * tseg + j, ((i + 1) % seg) * tseg + j, ((i + 1) % seg) * tseg + (j + 1) % tseg, i * tseg + (j + 1) % tseg))
    M.add(m, v, f)

def helix(M, m, c, r, h, turns, wire=0.022, seg=10, tseg=6):
    """schroefveer langs y (primaire vering)"""
    n = int(turns * seg); v = []; f = []
    for i in range(n + 1):
        a = 2 * PI * i / seg; y = c[1] - h / 2 + h * i / n; px, pz = c[0] + r * math.cos(a), c[2] + r * math.sin(a)
        tx, tz = -math.sin(a), math.cos(a)  # raaklijn (benaderd, zonder stijging)
        for j in range(tseg):
            b = 2 * PI * j / tseg; nx, ny = math.cos(b), math.sin(b)
            v.append((px + wire * nx * math.cos(a), y + wire * ny, pz + wire * nx * math.sin(a)))
    for i in range(n):
        for j in range(tseg): f.append((i * tseg + j, (i + 1) * tseg + j, (i + 1) * tseg + (j + 1) % tseg, i * tseg + (j + 1) % tseg))
    M.add(m, v, f)

def rrect_pts(x0, x1, y0, y1, r, seg=5):
    r = min(r, (x1 - x0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3); out = []
    for cx, cy, a0 in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, PI / 2), (x0 + r, y0 + r, PI), (x1 - r, y0 + r, 1.5 * PI)):
        for i in range(seg + 1):
            a = a0 + i / seg * PI / 2; out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out

# ------------------------------------------------------------------ carrosserie: dwarsdoorsnede + neus
def profile(n=64, w=None, yb=None, yt=None, r=None, tumble=None, ys_k=0.72, e=2.6):
    """halve dwarsdoorsnede → volledige contour (z, y), tegen de klok, start onderaan midden; gelijk verdeeld"""
    w = W / 2 if w is None else w; yb = BY if yb is None else yb; yt = BY + H if yt is None else yt
    r = min(C['r'] if r is None else r, (yt - yb) * 0.3, w * 0.6); tumble = C['tumble'] if tumble is None else tumble
    ys = yb + (yt - yb) * ys_k; pts = [(0.0, yb)]
    for i in range(1, 13): a = -PI / 2 + i / 12 * PI / 2; pts.append((w - r + r * math.cos(a), yb + r + r * math.sin(a)))
    yk = yb + (ys - yb) * 0.45; pts.append((w, yk))
    for i in range(1, 11): t = i / 10; pts.append((w - tumble * t * t, yk + (ys - yk) * t))
    wz = w - tumble
    for i in range(1, 41):
        a = i / 40 * PI / 2; c_, s_ = math.cos(a), math.sin(a); pts.append((wz * c_ ** (2 / e), ys + (yt - ys) * s_ ** (2 / e)))
    full = pts + [(-z, y) for z, y in reversed(pts[1:-1])]
    # gelijk verdelen naar booglengte
    L_ = [0.0]
    for i in range(1, len(full) + 1): a, b = full[i - 1], full[i % len(full)]; L_.append(L_[-1] + math.dist(a, b))
    tot = L_[-1]; out = []; k = 0
    for i in range(n):
        s = tot * i / n
        while L_[k + 1] < s: k += 1
        a, b = full[k], full[(k + 1) % len(full)]; t = (s - L_[k]) / max(1e-9, L_[k + 1] - L_[k]); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out

NOSE = C['nose']; cabCar = NOSE is not None
NOSE_R = C.get('noseR')  # 10.0: tweede cabine aan de achterkant (locomotieven)
if TID == 'nmbs_am96' and NOSE == 'smooth': NOSE = 'am96'
if TID == 'ns_icng' and NOSE == 'smooth': NOSE = 'icng'
if CODE == 'hle13': NOSE = 'hle13'  # RC2+: Alstom HLE 13 (BB 36000-familie): vlakke kopwand, schuine voorruit, afgeronde hoeken  # 10.0 TE5: lange, ronde ICNG-kop (Alstom Coradia Stream H)  # 10.0: eigen kopvorm (doorloopdeur) i.p.v. de Desiro-vorm
VELARO = NOSE in ('ice3', 'e320', 'ice4', 'iceT')
xN = LY.get('noseStartX', L / 2) if cabCar else L / 2
NL = L / 2 - xN  # neuslengte

def nose_section(t, prof):
    """vorm van de neus op fractie t (0 = begin, 1 = punt) per treintype; eigen benadering op basis van foto's"""
    out = []
    for z, y in prof:
        yr = (y - BY) / H; az = abs(z) / (W / 2)
        if NOSE == 'ice3':  # lange, spitse neus (Velaro-familie): breedte en hoogte lopen naar een lage punt
            tip = BY + 0.30 * H
            sz = max(0.02, (1 - t ** 2.0)) ** 0.55
            sy = (max(0.0, 1 - t ** 1.35)) ** 0.8 if y > tip else (max(0.0, 1 - t ** 3)) ** 0.5
            zz = z * sz; yy = tip + (y - tip) * sy
            if t > 0.985: zz *= 0.4
        elif NOSE == 'e320':  # 10.0 Velaro e320 (Class 374): Velaro-neus, voller en iets hoger dan de ICE 3 (bredere kap, ronde schouders)
            tip = BY + 0.33 * H
            sz = max(0.03, (1 - t ** 2.3)) ** 0.5 * (1 - 0.06 * t * (1 - yr))
            sy = (max(0.0, 1 - t ** 1.5)) ** 0.72 if y > tip else (max(0.0, 1 - t ** 3.2)) ** 0.45
            zz = z * sz; yy = tip + (y - tip) * sy
            if t > 0.985: zz *= 0.45
        elif NOSE == 'ice4':  # 10.0 ICE 4 (BR 412): korte, stompe neus; hoge, brede punt; grote voorruit, onderkant loopt recht door
            tip = BY + 0.40 * H
            sz = max(0.10, (1 - t ** 2.6)) ** 0.42
            sy = (max(0.0, 1 - t ** 1.8)) ** 0.62 if y > tip else (max(0.0, 1 - t ** 4.0)) ** 0.35
            zz = z * sz; yy = tip + (y - tip) * sy
            if t > 0.98: zz *= 0.6
        elif NOSE == 'am96':  # 10.0 AM96 (Bombardier/ACEC): bijna vlakke kop met doorloopdeur in het midden, lichte helling boven
            k = BY + 0.50 * H; yy = y
            if y > k: yy = k + (y - k) * (1 - 0.10 * t)
            zz = z * (1 - 0.05 * t)
            if t > 0.55:
                u = (t - 0.55) / 0.45; f = max(0.0, 1 - u ** 2.2) ** 0.5; yc = BY + 0.48 * H
                zz *= f; yy = yc + (yy - yc) * f
        elif NOSE == 'taurus':  # 10.0 Siemens EuroSprinter (HLE 18): korte kop, onderste deel bijna verticaal, voorruit ±30° naar achter, ronde hoeken
            k = BY + 0.44 * H; yy = y
            if y > k: yy = k + (y - k) * (1 - 0.42 * t ** 1.15)
            zz = z * (1 - 0.16 * t ** 2.0 * (0.25 + 0.75 * min(1.0, abs(yr - 0.44) * 1.8)))
            if t > 0.6:  # front uit krimpende ringen (geen waaier): licht gewelfd
                u = (t - 0.6) / 0.4; f_ = max(0.0, 1 - u ** 2.4) ** 0.5; yc = BY + 0.45 * H; zz *= f_; yy = yc + (yy - yc) * f_
        elif NOSE == 'tgv':  # 10.0 TGV Duplex-motorwagen: lange wig, brede afgeronde punt laag, voorruit sterk hellend
            tip = BY + 0.24 * H
            sz = max(0.30, (1 - t ** 2.6)) ** 0.42
            sy = (max(0.0, 1 - t ** 1.05)) ** 0.95 if y > tip else (max(0.0, 1 - t ** 3.4)) ** 0.42
            zz = z * sz; yy = tip + (y - tip) * sy
            if t > 0.985: zz *= 0.7
        elif NOSE == 'dosto':  # 10.0 dubbeldekstuurstand (M6 Bx e.a.): onderaan vrijwel verticaal, grote voorruit iets minder schuin dan M7
            k = BY + 0.40 * H; yy = y
            if y > k: yy = k + (y - k) * (1 - 0.36 * t ** 1.4)
            zz = z * (1 - 0.22 * t ** 2.2 * (0.3 + 0.7 * min(1.0, abs(yr - 0.42) * 1.6)))
            if t > 0.7:
                u = (t - 0.7) / 0.3; f_ = max(0.0, 1 - u ** 2.6) ** 0.5; yc = BY + 0.42 * H; zz *= f_; yy = yc + (yy - yc) * f_
        elif NOSE == 'iceT':  # 10.0 TE5 ICE T (BR 411/415): ronde, matig lange neus; punt hoger dan bij de ICE 3, brede schouders
            tip = BY + 0.36 * H
            sz = max(0.06, (1 - t ** 2.2)) ** 0.48
            sy = (max(0.0, 1 - t ** 1.5)) ** 0.7 if y > tip else (max(0.0, 1 - t ** 3.5)) ** 0.42
            zz = z * sz; yy = tip + (y - tip) * sy
            if t > 0.985: zz *= 0.5
        elif NOSE in ('virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt'):  # 10.0 TE5: kopvormen VIRM, ICNG, AM80 'Break' en Siemens Vectron
            kk, slope, pinch, cap, low = {'virm': (0.46, 0.34, 0.18, 0.72, 0.0), 'icng': (0.40, 0.55, 0.30, 0.80, 0.30),
                                          'sb474': (0.52, 0.22, 0.08, 0.62, 0.0), 'vectron': (0.46, 0.30, 0.10, 0.66, 0.0), 'hle13': (0.50, 0.36, 0.14, 0.62, 0.0), 'flirt': (0.40, 0.52, 0.28, 0.80, 0.22)}[NOSE]
            k = BY + kk * H; yy = y
            if y > k: yy = k + (y - k) * (1 - slope * t ** 1.25)
            if low and y < BY + 0.2 * H: yy = y + (BY + 0.2 * H - y) * low * t
            zz = z * (1 - pinch * t ** 2.2 * (0.3 + 0.7 * min(1.0, abs(yr - kk) * 1.6)))
            if t > cap:  # front uit krimpende ringen: licht gewelfde kopwand
                u = (t - cap) / (1 - cap); f_ = max(0.0, 1 - u ** 2.4) ** 0.5; yc = BY + kk * H; zz *= f_; yy = yc + (yy - yc) * f_
        elif NOSE == 'm7':  # stompe dubbeldekskop: onderste deel recht, boven schuin naar achter (voorruit)
            k = BY + 0.46 * H; yy = y
            if y > k: yy = k + (y - k) * (1 - 0.5 * t ** 1.5)
            zz = z * (1 - 0.30 * t ** 2.4 * (0.35 + 0.65 * abs(yr - 0.45)))
        else:  # 'smooth' Desiro ML: afgeronde kop met omhooglopende onderkant
            k = BY + 0.45 * H; yy = y
            if y > k: yy = k + (y - k) * (1 - 0.46 * t ** 1.3)
            if y < BY + 0.2 * H: yy = y + (BY + 0.2 * H - y) * 0.35 * t
            zz = z * (1 - 0.24 * t ** 2.2)
        out.append((zz, yy))
    return out

def body_color(x, y, z, t_nose, z0=None, y0=None):
    """livrei per vlak (lineair). z0/y0 = plaats in het onvervormde profiel (neus: grenzen volgen de ringen, geen trapjes)"""
    zd, yd = z, y - BY
    yr = y - BY; c = COL['body']; z = z if z0 is None else z0; yq = yr if y0 is None else y0 - BY
    for s in C['stripes']:
        if s['y'] <= yr <= s['y'] + s['h']: c = srgb(s['c'])
    for s in C.get('lstripe') or []:
        if s['y'] <= yr <= s['y'] + s['h']: c = COL['front']
    if NOSE == 'ice3':
        if t_nose > 0.06 and t_nose < 0.56 and yq > 0.7 * H and abs(z) < 0.42 * W: c = COL['dark']
        if yr < 0.1 * H: c = COL['under']
    elif NOSE == 'e320':  # navy romp; voorruitband donker; gele neuspunt-accent (livreikleur 'stripe') rond de koppelingskap
        if t_nose > 0.05 and t_nose < 0.62 and yq > 0.66 * H and abs(z) < 0.44 * W: c = COL['dark']
        if yr < 0.1 * H: c = COL['under']
    elif NOSE == 'ice4':  # witte neus, grote donkere voorruit (gebogen), rode band loopt door tot in de neus
        if 0.22 < t_nose < 0.72 and yq > 0.62 * H and abs(z) < 0.40 * W: c = COL['dark']
        if yr < 0.08 * H: c = COL['under']
    elif NOSE == 'am96' and t_nose >= 0:  # 10.0 TE5 (referentiefoto's): zwarte omkapping rond de kop, gele doorloopdeur met voorruit erboven
        if t_nose > 0.45: c = srgb('#1d2024')
        if t_nose > 0.55 and abs(zd) < 0.19 * W and 0.10 * H < yd < 0.86 * H:
            c = COL['front'] if yd < 0.53 * H else (COL['dark'] if abs(zd) < 0.165 * W and 0.56 * H < yd < 0.83 * H else COL['front'])
    elif NOSE == 'sb474' and t_nose >= 0:  # 10.0 TE5 AM80 'Break': zilvergrijze kop, gele V onder twee voorruiten, blauw/rode band loopt door
        if t_nose > 0.5 and (yd > 0.60 * H or abs(zd) < 0.46 * W * max(0.0, (yd - 0.33 * H) / (0.27 * H))) and yd < 0.88 * H: c = srgb('#f6c400')
        if t_nose > 0.55 and 0.63 * H < yd < 0.84 * H and 0.05 * W < abs(zd) < 0.42 * W: c = COL['dark']
    elif NOSE == 'virm' and t_nose >= 0:  # 10.0 TE5 VIRM: gele kop, zwarte voorruitomlijsting
        if t_nose > 0.3 and 0.50 * H < yd < 0.88 * H and abs(zd) < 0.44 * W: c = srgb('#15171a') if (yd > 0.84 * H or abs(zd) > 0.40 * W) else COL['dark']
    elif NOSE == 'icng' and t_nose >= 0:  # 10.0 TE5 ICNG: gele neus, zwarte omlopende voorruitband (livreikleur 'front')
        if t_nose > 0.12 and 0.50 * H < yd < 0.86 * H and abs(zd) < 0.46 * W: c = srgb('#16181b')
        if t_nose > 0.25 and 0.54 * H < yd < 0.83 * H and abs(zd) < 0.40 * W: c = COL['dark']
    elif NOSE == 'iceT':  # 10.0 TE5 ICE T: witte neus, donkere voorruit, rode band
        if 0.20 < t_nose < 0.70 and yq > 0.60 * H and abs(z) < 0.40 * W: c = COL['dark']
        if yr < 0.08 * H: c = COL['under']
    elif NOSE == 'vectron' and t_nose >= 0:  # 10.0 TE5 Vectron: kop in accentkleur onderaan, donkere voorruit
        if t_nose > 0.35 and yd < 0.42 * H and yd > 0.06 * H: c = COL['front']
        if t_nose > 0.3 and 0.52 * H < yd < 0.82 * H and abs(zd) < 0.42 * W: c = COL['dark']
    elif NOSE == 'flirt' and t_nose >= 0:  # RC2+ Stadler FLIRT 3: grote, ver doorgetrokken voorruit (zwart omrand), kop onderaan in frontkleur
        if t_nose > 0.10 and 0.48 * H < yd < 0.88 * H and abs(zd) < 0.47 * W: c = srgb('#141619')
        if t_nose > 0.20 and 0.52 * H < yd < 0.85 * H and abs(zd) < 0.42 * W: c = COL['dark']
        if t_nose > 0.45 and yd < 0.40 * H: c = COL['front']
    elif NOSE == 'hle13' and t_nose >= 0:  # RC2+ HLE 13: zwarte voorruitband (omlopend tot de zijramen), donkere onderband met lampen, groene kopwand
        if t_nose > 0.22 and 0.56 * H < yd < 0.84 * H and abs(zd) < 0.45 * W: c = srgb('#15171a')
        if t_nose > 0.32 and 0.59 * H < yd < 0.81 * H and abs(zd) < 0.40 * W: c = COL['dark']
        if t_nose > 0.4 and yd < 0.30 * H: c = COL['front']
    elif NOSE == 'taurus' and t_nose >= 0:  # loc: voorruit donker, accentband onderaan doorlopend, kop onderaan in accentkleur
        if t_nose > 0.35 and yd < 0.40 * H: c = COL['front']
        if t_nose > 0.3 and 0.50 * H < yd < 0.80 * H and abs(zd) < 0.42 * W: c = COL['dark']
    elif NOSE == 'tgv':  # TGV: grijze/zilveren romp met blauwe band (stripes), donkere voorruit
        if 0.42 < t_nose < 0.80 and yq > 0.50 * H and abs(z) < 0.40 * W: c = COL['dark']
        if yr < 0.1 * H: c = COL['under']
    elif NOSE == 'dosto' and t_nose >= 0:
        if t_nose > 0.4 and yd < 0.36 * H: c = COL['front']
        if t_nose > 0.25 and 0.46 * H < yd < 0.86 * H and abs(zd) < 0.42 * W: c = COL['dark']
    elif NOSE == 'm7' and t_nose >= 0:  # RC2+: grote omlopende voorruit met V-vormige onderrand (punt in het midden), gele kop eronder
        if t_nose > 0.45 and yq < 0.6 * H: c = COL['front']
        if t_nose > 0.3 and (0.46 + 0.16 * min(1.0, abs(z) / (0.47 * W))) * H < yq < 0.86 * H and abs(z) < 0.47 * W: c = COL['dark']
    elif NOSE == 'icctrl' and t_nose >= 0:  # RC2+: stuurstandrijtuig (I11, Railjet): donkere voorruit boven de lampen; ontbrak, waardoor de kop zonder voorruit was
        if t_nose > 0.22 and 0.52 * H < yq < 0.86 * H and abs(z) < 0.43 * W: c = COL['dark']
    elif NOSE == 'smooth' and t_nose >= 0:
        if t_nose > 0.3 and yq < 0.52 * H: c = COL['front']
        if 0.52 * H < yq < 0.84 * H and abs(z) < 0.42 * W and t_nose > 0.12: c = COL['dark']
    if yr < 0.035: c = COL['under']
    return c

NOCRISP = '--nocrisp' in argv or bool(os.environ.get('RW98_NOCRISP'))  # RC2+: alleen voor vergelijkingsbeelden (oude trapjesgrenzen)
def crisp_split(v, cols, tv, p0, faces, fcs):
    """RC2+: scherpe livreigrenzen. Een vlak krijgt één kleur (kleur in het midden); waar de grens van een band of de voorruit
    schuin door de vlakken loopt, gaf dat trapjes (AM96, ICNG …). Hier wordt elk vlak met hoeken van verschillende kleur langs de
    grens gesplitst (marching squares): per ribbe zoekt een bisectie het exacte kruispunt in de livreifunctie (body_color), het
    kruispunt wordt met het buurvlak gedeeld (waterdicht) en het vlak wordt in afzonderlijke kleurzones verdeeld."""
    v = list(v); cols = list(cols); tv = list(tv); p0 = list(p0)
    def par(i): return v[i], tv[i], p0[i]
    def lerp(i, j, u):
        a, b = v[i], v[j]; return (tuple(a[k] + (b[k] - a[k]) * u for k in range(3)), tv[i] + (tv[j] - tv[i]) * u, (p0[i][0] + (p0[j][0] - p0[i][0]) * u, p0[i][1] + (p0[j][1] - p0[i][1]) * u))
    def colp(q):
        (x, y, z), t, (z0, y0) = q; return body_color(x, y, z, t, z0, y0)
    vc = {}
    def cv(i):
        if i not in vc: vc[i] = colp(par(i))
        return vc[i]
    edge = {}
    def cross(i, j):
        k = (i, j) if i < j else (j, i)
        if k in edge: return edge[k]
        a, b = k; ca = cv(a); lo, hi = 0.0, 1.0
        for _ in range(14):
            m = (lo + hi) / 2
            if colp(lerp(a, b, m)) == ca: lo = m
            else: hi = m
        u = min(0.995, max(0.005, (lo + hi) / 2)); q = lerp(a, b, u)
        v.append(q[0]); tv.append(q[1]); p0.append(q[2]); cols.append(None); edge[k] = len(v) - 1; return edge[k]
    of, ofc = [], []
    for face, fc0 in zip(faces, fcs):
        cs = [cv(i) for i in face]
        if all(c == cs[0] for c in cs): of.append(face); ofc.append(fc0); continue
        ring = []
        for n_ in range(len(face)):
            i, j = face[n_], face[(n_ + 1) % len(face)]; ring.append((i, cs[n_]))
            if cs[n_] != cs[(n_ + 1) % len(face)]: ring.append((cross(i, j), None))
        xs = [k for k, (_, c) in enumerate(ring) if c is None]
        if len(xs) == 2:
            a, b = xs
            for poly in (ring[a:b + 1], ring[b:] + ring[:a + 1]):
                cc = next(c for _, c in poly if c is not None); of.append(tuple(i for i, _ in poly)); ofc.append(cc)
        else:  # drie kleuren of zadelpunt: waaier rond het midden, elk driehoekje met de kleur van zijn oorspronkelijke hoek
            n_ = len(face); cx = (tuple(sum(v[i][k] for i in face) / n_ for k in range(3)), sum(tv[i] for i in face) / n_, (sum(p0[i][0] for i in face) / n_, sum(p0[i][1] for i in face) / n_))
            v.append(cx[0]); tv.append(cx[1]); p0.append(cx[2]); cols.append(None); ci = len(v) - 1
            for k in range(len(ring)):
                (i, c1), (j, c2) = ring[k], ring[(k + 1) % len(ring)]
                of.append((i, j, ci)); ofc.append(c1 if c1 is not None else (c2 if c2 is not None else colp(cx)))
    cols = [c if c is not None else (1, 1, 1) for c in cols]
    print('RW98 scherpe livreigrenzen:', len(faces), '->', len(of), 'vlakken')
    return v, cols, of, ofc

def build_body(M, nring, dx, lod):
    prof = profile(nring)
    x_back = -xN if NOSE_R else -L / 2; x_front = xN
    xs = []; n = max(2, int((x_front - x_back) / dx)); xs = [x_back + (x_front - x_back) * i / n for i in range(n + 1)]
    secs = [(x, prof, -1.0) for x in xs]
    if NOSE_R:  # spiegelbeeld van de voorkop aan de achterkant (dubbele cabine)
        K = {0: 72 if NOSE in ('taurus', 'am96', 'dosto', 'virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt') else 44, 1: 20 if NOSE in ('taurus', 'am96', 'dosto', 'virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt') else 14, 2: 6}[lod]; back = []
        for i in range(1, K + 1):
            t = i / K; t2 = 1 - (1 - t) ** 1.6; back.append((-(xN + NL * t2), nose_section(t2, prof), t2))
        secs = back[::-1] + secs
    if cabCar:
        K = {0: 72 if NOSE in ('taurus', 'am96', 'dosto', 'virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt') else 44, 1: 20 if NOSE in ('taurus', 'am96', 'dosto', 'virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt') else 14, 2: 6}[lod]
        for i in range(1, K + 1):
            t = i / K; t2 = 1 - (1 - t) ** 1.6  # dichter bij de punt
            secs.append((xN + NL * t2, nose_section(t2, prof), t2))
    else:  # kopse kant met overgang naar de balg
        secs.append((L / 2, prof, -1.0))
    if C['code'].endswith('R'): pass
    v = []; cols = []; f = []; fc = []; nr = len(prof); tv = []; p0 = []
    for x, pr, tn in secs:
        for (z, y), (z0, y0) in zip(pr, prof): v.append((x, y, z)); cols.append(body_color(x, y, z, tn)); tv.append(tn); p0.append((z0, y0))
    def fcol(face):
        n_ = len(face); a = lambda k: sum(v[i][k] for i in face) / n_; b = lambda k: sum(p0[i][k] for i in face) / n_
        return body_color(a(0), a(1), a(2), sum(tv[i] for i in face) / n_, b(0), b(1))
    for s in range(len(secs) - 1):
        for i in range(nr): a = s * nr + i; b = s * nr + (i + 1) % nr; f.append((a, b, b + nr, a + nr)); fc.append(fcol(f[-1]))
    def cap(ring, ctr, rev):
        """RC2+: kopse kap van de neus als concentrische ringen i.p.v. één waaier. Bij stompe koppen (M7, dosto) ligt de voorruit op
        deze kap; met alleen randpunten kon crisp_split de grens niet vinden en verdween de voorruit (hoekkleuren = buitenrand)."""
        nrc = {0: 14, 1: 5, 2: 1}[lod]; cz0, cy0 = 0.0, ctr[1]; prev = ring
        for k in range(1, nrc + 1):
            sc = 1 - k / nrc
            if k == nrc:
                v.append(ctr); tv.append(1.0); p0.append((cz0, cy0)); cols.append(body_color(ctr[0], ctr[1], ctr[2], 1.0, cz0, cy0)); c0 = len(v) - 1
                for i in range(len(prev)):
                    a, b = prev[i], prev[(i + 1) % len(prev)]; f.append((b, a, c0) if rev else (a, b, c0)); fc.append(fcol(f[-1]))
                break
            cur = []
            for i in ring:
                q = v[i]; z0_, y0_ = p0[i]
                v.append(tuple(ctr[j] + (q[j] - ctr[j]) * sc for j in range(3))); tv.append(1.0); p0.append((cz0 + (z0_ - cz0) * sc, cy0 + (y0_ - cy0) * sc))
                cols.append(body_color(*v[-1], 1.0, *p0[-1])); cur.append(len(v) - 1)
            for i in range(len(ring)):
                a, b, c, d = prev[i], prev[(i + 1) % len(ring)], cur[(i + 1) % len(ring)], cur[i]
                f.append((b, a, d, c) if rev else (a, b, c, d)); fc.append(fcol(f[-1]))
            prev = cur
    # kappen
    if NOSE_R:
        cx = sum(v[i][0] for i in range(nr)) / nr; cy = sum(v[i][1] for i in range(nr)) / nr
        cap(list(range(nr)), (cx - 0.02, cy, 0.0), True)
    else:
        f.append(tuple(range(nr - 1, -1, -1))); fc.append(COL['body'])
    last = (len(secs) - 1) * nr
    if cabCar:  # punt sluiten met een waaier rond het zwaartepunt
        cx = sum(v[last + i][0] for i in range(nr)) / nr; cy = sum(v[last + i][1] for i in range(nr)) / nr
        cap([last + i for i in range(nr)], (cx + 0.02, cy, 0.0), False)
    else:
        f.append(tuple(last + i for i in range(nr))); fc.append(COL['body'])
    if not NOCRISP: v, cols, f, fc = crisp_split(v, cols, tv, p0, f, fc)
    M.add('paint', v, f, cols, fc)

# ------------------------------------------------------------------ ramen
WINS = LY.get('windows') or []
if isinstance(WINS, str): WINS = json.loads(WINS)
if VELARO:  # 10.0: Velaro/ICE hebben losse zijramen (zitplaatssteek), geen doorlopende band
    _w2 = []
    for x0, x1, y0, y1 in WINS:
        if x1 - x0 > 3.0:
            n_ = max(1, int((x1 - x0 + 0.25) / 1.25)); st = (x1 - x0 + 0.25) / n_
            _w2 += [(x0 + i * st, x0 + i * st + st - 0.25, y0, y1) for i in range(n_)]
        else: _w2.append((x0, x1, y0, y1))
    WINS = _w2
if C.get('kind') in ('loco', 'pc'):  # 10.0: zijramen van de cabine(s) en machinekamerroosters (geen reizigersramen)
    WINS = [w for w in WINS if abs((w[0] + w[1]) / 2) > L / 2 - NL - 2.2]
    if not WINS:
        for sx in ((1, -1) if NOSE_R else (1,)):
            xc = sx * (xN - 0.55); WINS.append((xc - 0.42, xc + 0.42, BY + 0.55 * H, BY + 0.80 * H))
# 10.0 RC: overlappende ramen (bv. ICNG: lange raamband + cabinezijraam) gaven een zichzelf snijdende cutter -> EXACT sneed de
# hele romp weg. Overlap oplossen: het langste raam inkorten (6 cm tussenstijl), zodat een klein cabinezijraam blijft; te smal (< 0,3 m) -> weglaten.
_ws = []
for w in sorted((tuple(w) for w in WINS), key=lambda w: w[0]):
    x0, x1, y0, y1 = w
    for k_, p_ in enumerate(_ws):
        if x0 < p_[1] + 0.06 and x1 > p_[0] - 0.06 and y0 < p_[3] and y1 > p_[2]:
            if (p_[1] - p_[0]) > (x1 - x0) and x0 - 0.06 - p_[0] >= 0.3: _ws[k_] = (p_[0], x0 - 0.06, p_[2], p_[3])  # lange band inkorten
            else: x0 = max(x0, p_[1] + 0.06)
    if x1 - x0 >= 0.3: _ws.append((x0, x1, y0, y1))
    else: print('RW98 WARN raam weggelaten (overlap):', w)
if len(_ws) != len(WINS) or any(a != tuple(b) for a, b in zip(_ws, sorted((tuple(w) for w in WINS), key=lambda w: w[0]))): print('RW98 ramen gecorrigeerd (overlap):', len(WINS), '->', len(_ws))
WINS = _ws
BOOL_OK = True

def side_z(y):
    """buitenkant van de zijwand op hoogte y (zelfde profiel als de romp)"""
    prof = profile(256); best = None
    for z, yy in prof:
        if z > 0 and (best is None or abs(yy - y) < abs(best[1] - y)): best = (z, yy)
    return best[0]

def window_cutters():
    """één cutter-mesh voor alle zijramen (beide zijden) → één boolean"""
    bm = bmesh.new()
    for x0, x1, y0, y1 in WINS:
        r = min(0.12, (x1 - x0) * 0.2, (y1 - y0) * 0.2); ring = rrect_pts(x0, x1, y0, y1, r)
        zo = W / 2 + 0.3; zi = W / 2 - 0.09
        for sd in (1, -1):
            vs = [bm.verts.new(to_b((x, y, sd * zo))) for x, y in ring] + [bm.verts.new(to_b((x, y, sd * zi))) for x, y in ring]
            n = len(ring)
            for i in range(n): bm.faces.new((vs[i], vs[(i + 1) % n], vs[n + (i + 1) % n], vs[n + i]))
            bm.faces.new(vs[:n]); bm.faces.new(vs[n:][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('cut'); bm.to_mesh(me); ob = bpy.data.objects.new('cut', me); scn.collection.objects.link(ob); return ob

def window_details(M, lod):
    for x0, x1, y0, y1 in WINS:
        r = min(0.12, (x1 - x0) * 0.2, (y1 - y0) * 0.2); ring = rrect_pts(x0, x1, y0, y1, r, 5 if lod == 0 else 2); n = len(ring)
        zs = side_z((y0 + y1) / 2)
        for sd in (1, -1):
            # dag (binnenrand) van de opening, rubberrand, glas 4 cm verzonken
            if lod == 0 and BOOL_OK:
                zo, zi = sd * (zs + 0.004), sd * (zs - 0.085)
                v = [(x, y, zo) for x, y in ring] + [(x, y, zi) for x, y in ring]
                f = [((i + 1) % n, i, n + i, n + (i + 1) % n) if sd > 0 else (i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
                M.add('frame', v, f)
                # rubberprofiel: smalle ring vlak voor het glas
                cxm, cym = (x0 + x1) / 2, (y0 + y1) / 2; ring2 = [(cxm + (x - cxm) * 0.985 - 0.0, cym + (y - cym) * 0.975) for x, y in ring]
                zr = sd * (zs - 0.035); v = [(x, y, zr) for x, y in ring] + [(x, y, zr) for x, y in ring2]
                M.add('rubber', v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) if sd > 0 else ((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)])
                zg = sd * (zs - 0.045)
            else:
                zg = sd * (zs + 0.006)
            g = [(x, y, zg) for x, y in ring]; M.add('glass', g, [tuple(range(n)) if sd > 0 else tuple(reversed(range(n)))])

def windscreen(M, lod):
    """voorruit: donker vlak op de neus volgt de livrei (body_color 'dark'); extra ruitenwissers en lampbehuizingen"""
    if not cabCar or lod == 2: return
    lights = LY.get('lights') or {}
    if NOSE in ('e320', 'ice4', 'am96', 'iceT', 'virm', 'icng', 'sb474', 'vectron', 'hle13', 'flirt'):  # 10.0: lampen van het vorige model op het oppervlak van de nieuwe neus leggen
        prof0 = profile(64)
        def inside(pt, poly):
            zq, yq_ = pt; c_ = False
            for i_ in range(len(poly)):
                (z1, y1), (z2, y2) = poly[i_], poly[i_ - 1]
                if (y1 > yq_) != (y2 > yq_) and zq < (z2 - z1) * (yq_ - y1) / (y2 - y1 + 1e-12) + z1: c_ = not c_
            return c_
        def on_nose(p_):
            x_, y_, z_ = p_; best = xN
            for k in range(1, 201):
                t2 = k / 200
                if inside((z_, y_), nose_section(t2, prof0)): best = xN + NL * t2
                else: break
            return (min(L / 2, best + NL / 400 + 0.04), y_, z_)
        lights = {k: [on_nose(q) for q in v] for k, v in lights.items() if isinstance(v, list)}
    if NOSE_R:  # tweede cabine: zelfde lampen gespiegeld
        lights = {k: list(v) + [(-q[0], q[1], q[2]) for q in v] for k, v in lights.items() if isinstance(v, list)}
    for (x, y, z) in lights.get('w', []):  # koplamp: zwarte behuizing + lens
        cyl(M, 'black', (x - 0.03, y, z), 'x', 0.11, 0.06, 18 if lod == 0 else 8)
        cyl(M, 'lampHead', (x + 0.005, y, z), 'x', 0.085, 0.02, 18 if lod == 0 else 8)
    for (x, y, z) in lights.get('r', []):
        cyl(M, 'black', (x - 0.03, y, z), 'x', 0.075, 0.06, 14 if lod == 0 else 6)
        cyl(M, 'lampTail', (x + 0.005, y, z), 'x', 0.055, 0.02, 14 if lod == 0 else 6)
    if lod == 0 and NOSE not in ('ice3', 'e320', 'ice4', 'iceT'):  # ruitenwissers (rustpositie onderaan de voorruit; ICE: verborgen onder de neuskap)
        ce = LY.get('cabEye') or [xN + 0.5, BY + 2.2]
        xw = min(L / 2 - 0.2, ce[0] + (1.4 if NOSE != 'ice3' else 2.6)); yw = BY + (0.52 if NOSE == 'smooth' else 0.5 if NOSE == 'm7' else 0.55 if NOSE == 'am96' else 0.7) * H
        for sd in (1, -1):
            box(M, 'black', xw, yw + 0.05, sd * 0.35, 0.03, 0.03, 0.75)
            cyl(M, 'black', (xw - 0.02, yw, sd * 0.72), 'x', 0.035, 0.06, 10)

# ------------------------------------------------------------------ deuren (omlijsting; het deurblad zelf is het DOOR-knooppunt)
def door_frames(M, lod):
    if lod == 2: return
    dh, dy = C['doorH'], C['doorY']
    for dx in C['doors']:
        for sd in (1, -1):
            zs = side_z(BY + dy + dh / 2) + 0.006; x0, x1, y0, y1 = dx - 0.70, dx + 0.70, BY + dy - 0.02, BY + dy + dh + 0.03
            ring = rrect_pts(x0, x1, y0, y1, 0.08, 4); ring2 = rrect_pts(x0 + 0.045, x1 - 0.045, y0 + 0.03, y1 - 0.045, 0.05, 4); n = len(ring)
            v = [(x, y, sd * zs) for x, y in ring] + [(x, y, sd * zs) for x, y in ring2]
            M.add('rubber', v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) if sd > 0 else ((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)])
            if lod == 0:  # instaptree (staal, antislip) onder de deur
                box(M, 'steel', dx, BY + dy - 0.06, sd * (zs + 0.06), 1.34, 0.04, 0.16)
                box(M, 'black', dx, BY + dy - 0.10, sd * (zs + 0.02), 1.30, 0.06, 0.06)

# ------------------------------------------------------------------ dak, onderbouw, koppeling, balg
def roof_equipment(M, lod):
    yt = BY + H
    if lod == 2: return
    if C['deck2']:  # M7: klimaatunits aan beide uiteinden (laag dakprofiel)
        for xx in (-L / 2 + 3.2, L / 2 - 3.2 - (NL if cabCar else 0)):
            rbox(M, 'roofgrey', xx, yt - 0.02, 0, 2.6, 0.24, 1.5, 0.08, 4 if lod == 0 else 1, col=COL['roof'])
            if lod == 0:
                for k in range(9): box(M, 'grille', xx - 1.0 + k * 0.25, yt + 0.105, 0, 0.12, 0.012, 1.3)
    elif C.get('kind') in ('loco', 'pc'):  # 10.0: loc/motorwagen: verlaagd dakkanaal met hoofdschakelaar, weerstanden en roosters
        span = (xN - 1.2) if NOSE_R else (xN - 1.2 + L / 2) / 2
        xc0 = 0 if NOSE_R else (xN - 1.2 - L / 2) / 2
        rbox(M, 'roofgrey', xc0, yt - 0.04, 0, 2 * span if NOSE_R else span * 2, 0.16, 1.5, 0.05, 3 if lod == 0 else 1, col=COL['roof'])
        if lod == 0:
            for k in range(14): box(M, 'grille', xc0 - 1.6 + k * 0.24, yt + 0.05, 0, 0.12, 0.012, 1.2)
            for xx in (-0.9, 0.9): cyl(M, 'ceramic', (xc0 + xx, yt + 0.12, 0.0), 'y', 0.08, 0.18, 12)
            cyl(M, 'steel', (xc0, yt + 0.24, 0.0), 'x', 0.03, 2.4, 8)
        for sd in (1, -1):  # zijroosters van de machinekamer
            if lod == 0:
                for k in range(3):
                    for j in range(7): box(M, 'grille', xc0 - 2.4 + k * 2.4, BY + 0.50 * H + j * 0.11, sd * (W / 2 + 0.006), 1.5, 0.05, 0.02)
    else:
        n_units = 1 if C['code'] in ('ice3m', 'ice3b', 'dhcm') else 1
        for k in range(n_units):
            xx = -L / 2 + 4.0
            rbox(M, 'roofgrey', xx, yt - 0.01, 0, 3.4, 0.3, 1.55, 0.12, 4 if lod == 0 else 1, col=COL['roof'])
            if lod == 0:
                for i in range(12): box(M, 'grille', xx - 1.45 + i * 0.26, yt + 0.145, 0, 0.13, 0.012, 1.3)
        if NOSE == 'smooth' or C['code'] == 'dhcm':  # Desiro ML: dakkappen over de tractie-uitrusting
            rbox(M, 'roofgrey', 1.5, yt - 0.03, 0, 9.0, 0.34, 1.9, 0.16, 6 if lod == 0 else 2, col=COL['body'])
        if lod == 0:  # antennes en dakleiding
            for xx in (-2.0, 3.0): cyl(M, 'black', (xx, yt + 0.12, 0.35), 'y', 0.02, 0.22, 8)
    if C['panto'] and lod <= 1:  # pantograafplatform + isolatoren (het spel tekent de beweegbare pantograaf)
        for px in C['panto']:
            box(M, 'roofgrey', px, yt + 0.02, 0, 2.6, 0.06, 1.7)
            for (ix, iz) in ((-0.9, 0.55), (-0.9, -0.55), (0.9, 0.55), (0.9, -0.55)):
                for k in range(4 if lod == 0 else 1): cyl(M, 'ceramic', (px + ix, yt + 0.08 + k * 0.05, iz), 'y', 0.07 if k % 2 == 0 else 0.05, 0.04, 12)

def underframe(M, lod):
    yb = BY; bg = sorted(C['bogies']); x_lo, x_hi = (bg[0] + 1.8, bg[-1] - 1.8) if len(bg) >= 2 else (-L / 2 + 2, L / 2 - 2)
    # kast onder de bak, verschillende maten (eigen indeling)
    if lod == 2:
        box(M, 'under', (x_lo + x_hi) / 2, yb - 0.25, 0, x_hi - x_lo, 0.45, W - 0.6, col=COL['under']); return
    x = x_lo; i = 0; sizes = [2.2, 1.4, 3.0, 1.8, 2.6, 1.2]
    while x < x_hi - 0.8:
        w_ = min(sizes[i % len(sizes)], x_hi - x - 0.2); h_ = 0.42 + 0.12 * ((i * 7) % 3) / 2
        rbox(M, 'under', x + w_ / 2, yb - h_ / 2 - 0.02, 0, w_, h_, W - 0.7 - 0.2 * (i % 2), 0.03, 2 if lod == 0 else 1, col=COL['under'])
        if lod == 0:
            for k in range(int(w_ / 0.3)): box(M, 'grille', x + 0.15 + k * 0.3, yb - h_ / 2 - 0.02, 0, 0.02, h_ * 0.7, W - 0.68 - 0.2 * (i % 2))
        x += w_ + 0.25; i += 1
    if lod == 0:  # kabelgoten en hoofdluchtleiding langs de bak
        xa, xb = -L / 2 + 1.5, (xN - 0.6) if cabCar else L / 2 - 1.5  # niet onder de (opgetrokken) neus uit
        for sd in (1, -1):
            box(M, 'black', (xa + xb) / 2, yb - 0.06, sd * (W / 2 - 0.42), xb - xa, 0.06, 0.08)
            cyl(M, 'steel', ((xa + xb) / 2, yb - 0.12, sd * (W / 2 - 0.55)), 'x', 0.025, xb - xa, 8)
    if VELARO or C['code'].startswith(('ice3', 'ice4', 'e320')):  # ICE/Velaro: doorlopende schorten tussen de draaistellen
        for sd in (1, -1): box(M, 'paint', (x_lo + x_hi) / 2, yb - 0.25, sd * (W / 2 - 0.08), x_hi - x_lo + 0.6, 0.5, 0.03, col=COL['body'])

def gangway(M, lod):
    if not C['gangway'] or lod == 2: return
    for end in ((-1,) if cabCar else (-1, 1)):
        x0 = end * L / 2; hb = H * (0.62 if C['deck2'] else 0.78); yc = BY + 0.1 + hb / 2
        nrib = 7 if lod == 0 else 2
        for k in range(nrib):
            x = x0 + end * (0.04 + k * 0.055); w = W * 0.74 - (0.03 if k % 2 else 0)
            rbox(M, 'rubber', x, yc, 0, 0.05, hb - (0.03 if k % 2 else 0), w, 0.12, 3 if lod == 0 else 1)
        box(M, 'black', x0 + end * 0.43, yc, 0, 0.04, hb * 0.98, W * 0.76)

def coupler(M, lod):
    if not cabCar or lod == 2: return
    x0 = L / 2; y = 0.95  # koppelhoogte boven de spoorstaaf (≈ 0,95 m)
    if VELARO:  # Scharfenberg achter een neusklep: alleen de naad van de klep
        return
    if C.get('kind') == 'loco':  # 10.0: UIC-buffers (1,75 m uit elkaar, ±1,06 m hoog) en schroefkoppeling aan beide kopse kanten
        for sx in ((1, -1) if NOSE_R else (1,)):
            xe = sx * (L / 2 - 0.05)
            box(M, 'black', xe - sx * 0.12, 1.02, 0, 0.22, 0.45, W - 0.25)  # buffervrijbalk
            for zb in (0.875, -0.875):
                cyl(M, 'steel', (xe + sx * 0.18, 1.06, zb), 'x', 0.09, 0.45, 12)
                cyl(M, 'black', (xe + sx * 0.42, 1.06, zb), 'x', 0.2, 0.05, 20 if lod == 0 else 10)
            if lod == 0:
                box(M, 'steel', xe + sx * 0.2, 1.02, 0, 0.35, 0.08, 0.1)  # trekhaak
                cyl(M, 'steel', (xe + sx * 0.36, 0.98, 0), 'x', 0.025, 0.3, 8)  # schroefspanner
                for zh in (0.35, -0.35): cyl(M, 'black', (xe + sx * 0.25, 0.8, zh), 'x', 0.025, 0.4, 8)  # luchtslangen
        return
    if C.get('kind') == 'pc':  # TGV: koppeling achter de neusklep
        return
    cyl(M, 'black', (x0 - 0.25, y, 0), 'x', 0.09, 0.9, 12)
    rbox(M, 'steel', x0 + 0.22, y, 0, 0.22, 0.34, 0.36, 0.04, 3)
    cyl(M, 'black', (x0 + 0.34, y + 0.05, 0), 'x', 0.07, 0.04, 14)
    box(M, 'black', x0 + 0.33, y - 0.1, 0.1, 0.04, 0.06, 0.06)

# ------------------------------------------------------------------ draaistellen (statisch deel; wielstellen apart)
WAGON = C.get('kind') == 'wagon'  # RC2+: goederenwagens (eigen opbouw, zie build_wagon)
WB = 0.9 if WAGON else (LY.get('wb') or 1.25)  # Y25-draaistel: wielbasis 1,8 m
AR = C['axleR']
def bogie(M, xc, lod, leading=False):
    yb = AR; zf = 1.0  # zijbalken buiten de wielen
    if lod == 2:
        box(M, 'bogie', xc, yb + 0.12, 0, 2 * WB + 0.9, 0.36, 2.2, col=(0.06, 0.065, 0.07)); return
    g = (0.05, 0.055, 0.06)
    for sd in (1, -1):
        # zijbalk: verlaagd in het midden (fish-belly), eigen profiel
        z = sd * zf; pts = [(-WB - 0.55, yb + 0.05), (-WB + 0.25, yb + 0.05), (-0.55, yb - 0.10), (0.55, yb - 0.10), (WB - 0.25, yb + 0.05), (WB + 0.55, yb + 0.05),
                            (WB + 0.55, yb + 0.30), (WB - 0.25, yb + 0.30), (0.55, yb + 0.18), (-0.55, yb + 0.18), (-WB + 0.25, yb + 0.30), (-WB - 0.55, yb + 0.30)]
        n = len(pts); hw = 0.08
        v = [(xc + x, y, z - hw) for x, y in pts] + [(xc + x, y, z + hw) for x, y in pts]
        bot = list(range(6)); top = list(range(6, 12))
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        # zijvlakken als driehoekswaaier per helft (concaaf → vierhoeken tussen onder- en bovenrand)
        for i in range(5):
            a, b = bot[i], bot[i + 1]; c_, d = top[(5 - i)], top[(5 - i - 1)] if False else top[(4 - i)]
            f.append((a, b, 11 - i - 1, 11 - i)); f.append((n + a, n + 11 - i, n + 11 - i - 1, n + b))
        M.add('bogie', v, f, [g] * len(v))
        for ax in (-WB, WB):  # aslagerhuis, schroefveren, dempers
            rbox(M, 'bogie', xc + ax, yb, z, 0.34, 0.26, 0.24, 0.05, 2 if lod == 0 else 1, col=g)
            cyl(M, 'steel', (xc + ax, yb, z + sd * 0.13), 'z', 0.075, 0.04, 14 if lod == 0 else 6)
            if lod == 0:
                for dxs in (-0.24, 0.24): helix(M, 'spring', (xc + ax + dxs, yb + 0.25, z), 0.07, 0.2, 4.5, 0.016)
                cyl(M, 'black', (xc + ax + sd * 0.0 + 0.42 * (1 if ax < 0 else -1), yb + 0.2, z + sd * 0.12), 'y', 0.035, 0.22, 8)
        # luchtvering (secundair) en verticale demper
        cyl(M, 'rubber', (xc, yb + 0.34, sd * 0.95), 'y', 0.24, 0.16, 18 if lod == 0 else 8)
        if lod == 0:
            cyl(M, 'spring', (xc + 0.45, yb + 0.3, sd * 1.12), 'y', 0.04, 0.3, 8)
            box(M, 'black', xc - 0.6, yb + 0.02, sd * 1.13, 0.35, 0.18, 0.05)  # remeenheid
    box(M, 'bogie', xc, yb + 0.12, 0, 0.5, 0.22, 2.0, col=g)  # dwarsbalk
    if lod == 0:
        for ax in (-WB, WB): box(M, 'bogie', xc + ax * 0.55, yb + 0.05, 0, 0.14, 0.12, 1.7, col=g)  # remtraverse
    if leading and lod == 0:  # baanruimer
        for sd in (1, -1): box(M, 'black', xc + WB + 0.62, 0.16, sd * 0.72, 0.06, 0.18, 0.26)

def wheelset(M, lod=0):
    seg = 28 if lod == 0 else 12; gauge = 0.75
    for sd in (1, -1):
        cyl(M, 'wheel', (0, 0, sd * gauge), 'z', AR, 0.13, seg)
        cyl(M, 'steel', (0, 0, sd * (gauge - 0.075)), 'z', AR + 0.03, 0.025, seg)  # flens
        if not WAGON: cyl(M, 'brakeDisc', (0, 0, sd * (gauge - 0.11)), 'z', AR * 0.62, 0.05, seg)
        else: cyl(M, 'steel', (0, 0, sd * (gauge - 0.11)), 'z', AR * 0.55, 0.06, seg)  # naaf (blokrem, geen schijven)
    cyl(M, 'steel', (0, 0, 0), 'z', 0.085, 2 * gauge + 0.2, 12)
    if not WAGON:
        for sd in (1, -1): cyl(M, 'brakeDisc', (0, 0, sd * 0.32), 'z', AR * 0.72, 0.09, seg)  # asgemonteerde remschijven

def door_leaf(M):
    w, h = 0.65, C['doorH']; c = COL['body']
    box(M, 'paint', 0, 0, 0, w * 2, h, 0.035, col=c)
    ring = rrect_pts(-w + 0.14, w - 0.14, h * 0.05, h / 2 - 0.12, 0.08); n = len(ring)
    M.add('glass', [(x, y, 0.019) for x, y in ring], [tuple(range(n))])
    ring2 = rrect_pts(-w + 0.12, w - 0.12, h * 0.05 - 0.02, h / 2 - 0.10, 0.09)
    M.add('rubber', [(x, y, 0.0185) for x, y in ring2] + [(x, y, 0.0185) for x, y in ring], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    box(M, 'black', 0, 0, 0.019, 0.025, h - 0.06, 0.01)
    if C['stripes']:
        s = C['stripes'][0]
        if s['y'] + s['h'] > C['doorY']: box(M, 'paint', 0, -h / 2 + max(0, s['y'] - C['doorY']) + s['h'] / 2, 0.0185, w * 2, s['h'], 0.004, col=srgb(s['c']))

# ------------------------------------------------------------------ opbouw per LOD
# ------------------------------------------------------------------ RC2+: goederenwagens (eigen modellen; maten benaderd uit openbare typebladen en foto's)
WAGK = C.get('wag') or 'container'
if WAGK == 'mixed': WAGK = 'container'
FR = srgb('#2a2d31'); RUST = srgb('#5b3b2c')
def ribs_x(M, m, x0, x1, y0, y1, z, step, depth, w, col, lod):
    """verticale ribben/golving op een zijwand (z = buitenvlak, teken = richting naar buiten)"""
    if lod == 2: return
    n = max(1, int((x1 - x0) / (step if lod == 0 else step * 3)))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; box(M, m, x, (y0 + y1) / 2, z + math.copysign(depth / 2, z), w, y1 - y0, depth, col)
def y25(M, xc, lod):
    """Y25-goederendraaistel: zijramen met aslagerhuizen, schroefveren (Lenoir), remblokken, dwarsbalk"""
    g = (0.05, 0.052, 0.055); yb = AR
    for sd in (1, -1):
        z = sd * 0.98
        box(M, 'bogie', xc, yb + 0.16, z, 2 * WB + 0.55, 0.16, 0.14, col=g)  # bovenrand zijraam
        if lod < 2:
            box(M, 'bogie', xc, yb - 0.02, z, 0.9, 0.12, 0.14, col=g)  # onderrand (driehoek naar het midden)
            for sx in (-1, 1): box(M, 'bogie', xc + sx * 0.5, yb + 0.07, z, 0.12, 0.26, 0.14, col=g)
            for ax in (-WB, WB):
                rbox(M, 'bogie', xc + ax, yb, z, 0.30, 0.30, 0.22, 0.04, 2 if lod == 0 else 1, col=g)  # aslagerhuis
                cyl(M, 'steel', (xc + ax, yb, z + sd * 0.12), 'z', 0.08, 0.03, 12 if lod == 0 else 6)
                if lod == 0:
                    for dz in (-0.05, 0.05):
                        helix(M, 'spring', (xc + ax, yb + 0.2, z + dz), 0.05, 0.16, 4, 0.014)
                        helix(M, 'spring', (xc + ax, yb + 0.2, z + dz), 0.028, 0.16, 5, 0.01)  # binnenveer (Y25: dubbele schroefveer)
                    cyl(M, 'steel', (xc + ax - math.copysign(0.24, ax), yb - 0.02, z - sd * 0.22), 'x', 0.018, 0.5, 8)  # remstang naar het remblok
                    box(M, 'black', xc + ax - math.copysign(0.48, ax), yb - 0.02, z - sd * 0.22, 0.09, 0.32, 0.1)  # remblok
    box(M, 'bogie', xc, yb + 0.14, 0, 0.42, 0.26, 2.0, col=g)  # dwarsbalk met taats
    if lod == 0:
        for ax in (-WB, WB): box(M, 'bogie', xc + ax * 0.52, yb - 0.02, 0, 0.08, 0.08, 1.5, col=g)  # remdriehoek
def wagon_ends(M, lod, yf):
    """kopse kanten: buffers, schroefkoppeling, luchtleiding, kopbalk, treeplanken en handgrepen"""
    for sx in (1, -1):
        xe = sx * (L / 2 - 0.35)
        box(M, 'frame', xe, yf - 0.12, 0, 0.3, 0.4, W - 0.1)  # kopbalk
        for zb in (0.875, -0.875):
            cyl(M, 'black', (xe + sx * 0.12, 1.06, zb), 'x', 0.17, 0.22, 4 if lod == 2 else 24 if lod == 0 else 12)  # bufferhuls (vierkant bij LOD2)
            cyl(M, 'steel', (xe + sx * 0.3, 1.06, zb), 'x', 0.09, 0.18, 10 if lod < 2 else 4)
            cyl(M, 'black', (xe + sx * 0.4, 1.06, zb), 'x', 0.22, 0.04, 32 if lod == 0 else 8)  # bufferschotel
            if lod == 0: torus_ring(M, 'steel', (xe + sx * 0.3, 1.06, zb), 'x', 0.1, 0.012, 16, 5)  # kraag van de bufferplunjer
        if lod == 2: continue
        box(M, 'steel', xe + sx * 0.25, 1.02, 0, 0.3, 0.08, 0.1)  # trekhaak
        if lod == 0:
            cyl(M, 'steel', (xe + sx * 0.42, 0.96, 0), 'x', 0.025, 0.28, 8)  # schroefspanner
            torus_ring(M, 'steel', (xe + sx * 0.56, 0.9, 0), 'z', 0.08, 0.016, 12, 5)  # beugel
            for zh in (0.42, -0.42): cyl(M, 'rubber', (xe + sx * 0.3, 0.86, zh), 'x', 0.025, 0.45, 8)  # hoofdluchtleiding
            for zs in (1.2, -1.2):  # rangeerdersbordes: treeplank + handgreep (UIC 535)
                box(M, 'frame', xe - sx * 0.25, 0.42, zs, 0.45, 0.04, 0.3)
                cyl(M, 'chrome' if False else 'steel', (xe - sx * 0.05, 1.35, zs + math.copysign(0.08, zs)), 'y', 0.018, 0.7, 6)
def wagon_frame(M, lod, yf):
    """onderstel: langsliggers (I-profiel), dwarsdragers, remcilinder, handrem"""
    for sd in (1, -1):
        box(M, 'frame', 0, yf - 0.2, sd * 1.32, L - 0.7, 0.36, 0.06)
        if lod == 0:
            box(M, 'frame', 0, yf - 0.02, sd * 1.28, L - 0.7, 0.04, 0.16); box(M, 'frame', 0, yf - 0.38, sd * 1.28, L - 0.7, 0.04, 0.16)
    if lod < 2:
        for i in range(-3, 4): box(M, 'frame', i * L / 8.5, yf - 0.25, 0, 0.12, 0.26, 2.5)
        cyl(M, 'black', (L * 0.12, yf - 0.55, 0.4), 'x', 0.18, 0.5, 12)  # remcilinder
        box(M, 'black', -L * 0.08, yf - 0.5, -0.3, 0.7, 0.35, 0.45)  # luchtketel/regelklep
        torus_ring(M, 'black', (L / 2 - 0.9, yf + 0.25, 1.38), 'z', 0.2, 0.02, 16 if lod == 0 else 8, 5)  # handremwiel
    if lod == 0:  # hoofdluchtleiding over de volle lengte, remstangenwerk naar beide draaistellen, opschriftplaten (zonder logo's)
        cyl(M, 'steel', (0, yf - 0.32, 0.62), 'x', 0.03, L - 1.0, 12)
        for sx in (1, -1): cyl(M, 'steel', (sx * L * 0.22, yf - 0.5, 0.25), 'x', 0.022, L * 0.36, 10)
        for sd in (1, -1):
            for xs in (-L * 0.3, L * 0.3): box(M, 'black', xs, yf - 0.2, sd * 1.355, 0.9, 0.22, 0.01)
def build_wagon(M, lod):
    yf = BY + 0.05; sx_ = 0.0  # bovenkant laadvloer/onderstel
    wagon_frame(M, lod, yf); wagon_ends(M, lod, yf)
    if WAGK == 'container':  # Sgns-containerwagen: lange ruggengraat, opzetpennen; 40'-container + 20'-container
        box(M, 'frame', 0, yf - 0.05, 0, L - 0.8, 0.12, 2.0)
        if lod < 2:
            for x in (-L / 2 + 0.7, -L / 2 + 6.9, -L / 2 + 13.1, L / 2 - 0.7):
                for zz in (1.15, -1.15): box(M, 'steel', x, yf + 0.04, zz, 0.16, 0.08, 0.16)
        for (xc, ln, col) in ((-L / 2 + 0.75 + 6.095, 12.19, srgb('#1f4e8c')), (-L / 2 + 13.15 + 3.03, 6.06, srgb('#b33a25'))):
            y0 = yf + 0.08; hh = 2.59; ww = 2.44
            box(M, 'paint', xc, y0 + hh / 2, 0, ln - 0.04, hh, ww - 0.04, col)
            for zs in (1, -1): ribs_x(M, 'paint', xc - ln / 2 + 0.3, xc + ln / 2 - 0.3, y0 + 0.12, y0 + hh - 0.12, zs * (ww / 2 - 0.02), 0.28, 0.035, 0.1, col, lod)
            if lod < 2:
                for cx_ in (xc - ln / 2 + 0.09, xc + ln / 2 - 0.09):  # hoekstukken en randen
                    for zc in (ww / 2 - 0.09, -ww / 2 + 0.09):
                        for yc in (y0 + 0.06, y0 + hh - 0.06): box(M, 'frame', cx_, yc, zc, 0.18, 0.12, 0.18)
                for yc in (y0 + 0.05, y0 + hh - 0.05):
                    for zc in (ww / 2 - 0.05, -ww / 2 + 0.05): box(M, 'paint', xc, yc, zc, ln, 0.1, 0.1, tuple(c * 0.8 for c in col))
                if lod == 0:  # deurzijde: 4 sluitstangen
                    xd = xc + ln / 2 + 0.005
                    for zr in (-0.9, -0.35, 0.35, 0.9): cyl(M, 'steel', (xd, y0 + hh / 2, zr), 'y', 0.02, hh - 0.25, 6)
    elif WAGK == 'cover':  # wagen met schuifwanden: 4 geribde schuifwanden per zijde, ronde kap, kopwanden met ribben
        col = srgb('#9aa1a7'); top = BY + H; y0 = yf + 0.02
        box(M, 'paint', 0, (y0 + top - 0.4) / 2, 0, L - 1.0, top - 0.4 - y0, W - 0.12, col)
        k = 4; seg = (L - 1.2) / k
        for i in range(k):
            xc = -L / 2 + 0.6 + seg * (i + 0.5)
            for zs in (1, -1):
                box(M, 'paint', xc, (y0 + top - 0.45) / 2, zs * (W / 2 - 0.03), seg - 0.06, top - 0.5 - y0, 0.05, col)
                ribs_x(M, 'paint', xc - seg / 2 + 0.15, xc + seg / 2 - 0.15, y0 + 0.1, top - 0.6, zs * (W / 2), 0.32, 0.03, 0.07, tuple(c * 0.92 for c in col), lod)
                if lod == 0: box(M, 'black', xc + seg / 2 - 0.25, y0 + 1.1, zs * (W / 2 + 0.04), 0.06, 0.3, 0.04)  # handgreep schuifwand
        if lod < 2:
            for zs in (1, -1): box(M, 'frame', 0, top - 0.48, zs * (W / 2 + 0.02), L - 1.0, 0.1, 0.06)  # bovenrail
        nseg = 16 if lod == 0 else 8; R_ = (W - 0.12) / 2  # kap (boogdak)
        v = []; f = []
        for i in range(nseg + 1):
            a = PI * i / nseg; zq = R_ * math.cos(a); yq = top - 0.45 + 0.4 * math.sin(a) ** 0.8
            v += [(-L / 2 + 0.5, yq, zq), (L / 2 - 0.5, yq, zq)]
        for i in range(nseg): f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
        M.add('roofgrey', v, f, [srgb('#7d848a')] * len(v))
        for sx in (1, -1):  # kopwanden met staanders
            box(M, 'paint', sx * (L / 2 - 0.5), (y0 + top) / 2, 0, 0.06, top - y0 - 0.1, W - 0.12, col)
            if lod < 2:
                for zr in (-0.9, -0.3, 0.3, 0.9): box(M, 'frame', sx * (L / 2 - 0.47), (y0 + top - 0.4) / 2, zr, 0.06, top - 0.5 - y0, 0.1)
    elif WAGK == 'tank':  # ketelwagen: korte ketel met gewelfde bodems, banden, dom, looppad met leuning, ladders
        col = srgb('#c9ccce'); R_ = 1.42; yc = yf + 0.15 + R_; ln = L - 2.4; seg = 28 if lod == 0 else 12 if lod == 1 else 8
        cyl(M, 'paint', (0, yc, 0), 'x', R_, ln, seg, col=col, cap=False)
        for sx in (1, -1):  # gewelfde bodem (benaderde korfboog)
            rings = 5 if lod == 0 else 2; v = []; f = []
            for j in range(rings + 1):
                t = j / rings; rr = R_ * math.cos(t * PI / 2) ** 0.6; xq = sx * (ln / 2 + 0.42 * math.sin(t * PI / 2))
                for i in range(seg): a = 2 * PI * i / seg; v.append((xq, yc + rr * math.sin(a), rr * math.cos(a)))
            for j in range(rings):
                for i in range(seg):
                    a, b = j * seg + i, j * seg + (i + 1) % seg; f.append((a, b, b + seg, a + seg) if sx > 0 else (a, a + seg, b + seg, b))
            M.add('paint', v, f, None, [col] * len(f))
        if lod < 2:
            for xb in (-ln / 2 + 0.4, -ln / 6, ln / 6, ln / 2 - 0.4): cyl(M, 'paint', (xb, yc, 0), 'x', R_ + 0.02, 0.1, seg, col=tuple(c * 0.85 for c in col))  # ketelbanden
            for xs in (-ln / 3, ln / 3):  # zadels op het onderstel
                for zs in (1, -1): box(M, 'frame', xs, yf + 0.3, zs * 0.75, 0.3, 0.5, 0.25)
            cyl(M, 'paint', (0, yc + R_ + 0.12, 0), 'y', 0.4, 0.3, 18 if lod == 0 else 8, col=col)  # dom
            cyl(M, 'black', (0, yc + R_ + 0.3, 0), 'y', 0.33, 0.06, 18 if lod == 0 else 8)  # mangatdeksel
            box(M, 'grille', 0, yc + R_ + 0.04, 0, 2.6, 0.04, 0.7)  # looppad
            if lod == 0:
                for zs in (1, -1):
                    cyl(M, 'steel', (0, yc + R_ + 1.0, zs * 0.55), 'x', 0.02, 2.6, 6)  # leuning
                    for xq in (-1.2, 0, 1.2): cyl(M, 'steel', (xq, yc + R_ + 0.52, zs * 0.55), 'y', 0.018, 0.95, 6)
                    for k_ in range(8): box(M, 'steel', 1.45, yf + 0.3 + k_ * (yc + R_ - yf - 0.3) / 8, zs * (R_ * 0.75), 0.04, 0.03, 0.35)  # ladder
                    for dz in (-0.17, 0.17): cyl(M, 'steel', (1.45, (yf + 0.3 + yc + R_) / 2, zs * R_ * 0.75 + dz), 'y', 0.018, yc + R_ - yf - 0.3, 6)
                cyl(M, 'black', (0, yf - 0.1, 0), 'y', 0.12, 0.5, 10)  # bodemklep
                for zs in (1, -1): box(M, 'paint', 2.4, yc + 0.2, zs * (R_ + 0.01), 0.4, 0.3, 0.01, srgb('#f07c00'))  # oranje gevarenbord (blanco)
    else:  # open wagen (Eanos): wanden met staanders, bovenrand, zijdeuren, steenkoollading
        col = RUST; top = yf + 2.05; y0 = yf + 0.02
        for zs in (1, -1): box(M, 'paint', 0, (y0 + top) / 2, zs * (W / 2 - 0.04), L - 0.9, top - y0, 0.06, col)
        for sx in (1, -1): box(M, 'paint', sx * (L / 2 - 0.47), (y0 + top) / 2, 0, 0.06, top - y0, W - 0.1, col)
        box(M, 'paint', 0, y0 + 0.02, 0, L - 0.9, 0.05, W - 0.1, tuple(c * 0.7 for c in col))  # vloer
        if lod < 2:
            n = 12
            for i in range(n + 1):
                x = -L / 2 + 0.45 + (L - 0.9) * i / n
                for zs in (1, -1): box(M, 'paint', x, (y0 + top) / 2, zs * (W / 2 + 0.01), 0.12, top - y0, 0.08, tuple(c * 0.85 for c in col))
            for zs in (1, -1):
                box(M, 'frame', 0, top + 0.03, zs * (W / 2), L - 0.85, 0.08, 0.12)  # bovenrand
                if lod == 0:
                    for xd in (-L / 4, L / 4): box(M, 'black', xd, (y0 + top) / 2, zs * (W / 2 + 0.06), 1.6, 0.06, 0.03)  # deurscharnierband
            nb = 10 if lod == 0 else 4; v = []; f = []  # lading: steenkoolhoop (golvend, onder de rand)
            for i in range(nb + 1):
                for j in range(5):
                    xq = -L / 2 + 0.55 + (L - 1.1) * i / nb; zq = -(W / 2 - 0.12) + (W - 0.24) * j / 4
                    yq = top - 0.35 + 0.25 * math.sin(PI * j / 4) * (0.8 + 0.2 * math.sin(i * 1.7))
                    v.append((xq, yq, zq))
            for i in range(nb):
                for j in range(4): a = i * 5 + j; f.append((a, a + 1, a + 6, a + 5))
            M.add('black', v, f)

def empty(name, parent=None):
    o = bpy.data.objects.new(name, None); scn.collection.objects.link(o); o.parent = parent; return o

root = empty(TID + ':' + CODE)
LODS = []
LOD0 = (256, 0.2) if TID in ('tgv_duplex', 'ouigo') else (192, 0.25)  # 10.0 TE5: dubbeldeks-TGV fijner (grote, sterk gebogen dakflanken)
for lod, (nring, dx) in enumerate((LOD0, (64, 0.8), (24, 3.0))):
    grp = empty('LOD%d' % lod, root); M = Mesh()
    if WAGON:  # RC2+: goederenwagen
        build_wagon(M, lod); objs = M.build('body%d' % lod, grp); D = Mesh()
        for xb in C['bogies']: y25(D, xb, lod)
        objs += D.build('det%d' % lod, grp); LODS.append((grp, objs)); continue
    build_body(M, nring, dx, lod)
    objs = M.build('body%d' % lod, grp)
    body_obj = [o for o in objs if o.data.materials[0].name == 'paint'][0]
    if WINS and lod == 0:  # echte raamopeningen (boolean)
        nf0 = len(body_obj.data.polygons); keep = body_obj.data.copy()
        cut = window_cutters(); mod = body_obj.modifiers.new('ramen', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'
        bpy.context.view_layer.objects.active = body_obj; bpy.ops.object.modifier_apply(modifier='ramen'); bpy.data.objects.remove(cut)
        body_obj.data.validate(); ok_ = len(body_obj.data.polygons) >= nf0 * 0.5
        # 10.0 RC: EXACT kan bij sommige rompen (ICNG) alles wegsnijden; FAST gaf dan een ongeldige mesh die de exporter
        # weglaat (wagenbak verdwenen). Volgorde: EXACT hole-tolerant -> FAST; na elke poging validate(); anders romp zonder openingen.
        for solver, tol in (('EXACT', True), ('FAST', False)):
            if ok_: break
            print('RW98 WARN boolean faalde:', nf0, '->', len(body_obj.data.polygons), '- opnieuw met', solver, 'hole_tolerant' if tol else '', '(punten samengevoegd)')
            body_obj.data = keep.copy(); bm_ = bmesh.new(); bm_.from_mesh(body_obj.data)
            bmesh.ops.remove_doubles(bm_, verts=bm_.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm_, faces=bm_.faces); bm_.to_mesh(body_obj.data); bm_.free()
            cut = window_cutters(); mod = body_obj.modifiers.new('ramen', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = solver
            if tol: mod.use_hole_tolerant = True
            bpy.ops.object.modifier_apply(modifier='ramen'); bpy.data.objects.remove(cut)
            invalid = body_obj.data.validate(); ok_ = len(body_obj.data.polygons) >= nf0 * 0.5 and not (solver == 'FAST' and invalid)
        if not ok_: print('RW98 WARN boolean faalde volledig: romp zonder raamopeningen'); body_obj.data = keep; BOOL_OK = False
        else: bpy.data.meshes.remove(keep)
    D = Mesh(); window_details(D, lod); windscreen(D, lod); door_frames(D, lod); roof_equipment(D, lod); underframe(D, lod); gangway(D, lod); coupler(D, lod)
    for i, xb in enumerate(C['bogies']): bogie(D, xb, lod, leading=cabCar and xb == max(C['bogies']))
    objs += D.build('det%d' % lod, grp)
    LODS.append((grp, objs))

ws = empty('WHEELSET', root); M = Mesh(); wheelset(M); M.build('ws', ws)
if C['doors']: dr = empty('DOOR', root); M = Mesh(); door_leaf(M); M.build('door', dr)

# ------------------------------------------------------------------ omgevingsocclusie in de vertexkleuren (Cycles-bake, LOD0)
if not NOBAKE:
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 48; scn.cycles.device = 'CPU'
    world = bpy.data.worlds.new('w'); scn.world = world
    for ob in LODS[0][1]:
        me = ob.data
        if not me.color_attributes.get('Col'): continue
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', me.color_attributes['Col'].domain); me.color_attributes.active_color = ao
        for o in bpy.context.view_layer.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob
        # alleen LOD0 + wielstellen zichtbaar voor de occlusie
        for g, os_ in LODS[1:]:
            for o in os_: o.hide_render = True
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS', margin=0)
        col = me.color_attributes['Col']
        for i in range(len(col.data)):
            a = ao.data[i].color[0]; k = 0.35 + 0.65 * min(1.0, a * 1.08)
            c = col.data[i].color; col.data[i].color = (c[0] * k, c[1] * k, c[2] * k, 1)
        me.color_attributes.remove(me.color_attributes['AO']); me.color_attributes.active_color = me.color_attributes['Col']
    for g, os_ in LODS[1:]:
        for o in os_: o.hide_render = False

# ------------------------------------------------------------------ extras + export
tri = lambda objs: sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
extras = {'id': TID + ':' + CODE, 'train': TID, 'car': CODE, 'name': S['name'], 'lengthM': L, 'widthM': W, 'heightM': round(BY + H, 3),
          'lods': [{'name': 'LOD%d' % i, 'triangles': tri(o), 'switchM': [0, 70, 220][i]} for i, (g, o) in enumerate(LODS)],
          'lights': LY.get('lights') or {'w': [], 'r': []}, 'noseStartX': xN, 'cabEye': LY.get('cabEye'), 'wheelR': AR, 'bogies': C['bogies'], 'wb': WB,
          'windows': WINS, 'doors': [{'x': dx, 'y': BY + C['doorY'], 'h': C['doorH'], 'w': 1.3, 'z': round(W / 2 + 0.018, 3)} for dx in C['doors']],
          'license': 'CC0-1.0', 'copyright': 'RailWorld Europe – eigen model (CC0)', 'blender': bpy.app.version_string,
          'provenance': 'Eigen model, gebouwd met Blender (tools/blender/train98.py); vorm benaderd uit openbare foto\'s, maten uit data/trains.json. Geen externe 3D-data.'}
root['rw98'] = json.dumps(extras)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_extras=True, export_yup=True, export_apply=True,
                          export_colors=True, export_normals=True, export_materials='EXPORT', export_cameras=False, export_lights=False)
print('RW98 OK', OUT, [l['triangles'] for l in extras['lods']])

if PREVIEW:  # snelle controlebeelden (Cycles, CPU): driekwart voor + zijkant
    for g, os_ in LODS[1:]:
        for o in os_: o.hide_render = True
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 24; scn.cycles.use_denoising = False; scn.render.resolution_x = 1280; scn.render.resolution_y = 720
    w = bpy.data.worlds.new('sky') if not scn.world else scn.world; scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.62, 0.72, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); scn.collection.objects.link(sun)
    gp = bpy.data.meshes.new('g'); gp.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', gp); scn.collection.objects.link(go)
    gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.25, 0.24, 0.22, 1); go.data.materials.append(gm)
    for bx in C['bogies']:  # wielstellen op hun plaats voor het beeld
        for ax in (-WB, WB):
            for o in [o for o in bpy.data.objects if o.parent and o.parent.name == 'WHEELSET']:
                c = o.copy(); c.parent = None; c.location = (bx + ax, 0, AR); scn.collection.objects.link(c)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam; cam.data.lens = 35
    for tag, loc, tgt in (('front', (L / 2 + 9, -7.5, 2.6), (L / 2 - 4, 0, 1.8)), ('side', (0, -14, 2.2), (0, 0, 1.8)), ('bogie', (C['bogies'][0] + 1.5, -4.2, 0.9), (C['bogies'][0], 0, 0.6)), ('roof', (xN - 4, -5, BY + H + 2.2), (xN + 0.5, 0, BY + H - 0.3))):
        cam.location = loc; d = Vector(tgt) - Vector(loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scn.render.filepath = PREVIEW.replace('.png', '_' + tag + '.png'); bpy.ops.render.render(write_still=True)
    print('RW98 PREVIEW', PREVIEW)
