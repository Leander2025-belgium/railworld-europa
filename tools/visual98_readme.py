#!/usr/bin/env python3
"""9.8: schrijft docs/visual-9.8/README.md uit de metrics.json van tools/report98.py (WebGL2 en WebGPU).
Gebruik: python3 tools/visual98_readme.py docs/visual-9.8
"""
import json, os, sys

D = sys.argv[1]
AREA = [('Treinen', ('tr-', 'chase', 'int-')), ('Cabines', ('cab', 'desk')), ('Stations', ('st-',)),
        ('Landschap en spoor', ('pos-', 'look-', 'drone')), ]


def area(shot):
    s = shot.split('_', 2)[-1]
    for name, keys in AREA:
        if any(s.startswith(k) for k in keys):
            return name
    return 'Overig'


out = ['# Visuele vergelijking 9.7.1 ↔ 9.8 (identieke camerastandpunten)', '',
       'Gemaakt met `tests/e2e/compare98.cjs` (set `tests/e2e/sets/g98.json`, `CLEAN=1`: bedieningsbalk en overstapknop in beide',
       'versies verborgen) en `tools/report98.py`. Links 9.7.1 (commit c3cdf43), rechts 9.8 (branch `realism-immersion-98`).',
       'Zelfde route, trein, tijdstip, weer, profiel *hoog*, venster 1100×640. Alles in SwiftShader (software-rendering) in de',
       'ontwikkelcontainer: dit zegt niets over fps of het beeld op echte hardware.', '',
       '**Beeldmaten** (objectief, geen schoonheidsoordeel): *detail* = gemiddelde gradiëntsterkte, *fijn* = aandeel pixels met een',
       'sterke lokale rand, *kleur* = entropie van het kleurhistogram (bits), *verschil* = gemiddeld absoluut pixelverschil 9.7.1↔9.8.',
       'Meer detail/fijn/kleur betekent meer zichtbare vorm, textuur en kleurnuance; het is een maat voor hoeveel er veranderd is,',
       'niet voor hoe realistisch het is.', '']
out += ['## Wat er concreet veranderd is (zie ook CHANGELOG 9.8, "Graphics 9.8")', '',
        '| Model (Blender, 9.8) | Driehoeken LOD0 / LOD1 / LOD2 | 9.7.1 |', '|---|---|---|',
        '| NMBS M7 stuurstand | 70 470 / 7 494 / 1 006 | 125 432 / 26 692 / 5 768 (zwaardere tessellatie, geen raamopeningen) |',
        '| NMBS M7 rijtuig | 58 068 / 6 068 / 832 | 87 164 / 20 128 / 3 544 |',
        '| NMBS AM08 eindrijtuig | 69 266 / 7 538 / 954 | 34 672 / 8 284 / 5 500 |',
        '| NMBS AM08 middenrijtuig | 54 536 / 5 852 / 672 | 24 840 / 4 920 / 3 312 |',
        '| DB ICE 3neo eind-/midden-/bistrorijtuig | 58 842 / 52 368 / 50 980 (LOD0) | geen model (procedureel) |', '',
        '- Stations: perroninrichting om de 16 m (banken, vuilnisbakken met vitrine, infomonitors, wachthuisjes, geleidelijnen,',
        '  lichtlijnen onder de overkapping) op alle stations; zichtbaar in de standpunten `st-*`.',
        '- Cabines (M7, AM08, ICE 3neo): schermranden met softkeys, zonnekappen, knoppenbanken, sierlijsten, ontwasemingsrooster,',
        '  nachtgloed; zichtbaar in `cab` en `desk`. De ICE 3neo-cabine volgt nu de schuine voorruit van het model (smaller',
        '  zicht dan de procedurele 9.7.1-cabine, zoals bij de ICE 3 sinds 9.6).',
        '- Landschap/spoor: terreinmacrovariatie, dichtere grasmat, hagen op perceelgrenzen, gevelvariatie, bewegend water,',
        '  grijze ballast; zichtbaar in `chase`, `drone`, `pos-*`, `look-*`.',
        '- Niet veranderd: bovenleiding, bruggen, tunnels, wisselgeometrie (zie LIMITATIONS).',
        '- Bekend, ook in 9.7.1: in WebGPU (SwiftShader) worden enkele verre gebouwen \'s nachts te licht weergegeven (standpunten 36 en 38).', '']
for rnd in ('webgl2', 'webgpu'):
    f = os.path.join(D, rnd, 'metrics.json')
    if not os.path.exists(f):
        out += [f'## {rnd}', '', 'Niet beschikbaar.', '']
        continue
    m = json.load(open(f)); s = m['samenvatting']
    out += [f'## {"WebGL2" if rnd == "webgl2" else "WebGPU"} – {m["standpunten"]} standpunten', '',
            '| Maat | 9.7.1 | 9.8 | Wijziging |', '|---|---|---|---|']
    for k in ('detail', 'fijn', 'kleur'):
        out.append(f'| {k} | {s[k]["v971"]} | {s[k]["v98"]} | {s[k]["wijziging_pct"]:+.1f} % |')
    out += [f'| verschil (gem.) | | | {s["verschil_gem"]} |', '']
    groups = {}
    for r in m['per_standpunt']:
        groups.setdefault(area(r['shot']), []).append(r)
    out += ['| Gebied | Standpunten | detail 9.7.1 → 9.8 | fijn 9.7.1 → 9.8 | verschil |', '|---|---|---|---|---|']
    for g, rs in groups.items():
        a = lambda v, k: sum(r[v][k] for r in rs) / len(rs)
        out.append(f'| {g} | {len(rs)} | {a("v971", "detail"):.4f} → {a("v98", "detail"):.4f} ({(a("v98", "detail") / a("v971", "detail") - 1) * 100:+.0f} %) | '
                   f'{a("v971", "fijn"):.3f} → {a("v98", "fijn"):.3f} | {sum(r["verschil"] for r in rs) / len(rs):.3f} |')
    out += ['', '| # | Standpunt | detail | fijn | kleur | verschil | Beeld |', '|---|---|---|---|---|---|---|']
    for r in m['per_standpunt']:
        out.append(f'| {r["shot"][:2]} | `{r["shot"][3:]}` | {r["v971"]["detail"]} → {r["v98"]["detail"]} | {r["v971"]["fijn"]} → {r["v98"]["fijn"]} | '
                   f'{r["v971"]["kleur"]} → {r["v98"]["kleur"]} | {r["verschil"]} | [naast elkaar]({rnd}/{r["jpg"]}) |')
    out.append('')
open(os.path.join(D, 'README.md'), 'w').write('\n'.join(out) + '\n')
print('ok', os.path.join(D, 'README.md'))
