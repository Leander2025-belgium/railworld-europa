#!/usr/bin/env python3
"""9.2 Real Sound Engine: eigen opnames (WAV / FLAC / MP3 / M4A) importeren in assets/audio/.

Gebruik:
  python3 tools/assets/import_sounds.py <map-met-opnames> [--list import.json] [--dry-run]
  python3 tools/assets/import_sounds.py --check            # controleert alle checksums in assets/audio/manifest.json

Elke opname heeft metadata nodig (licentie en maker zijn verplicht). Twee manieren:
  1. een lijst import.json: {"sounds": [{"file": "m7_motor.wav", "id": "traction_motor", "role": "traction",
     "loop": true, "start": 2.0, "dur": 12.0, "gainDb": -3, "license": "eigen-opname", "author": "…",
     "source": "eigen opname, Brugge, 2026-11", "url": null}]}
  2. per bestand een zijbestand <naam>.json met dezelfde velden (zonder "file").

Toegelaten licenties (commercieel bruikbaar, 10.0): eigen-opname, CC0-1.0, PD, CC-BY-4.0, CC-BY-3.0.
Geweigerd: NC, ND en (standaard) SA. Met --allow-sa wordt CC-BY-SA aanvaard maar gemarkeerd.

Bewerking (ffmpeg): knippen (start/dur), mono 48 kHz, luidheidsnormalisatie (EBU R128, -20 LUFS voor loops,
-16 voor one-shots), 15 ms in/uitfade; loops krijgen een crossfade (0,4 s) van het einde over het begin.
Uitvoer: assets/audio/<id>.m4a (AAC 160 kbit/s), manifest.json (bijgewerkt: sha256, bron-sha256, licentie,
maker, bewerkingen) en CREDITS.md. Een bestaand id wordt vervangen.

Bekende rollen (zie src/audio/audio.js updateSamples): roll_interior, ride_emu, station_hall, diesel_idle,
traction_motor, compressor, cooling_fans, brake_squeal, flange_squeal, wind_train, rain_roof, tunnel_roar,
doors_open, doors_close, loco_startup, horn_ns, horn_db_dmu, crossing_be, crossing_de, crossing_it.
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get('RW_AUDIO_OUT') or os.path.join(ROOT, 'assets', 'audio')  # RW_AUDIO_OUT: alleen voor tests
EXT = ('.wav', '.flac', '.mp3', '.m4a', '.ogg', '.oga')  # 9.8: Commons-originelen (Ogg Vorbis) rechtstreeks
OK_LICENSES = {'eigen-opname', 'own-recording', 'cc0-1.0', 'cc0', 'pd', 'public-domain', 'cc-by-4.0', 'cc-by-3.0'}
KNOWN_ROLES = {'roll_interior', 'ride_emu', 'station_hall', 'diesel_idle', 'traction_motor', 'compressor', 'cooling_fans', 'brake_squeal',
               'flange_squeal', 'wind_train', 'rain_roof', 'tunnel_roar', 'doors_open', 'doors_close', 'loco_startup', 'horn_ns', 'horn_db_dmu',
               'crossing_be', 'crossing_de', 'crossing_it',
               # 9.8 Sound Engine 2.0
               'rain_window', 'thunder', 'steam_release', 'tram_interior', 'tram_doors', 'ride_loco', 'arrival_platform', 'platform_ambience'}


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()


def check_license(lic, allow_sa):
    l = (lic or '').strip().lower().replace(' ', '-')
    if not l: return 'licentie ontbreekt'
    if '-nc' in l or 'noncommercial' in l: return f'licentie {lic} verbiedt commercieel gebruik (NC)'
    if '-nd' in l or 'noderiv' in l: return f'licentie {lic} verbiedt bewerkingen (ND)'
    if '-sa' in l: return None if allow_sa else f'licentie {lic} (share-alike) wordt vermeden; gebruik --allow-sa om toch te importeren'
    return None if l in OK_LICENSES else f'onbekende licentie {lic} (toegelaten: {", ".join(sorted(OK_LICENSES))})'


def probe(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,sample_rate,channels', '-of', 'json', p], capture_output=True, text=True)
    if r.returncode: raise ValueError('geen leesbaar audiobestand: ' + r.stderr.strip()[:200])
    j = json.loads(r.stdout); a = [s for s in j.get('streams', []) if s.get('codec_type') == 'audio']
    if not a: raise ValueError('geen audiostroom')
    return float(j['format']['duration']), int(a[0].get('sample_rate', 0)), int(a[0].get('channels', 0))


def convert(src, dst, e):
    start, dur, loop = float(e.get('start', 0)), e.get('dur'), bool(e.get('loop'))
    target = -20 if loop else -16
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, 'a.wav')
        cut = ['-ss', str(start)] + (['-t', str(float(dur) + (0.4 if loop else 0))] if dur else [])
        af = [f'loudnorm=I={target}:TP=-1.5:LRA=11']
        if e.get('highpass'): af.insert(0, f'highpass=f={int(e["highpass"])}')
        if e.get('lowpass'): af.insert(0, f'lowpass=f={int(e["lowpass"])}')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', src, '-ac', '1', '-ar', '48000', '-af', ','.join(af), wav], check=True)
        steps = [f'knippen {start:.2f} s + {dur or "rest"} s', 'mono 48 kHz', f'luidheid {target} LUFS (EBU R128)']
        final = wav
        if loop:  # crossfade: laatste 0,4 s over het begin → naadloze herhaling
            d, _, _ = probe(wav); body = max(0.5, d - 0.4); lp = os.path.join(td, 'l.wav')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-i', wav, '-filter_complex',
                            f'[0]atrim=0:{body},asetpts=N/SR/TB[a];[1]atrim={body},asetpts=N/SR/TB[b];[b][a]acrossfade=d=0.4:c1=tri:c2=tri[o]', '-map', '[o]', lp], check=True)
            final = lp; steps.append('loop-crossfade 0,4 s')
        else:
            fd = os.path.join(td, 'f.wav'); d, _, _ = probe(wav)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', f'afade=t=in:d=0.015,afade=t=out:st={max(0, d - 0.015)}:d=0.015', fd], check=True)
            final = fd; steps.append('fade 15 ms')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', final, '-c:a', 'aac', '-b:a', '160k', dst], check=True)
        return steps


def load_manifest():
    p = os.path.join(OUT, 'manifest.json')
    return json.load(open(p)) if os.path.exists(p) else {'version': 1, 'sounds': []}


def write_credits(man):
    lines = ['# Geluidsopnames – herkomst en licenties', '', 'Automatisch bijgewerkt door tools/assets/import_sounds.py.', '']
    for s in man['sounds']:
        lines.append(f"* **{s['id']}** ({s.get('role', '')}) – {s.get('author', '?')}, {s.get('license', '?')}; bron: {s.get('source', '?')}"
                     + (f" <{s['url']}>" if s.get('url') else '') + (f"; bewerkingen: {', '.join(s.get('changes', []))}" if s.get('changes') else ''))
    open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(lines) + '\n')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('dir', nargs='?'); ap.add_argument('--list'); ap.add_argument('--dry-run', action='store_true'); ap.add_argument('--allow-sa', action='store_true'); ap.add_argument('--check', action='store_true')
    a = ap.parse_args(); os.makedirs(OUT, exist_ok=True); man = load_manifest()
    if a.check:
        bad = 0
        for s in man['sounds']:
            p = os.path.join(OUT, s['file'])
            if not os.path.exists(p): print('ONTBREEKT', s['file']); bad += 1
            elif s.get('sha256') and sha256(p) != s['sha256']: print('CHECKSUM FOUT', s['file']); bad += 1
            elif check_license(s.get('license'), True): print('LICENTIE', s['id'], check_license(s.get('license'), True)); bad += 1
        print(f"{len(man['sounds'])} geluiden, {bad} problemen"); sys.exit(1 if bad else 0)
    if not a.dir: ap.error('map met opnames ontbreekt')
    entries = json.load(open(a.list))['sounds'] if a.list else []
    if not a.list:
        for f in sorted(os.listdir(a.dir)):
            if f.lower().endswith(EXT):
                side = os.path.join(a.dir, os.path.splitext(f)[0] + '.json')
                if os.path.exists(side): entries.append({'file': f, **json.load(open(side))})
                else: print('OVERGESLAGEN (geen metadata-zijbestand):', f)
    errors, done = 0, 0
    for e in entries:
        src = os.path.join(a.dir, e['file'])
        try:
            if not src.lower().endswith(EXT): raise ValueError('formaat niet ondersteund (WAV/FLAC/MP3/M4A/OGG)')
            if not os.path.exists(src): raise ValueError('bestand niet gevonden')
            if not re.fullmatch(r'[a-z0-9_]{2,40}', e.get('id', '')): raise ValueError('id: kleine letters, cijfers en _ (2–40 tekens)')
            if not e.get('author'): raise ValueError('maker (author) ontbreekt')
            why = check_license(e.get('license'), a.allow_sa)
            if why: raise ValueError(why)
            d, sr, ch = probe(src)
            if float(e.get('start', 0)) >= d: raise ValueError(f'start {e.get("start")} s ligt voorbij het einde ({d:.1f} s)')
            if e.get('role') and e['role'] not in KNOWN_ROLES and e['id'] not in KNOWN_ROLES: print(f"  let op: rol/id '{e['id']}' wordt (nog) niet door de geluidsmotor gebruikt")
            dst = os.path.join(OUT, e['id'] + '.m4a')
            if a.dry_run: print(f"OK (proef) {e['file']} → {e['id']}.m4a  [{d:.1f} s, {sr} Hz, {ch} kan.]"); done += 1; continue
            steps = convert(src, dst, e)
            rec = {k: e[k] for k in ('id', 'role', 'loop', 'loopStart', 'loopEnd', 'gainDb', 'license', 'author', 'source', 'url') if k in e}
            rec.update({'file': e['id'] + '.m4a', 'sha256': sha256(dst), 'sourceSha256': sha256(src), 'sourceFile': os.path.basename(src), 'changes': steps})
            if '-sa' in (e.get('license') or '').lower(): rec['shareAlike'] = True
            man['sounds'] = [s for s in man['sounds'] if s['id'] != rec['id']] + [rec]; done += 1
            print(f"OK {e['file']} → {rec['file']}")
        except (ValueError, subprocess.CalledProcessError) as ex:
            errors += 1; print(f"FOUT {e.get('file')}: {ex}")
    if not a.dry_run and done:
        man['sounds'].sort(key=lambda s: s['id']); json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False); write_credits(man)
    print(f'{done} geïmporteerd, {errors} fouten'); sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
