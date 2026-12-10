#!/usr/bin/env python3
"""9.0: bouwt assets/audio/ uit echte opnames van Wikimedia Commons (vrije licenties).

Invoer:  tools/assets/audio_spec.json  (welke bronbestanden, welk fragment, welke rol in de game)
         een map met de originele downloads (sha1 gecontroleerd door de downloader), standaard ./raw
Uitvoer: assets/audio/<id>.m4a (AAC, mono 48 kHz), assets/audio/manifest.json, assets/audio/CREDITS.md

Bewerkingen per fragment (ffmpeg): knippen, eventueel hoog-/laagdoorlaat, luidheidsnormalisatie (EBU R128),
korte in/uitfade; loops krijgen een crossfade van het einde over het begin zodat ze naadloos herhalen.
De bewerkingen worden in CREDITS.md vermeld (vereist door CC BY / CC BY-SA: 'changes were made').
Gebruik: python3 tools/assets/audio_build.py <rawdir> <selected.json>
"""
import json, os, subprocess, sys, re, html, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SPEC = json.load(open(os.path.join(ROOT, 'tools/assets/audio_spec.json')))
RAW, SEL = sys.argv[1], json.load(open(sys.argv[2]))
OUT = os.path.join(ROOT, 'assets/audio'); os.makedirs(OUT, exist_ok=True)

def clean(s): return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()

def run(cmd): subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

man, credits = [], []
for e in SPEC['sounds']:
    src = next((v for t, v in SEL.items() if e['source'] in t), None)
    if not src or not src.get('local') or not os.path.exists(src['local']): print('ontbreekt', e['id'], e['source']); continue
    title = next(t for t, v in SEL.items() if v is src)
    out = os.path.join(OUT, e['id'] + '.m4a'); tmp = out + '.wav'
    dur, start, loop = e['dur'], e.get('start', 0), e.get('loop', False)
    xf = min(1.5, dur * 0.2) if loop else 0
    af = []
    if e.get('hp'): af.append('highpass=f=%d' % e['hp'])
    if e.get('lp'): af.append('lowpass=f=%d' % e['lp'])
    af.append('loudnorm=I=%d:TP=-2:LRA=11' % e.get('lufs', -20))
    af.append('aresample=48000')
    # fragment (+ crossfade-staart voor loops)
    run(['ffmpeg', '-y', '-ss', str(start), '-t', str(dur + xf), '-i', src['local'], '-ac', '1', '-af', ','.join(af), tmp])
    if loop:
        a = tmp + '.a.wav'; b = tmp + '.b.wav'; c = tmp + '.c.wav'
        run(['ffmpeg', '-y', '-i', tmp, '-t', str(dur), a])                       # hoofddeel
        run(['ffmpeg', '-y', '-ss', str(dur), '-i', tmp, b])                       # staart (xf s)
        # staart uitfaden en over het begin van het hoofddeel mengen; begin infaden -> naadloze loop
        run(['ffmpeg', '-y', '-i', a, '-i', b, '-filter_complex',
             '[0:a]afade=t=in:st=0:d=%.2f[m];[1:a]afade=t=out:st=0:d=%.2f[t];[m][t]amix=inputs=2:duration=first:normalize=0' % (xf, xf), c])
        os.replace(c, tmp); os.remove(a); os.remove(b)
    else:
        run(['ffmpeg', '-y', '-i', tmp, '-af', 'afade=t=in:st=0:d=0.02,afade=t=out:st=%.2f:d=%.2f' % (max(0, dur - e.get('fadeOut', 0.3)), e.get('fadeOut', 0.3)), tmp + '.f.wav'])
        os.replace(tmp + '.f.wav', tmp)
    run(['ffmpeg', '-y', '-i', tmp, '-c:a', 'aac', '-b:a', e.get('kbps', '96k'), '-movflags', '+faststart', out]); os.remove(tmp)
    lic, author = src['license'], clean(src['artist'])
    man.append({'id': e['id'], 'file': e['id'] + '.m4a', 'role': e['role'], 'loop': loop, 'gainDb': e.get('gainDb', 0),
                'source': 'https://commons.wikimedia.org/wiki/' + title.replace(' ', '_'), 'author': author, 'license': lic, 'licenseUrl': src.get('licurl', ''),
                'segment': [start, dur], 'sha256': hashlib.sha256(open(out, 'rb').read()).hexdigest(), 'note': e.get('note', '')})
    credits.append(f"| `{e['id']}` | {e['role']} | [{title[5:]}]({man[-1]['source']}) | {author} | {lic} | fragment {start}–{start + dur} s, mono, luidheid genormaliseerd{', naadloze loop (crossfade)' if loop else ''}{', ' + e['note'] if e.get('note') else ''} |")
    print('ok', e['id'], os.path.getsize(out))

json.dump({'version': 1, 'generator': 'tools/assets/audio_build.py', 'sounds': man}, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
    f.write('# Geluidsopnames – bronnen en licenties\n\nAlle opnames komen van Wikimedia Commons en staan onder een vrije licentie (CC0, publiek domein, CC BY of CC BY-SA). '
            'Ze zijn bewerkt (geknipt, mono, luidheid genormaliseerd, loops met crossfade) door `tools/assets/audio_build.py`. '
            'De bewerkte fragmenten vallen onder dezelfde licentie als het origineel (CC BY-SA: gelijk delen). '
            'Geen enkele opname is gemaakt door de ontwikkelaars van RailWorld; ze zijn niet van de afgebeelde spoorwegmaatschappijen.\n\n'
            '| id | rol in de game | bron | auteur | licentie | bewerking |\n|---|---|---|---|---|---|\n' + '\n'.join(credits) + '\n')
print(len(man), 'geluiden')
