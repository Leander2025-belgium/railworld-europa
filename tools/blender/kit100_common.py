# RailWorld Europe 10.0 – gedeelde Blender-hulpfuncties voor de eigen kits (eigen werk, CC0)
# Profielextrusie met afronding, afgeronde dozen, cilinders, materialen met vertexkleur, objecten met naar buiten gerichte normalen.
import bpy, bmesh, math, sys
PI = math.pi
scn = bpy.context.scene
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

