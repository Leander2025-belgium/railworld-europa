#!/usr/bin/env python3
"""9.8 Sound Engine 2.0: licentieregister van alle geluidsopnames automatisch controleren.

Per opname in assets/audio/manifest.json:
  1. licentie is commercieel bruikbaar (CC0, PD, CC BY 3.0/4.0, eigen opname; geen NC/ND; SA alleen als gemarkeerd);
  2. maker en bron-URL zijn ingevuld, en de opname staat in assets/audio/CREDITS.md;
  3. het spelbestand (.m4a) heeft de geregistreerde SHA-256;
  4. bij een Commons-opname: de bron staat in assets-src/commons-audio/sources.json (geregistreerd door commons_fetch.py
     met de licentie uit de officiële MediaWiki-API), licentie en maker komen overeen, en als het origineel lokaal aanwezig is,
     klopt zowel de Commons-SHA-1 als de geregistreerde bron-SHA-256.
  5. --online: vraagt de licentie opnieuw op bij de MediaWiki-API (alleen in GitHub Actions; vanuit de ontwikkelcontainer is
     Commons rate-limited) en meldt een gewijzigde licentie of maker.

Uitvoer: een rapport (JSON) op stdout of naar --out; exitcode 1 bij een probleem.
"""
import argparse, hashlib, json, os, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AUDIO = os.environ.get('RW_AUDIO_DIR') or os.path.join(ROOT, 'assets', 'audio')
SRC = os.path.join(ROOT, 'assets-src', 'commons-audio')
OK = {'eigen-opname', 'own-recording', 'cc0-1.0', 'cc0', 'pd', 'public-domain', 'cc-by-4.0', 'cc-by-3.0'}


def norm(lic):
    return str(lic or '').strip().lower().replace(' ', '-')


def license_problem(lic, sa_flag):
    l = norm(lic)
    if not l: return 'licentie ontbreekt'
    if '-nc' in l or '-nd' in l: return f'licentie {lic} is niet commercieel bruikbaar'
    if '-sa' in l: return None if sa_flag else f'share-alike-licentie {lic} zonder shareAlike-markering'
    return None if l in OK else f'onbekende licentie {lic}'


def digest(path, algo):
    h = hashlib.new(algo)
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()


ALIAS = {'cc0': 'cc0-1.0', 'cc-zero': 'cc0-1.0', 'public-domain': 'pd', 'pd-self': 'pd', 'pd-old': 'pd', 'pd-author': 'pd', 'pd-user': 'pd', 'pd-release': 'pd', 'cc-by-4.0-international': 'cc-by-4.0'}


def canon(lic):
    l = norm(lic)
    return ALIAS.get(l, l)


def online_meta(url, tries=4):
    title = 'File:' + urllib.parse.unquote(url.rsplit('/', 1)[-1]).replace('_', ' ')
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'extmetadata|sha1', 'titles': title})
    req = urllib.request.Request('https://commons.wikimedia.org/w/api.php?' + q, headers={'User-Agent': 'RailWorldLicenseCheck/1.0 (licence verification; low rate)'})
    for k in range(tries):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=60)); break
        except urllib.error.HTTPError as ex:
            if ex.code in (429, 503) and k < tries - 1: time.sleep(10 * (k + 1)); continue
            raise
    page = next(iter(d['query']['pages'].values())); ii = page['imageinfo'][0]; m = ii.get('extmetadata', {})
    return {'license': (m.get('LicenseShortName') or {}).get('value'), 'sha1': ii.get('sha1')}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--online', action='store_true'); ap.add_argument('--out')
    a = ap.parse_args()
    man = json.load(open(os.path.join(AUDIO, 'manifest.json')))
    credits = open(os.path.join(AUDIO, 'CREDITS.md'), encoding='utf-8').read() if os.path.exists(os.path.join(AUDIO, 'CREDITS.md')) else ''
    sources = json.load(open(os.path.join(SRC, 'sources.json'))) if os.path.exists(os.path.join(SRC, 'sources.json')) else {}
    by_url = {v.get('url'): v for v in sources.values()}
    rep = {'checked': time.strftime('%Y-%m-%d'), 'sounds': [], 'problems': 0}
    for s in man.get('sounds', []):
        r = {'id': s['id'], 'license': s.get('license'), 'author': s.get('author'), 'problems': [], 'checks': []}
        p = license_problem(s.get('license'), s.get('shareAlike'))
        if p: r['problems'].append(p)
        else: r['checks'].append('licentie toegelaten')
        if not s.get('author'): r['problems'].append('maker ontbreekt')
        if not s.get('source'): r['problems'].append('bron ontbreekt')
        if f"**{s['id']}**" not in credits: r['problems'].append('ontbreekt in CREDITS.md')
        else: r['checks'].append('vermeld in CREDITS.md')
        f = os.path.join(AUDIO, s.get('file', ''))
        if not os.path.isfile(f): r['problems'].append('spelbestand ontbreekt')
        elif digest(f, 'sha256') != s.get('sha256'): r['problems'].append('SHA-256 van het spelbestand klopt niet')
        else: r['checks'].append('SHA-256 spelbestand')
        url = s.get('url') or ''
        if 'upload.wikimedia.org' in url:
            v = by_url.get(url)
            if not v: r['problems'].append('Commons-bron niet geregistreerd in sources.json')
            else:
                if norm(v.get('license')) != norm(s.get('license')): r['problems'].append(f"licentie wijkt af van de registratie ({v.get('license')})")
                else: r['checks'].append('licentie = Commons-registratie')
                if (v.get('author') or '').split('\n')[0][:120] != (s.get('author') or '') and s.get('author') not in (v.get('author') or ''): r['problems'].append('maker wijkt af van de registratie')
                orig = os.path.join(SRC, v.get('file', ''))
                if os.path.isfile(orig):
                    if v.get('sha1') and digest(orig, 'sha1') != v['sha1']: r['problems'].append('origineel: Commons-SHA-1 klopt niet')
                    else: r['checks'].append('origineel = Commons-SHA-1')
                    if s.get('sourceSha256') and s.get('sourceFile', '').endswith(('.ogg', '.oga', '.wav', '.mp3')) and digest(orig, 'sha256') != s['sourceSha256']:
                        r['problems'].append('origineel: bron-SHA-256 klopt niet')
                if a.online:
                    try:
                        m = online_meta(url); r['online'] = m
                        if canon(m.get('license')) != canon(s.get('license')): r['problems'].append(f"Commons meldt nu licentie {m.get('license')}")
                        time.sleep(2)
                    except Exception as ex: r['problems'].append(f'online controle mislukt: {ex}')
        rep['problems'] += len(r['problems']); rep['sounds'].append(r)
    for r in rep['sounds']:
        if r['problems']: print(f"PROBLEEM {r['id']}: {'; '.join(r['problems'])}", file=sys.stderr)
    out = json.dumps(rep, indent=1, ensure_ascii=False)
    if a.out: open(a.out, 'w').write(out)
    else: print(out)
    print(f"{len(rep['sounds'])} opnames, {rep['problems']} problemen", file=sys.stderr)
    sys.exit(1 if rep['problems'] else 0)


if __name__ == '__main__':
    main()
