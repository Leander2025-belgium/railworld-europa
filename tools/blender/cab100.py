# RailWorld Europe 10.0 Train Experience 5.0 – stuurcabinekit (eigen werk, CC0): machinistenstoel, plafondpaneel met spots,
# ventilatieroosters en luidspreker, gestoffeerde lessenaarrand met stiknaad. Geplaatst door src/trains/cab100.js.
# blender -b --factory-startup -P tools/blender/cab100.py -- <uit.glb> [--preview uit.png]
# Spelstelsel: x = rijrichting, y = omhoog, z = opzij. Maten: zitting 0,62 m boven de cabinevloer (zoals cab.js), stoel kijkt naar +x.
import bpy, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
from kit100_common import *  # noqa
scn = bpy.context.scene
FAB = material('fabric', 0.9); SHELL = material('shell', 0.5, 0.05); LIGHT = material('light', 0.4, 0.0, emis=3.0)
W1 = (1, 1, 1); SEAM = (0.62, 0.62, 0.62); BLK = (0.05, 0.05, 0.06); GRY = (0.22, 0.23, 0.25); AL = (0.72, 0.74, 0.77); PL = (0.86, 0.87, 0.86)

# ---- machinistenstoel (oorsprong = vloer onder het zitvlak-midden; zitting 0,62 m; kijkt naar +x)
fab = []; sh = []
cush = [(-0.24, 0.58), (0.22, 0.58), (0.27, 0.60), (0.27, 0.66), (0.20, 0.685), (-0.20, 0.68), (-0.25, 0.65)]
fab.append((*extrude(cush, 0.50, 0.05), W1))
for s in (-1, 1): fab.append((*extrude([(-0.22, 0.66), (0.22, 0.66), (0.24, 0.72), (-0.22, 0.72)], 0.07, 0.03, s * 0.22), W1))  # zijwangen zitting
back = [(-0.30, 0.70), (-0.22, 0.70), (-0.26, 1.00), (-0.31, 1.26), (-0.36, 1.27), (-0.37, 1.20), (-0.34, 0.98), (-0.33, 0.74)]
fab.append((*extrude(back, 0.50, 0.06), W1))
for s in (-1, 1): fab.append((*extrude([(-0.33, 0.78), (-0.24, 0.78), (-0.27, 1.12), (-0.35, 1.14)], 0.07, 0.03, s * 0.23), W1))  # lendensteun-wangen
fab.append((*extrude([(-0.36, 1.33), (-0.30, 1.32), (-0.31, 1.52), (-0.36, 1.53), (-0.39, 1.45)], 0.30, 0.05), W1))  # hoofdsteun
for z in (-0.12, 0.12): fab.append((*extrude([(-0.27, 0.85), (-0.265, 0.85), (-0.29, 1.18), (-0.295, 1.18)], 0.006, 0.002, z, sub=1), SEAM))  # naden
for s in (-1, 1):  # armleuningen (opklapbaar)
    sh.append((*rbox(-0.08, 0.86, s * 0.29, 0.36, 0.05, 0.07, 0.022), BLK)); sh.append((*rbox(-0.28, 0.82, s * 0.29, 0.06, 0.10, 0.05, 0.015), GRY))
    sh.append((*cyl((-0.36, 1.41, s * 0.07), 'y', 0.009, 0.20, 8), AL))  # hoofdsteunstangen
sh.append((*rbox(-0.32, 1.02, 0, 0.05, 0.56, 0.46, 0.03), GRY))  # rugschaal
sh.append((*rbox(0.0, 0.555, 0, 0.48, 0.05, 0.46, 0.02), GRY))  # zittingsframe
sh.append((*cyl((0, 0.33, 0), 'y', 0.065, 0.40, 18), BLK)); sh.append((*cyl((0, 0.40, 0), 'y', 0.045, 0.32, 16), AL))  # gasveerkolom
sh.append((*rbox(0.0, 0.05, 0, 0.62, 0.05, 0.50, 0.02), GRY))  # voetplaat op de rails
for s in (-1, 1): sh.append((*rbox(0.0, 0.015, s * 0.22, 0.95, 0.03, 0.05, 0.01), AL))  # schuifrails
sh.append((*rbox(0.18, 0.54, 0.0, 0.08, 0.02, 0.24, 0.008), BLK))  # verstelbeugel
obj('cab_seat_fab', fab, FAB); obj('cab_seat_shell', sh, SHELL)

# ---- plafondpaneel (genormaliseerd: x -0,5..0,5, z -0,5..0,5; y = 0 plafondvlak, paneel hangt eronder) – schaal per cabine
cp = []
cp.append((*rbox(0, -0.012, 0, 1.0, 0.024, 1.0, 0.01), PL))
for s in (-1, 1): cp.append((*rbox(0, -0.026, s * 0.47, 0.98, 0.006, 0.03, 0.003), (0.70, 0.71, 0.72)))  # randlijsten
for i in range(14): cp.append((*rbox(-0.36, -0.026, -0.2 + i * 0.03, 0.18, 0.004, 0.012, 0.002), BLK))  # ventilatierooster
for i in range(14): cp.append((*rbox(0.36, -0.026, -0.2 + i * 0.03, 0.18, 0.004, 0.012, 0.002), BLK))
for ix in range(6):
    for iz in range(6): cp.append((*cyl((-0.06 + ix * 0.024, -0.026, -0.3 + iz * 0.024), 'y', 0.006, 0.004, 6), BLK))  # luidspreker
for z in (-0.25, 0.25): cp.append((*cyl((0.1, -0.026, z), 'y', 0.07, 0.006, 20), AL))  # spotringen
cp.append((*rbox(0.12, -0.028, 0.32, 0.12, 0.008, 0.07, 0.004), GRY))  # leeslichtschakelaar
obj('cab_ceil', cp, SHELL)
lt = []
for z in (-0.25, 0.25): lt.append((*cyl((0.1, -0.03, z), 'y', 0.055, 0.006, 20), (1.0, 0.97, 0.9)))
lt.append((*rbox(-0.08, -0.028, 0, 0.5, 0.006, 0.05, 0.003), (1.0, 0.98, 0.94)))  # lichtlijn midden
obj('cab_ceil_light', lt, LIGHT)

# ---- gestoffeerde lessenaarrand (1 m langs z, oorsprong = hoek van de lessenaar bij de machinist)
ed = [(*extrude([(-0.03, -0.035), (0.05, -0.02), (0.07, 0.012), (0.02, 0.03), (-0.035, 0.015)], 1.0, 0.012), BLK),
      (*extrude([(0.0, 0.027), (0.04, 0.025), (0.04, 0.031), (0.0, 0.033)], 0.98, 0.003, sub=1), (0.4, 0.4, 0.42))]
obj('cab_edge', ed, SHELL)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_colors=True, export_attributes=True)
print('cab100:', OUT, {o.name: len(o.data.polygons) for o in scn.objects if o.type == 'MESH'})
if PREVIEW:
    for o in scn.objects:
        if o.name.startswith('cab_ceil'): o.location = (0, -0.4, 1.9)
        elif o.name == 'cab_edge': o.location = (0.6, 0, 0.9)
        if o.name.endswith('_fab'): pass
    for o in scn.objects:
        if o.name == 'cab_seat_fab': o.data.color_attributes['Col'].data.foreach_set('color', [0.15, 0.2, 0.3, 1] * len(o.data.color_attributes['Col'].data))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); cam.location = (2.4, -1.8, 1.5); cam.rotation_euler = (math.radians(72), 0, math.radians(52)); scn.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (0.7, 0.2, 2.2); scn.collection.objects.link(sun)
    scn.world = bpy.data.worlds.new('w'); scn.world.color = (0.45, 0.5, 0.55)
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 32; scn.cycles.use_denoising = False; scn.render.resolution_x, scn.render.resolution_y = 900, 700; scn.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
