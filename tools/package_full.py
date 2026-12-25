#!/usr/bin/env python3
"""Bouwt één volledig, zelfstandig speelbaar ZIP-bestand van RailWorld Europe.

Inhoud = alle bestanden die git in treinsimulator/ volgt (spel, routes, stations, treinen, interieurs, texturen,
geluiden, wereldpakketten, documentatie, tests en tools) + MANIFEST-SHA256.txt.
Niet inbegrepen: oude ZIP's, node_modules, tools/cache en data/world/corridor/ (ruwe OSM-bronbestanden van 3 GB die
alleen nodig zijn om de wereldpakketten opnieuw te genereren; het spel leest ze niet).

Na het schrijven wordt het archief volledig teruggelezen: CRC van elk bestand, SHA-256 tegen de bron, en
controle dat elk bestand dat het spel bij het opstarten nodig heeft aanwezig is.

Gebruik: python3 tools/package_full.py <uitvoer.zip> [--version 9.0]
"""
import hashlib, os, subprocess, sys, zipfile, json, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
VERSION = sys.argv[sys.argv.index('--version') + 1] if '--version' in sys.argv else '9.4'
if '--version' in sys.argv: args.remove(VERSION)
OUT = os.path.abspath(args[0] if args else f'RAILWORLD-EUROPE-{VERSION}-FULL.zip')
TOP = f'RAILWORLD-EUROPE-{VERSION}'
STORE = ('.gz', '.png', '.jpg', '.jpeg', '.webp', '.ogg', '.mp3', '.m4a', '.zip', '.ktx2', '.woff2')

# 9.0: pakketmanifest (SHA-256 per bestand) altijd vlak voor het inpakken opnieuw bouwen, anders mislukken pakketcontroles in de game
subprocess.run(['node', 'tools/worldpacks/build.mjs'], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
files = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, check=True).stdout.decode().split('\0')
files = sorted(f for f in files if f and os.path.isfile(os.path.join(ROOT, f)) and not f.startswith('assets-src/references/'))  # 10.0: referentiefoto's (derden, alleen modelleerreferentie) niet verspreiden
missing = [f for f in subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True).stdout.decode().split('\0') if f and not os.path.exists(os.path.join(ROOT, f))]
if missing: sys.exit(f'FOUT: {len(missing)} gevolgde bestanden ontbreken op schijf, bv. {missing[:3]}')

def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

t0 = time.time(); man = []; total = 0
for f in files: p = os.path.join(ROOT, f); man.append((sha(p), f)); total += os.path.getsize(p)
manifest = ''.join(f'{h}  {f}\n' for h, f in man)
tmp = OUT + '.part'
with zipfile.ZipFile(tmp, 'w', allowZip64=True) as z:
    for i, f in enumerate(files):
        ct = zipfile.ZIP_STORED if f.lower().endswith(STORE) else zipfile.ZIP_DEFLATED
        z.write(os.path.join(ROOT, f), f'{TOP}/{f}', compress_type=ct, compresslevel=6 if ct == zipfile.ZIP_DEFLATED else None)
        if i % 200 == 0: print(f'  {i}/{len(files)}', file=sys.stderr)
    z.writestr(f'{TOP}/MANIFEST-SHA256.txt', manifest, compress_type=zipfile.ZIP_DEFLATED)
os.replace(tmp, OUT)

# ---- verificatie: archief volledig teruglezen ----
need = ['index.html', 'server.mjs', 'start-macos.command', 'INSTALL-macOS.md', 'README.md', 'data/trains.json', 'data/routes/index.json',
        'assets/trains/manifest.json', 'vendor', 'src/main.js', 'vendor/three/three.core.js', 'vendor/three/three.module.js', 'vendor/three/three.webgpu.js', 'vendor/three/three.tsl.js', 'src/rendering/rendererGPU.js', 'src/rendering/nodeMats.js', 'src/city/cityLayer.js', 'src/city/cityLife.js', 'src/stations/oostende40.js', 'src/ui/railphone.js'] + [f'data/world/city/{c}.json' for c in ('oostende', 'brugge', 'gent', 'brussel', 'antwerpen', 'luik')]  # 9.3: open wereld
with zipfile.ZipFile(OUT) as z:
    bad = z.testzip()
    if bad: sys.exit('FOUT: CRC klopt niet voor ' + bad)
    names = set(z.namelist())
    want = {f'{TOP}/{f}' for f in files} | {f'{TOP}/MANIFEST-SHA256.txt'}
    if want - names: sys.exit(f'FOUT: ontbreekt in zip: {sorted(want - names)[:5]}')
    for n in need:
        if not any(x == f'{TOP}/{n}' or x.startswith(f'{TOP}/{n}/') for x in names): sys.exit('FOUT: essentieel bestand ontbreekt: ' + n)
    shamap = dict((f, h) for h, f in man); bad = 0
    for f in files:
        h = hashlib.sha256()
        with z.open(f'{TOP}/{f}') as fh:
            for b in iter(lambda: fh.read(1 << 20), b''): h.update(b)
        if h.hexdigest() != shamap[f]: bad += 1; print('SHA-fout', f, file=sys.stderr)
    if bad: sys.exit(f'FOUT: {bad} bestanden wijken af')
    # elke route in de index heeft zijn routebestand; elke GLB uit het treinmanifest is aanwezig
    idx = json.loads(z.read(f'{TOP}/data/routes/index.json'))
    routes = idx.get('routes', idx)
    lost = [r['id'] for r in routes if f"{TOP}/data/routes/{r['id']}.json" not in names]
    tm = json.loads(z.read(f'{TOP}/assets/trains/manifest.json'))
    lostg = [m['file'] for m in tm['models'] if f"{TOP}/assets/trains/{m['file']}" not in names]
    if lost or lostg: sys.exit(f'FOUT: routes {lost[:5]} / treinmodellen {lostg[:5]} ontbreken')
zsha = sha(OUT)
info = {'file': os.path.basename(OUT), 'bytes': os.path.getsize(OUT), 'sha256': zsha, 'files': len(files) + 1, 'uncompressedBytes': total,
        'routes': len(routes), 'trainModels': len(tm['models']), 'seconds': round(time.time() - t0)}
print(json.dumps(info))
with open(OUT + '.sha256', 'w') as f: f.write(f'{zsha}  {os.path.basename(OUT)}\n')
