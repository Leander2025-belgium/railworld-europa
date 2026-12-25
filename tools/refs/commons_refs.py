#!/usr/bin/env python3
"""10.0 Train Experience 5.0: referentiefoto's van Wikimedia Commons ophalen MET licentie- en bronregistratie.
Draait in GitHub Actions (Commons is vanuit de ontwikkelcontainer rate-limited, HTTP 429).

- Leest tools/refs/refs-request.json: {"trains": {"<trein-id>": ["zoekterm", ...]}, "perQuery": 4, "width": 1600}
- Zoekt per term in de bestandsnaamruimte (MediaWiki-API list=search), vraagt per bestand imageinfo/extmetadata op.
- Alleen vrije licenties (CC0, PD, CC BY, CC BY-SA); NC/ND/onbekend wordt geweigerd. Alleen foto's (jpeg/png).
- Downloadt een verkleinde versie (thumb, standaard 1600 px breed) naar assets-src/references/<trein-id>/ en schrijft
  assets-src/references/sources.json (titel, pagina, licentie, maker, beschrijving, datum).
Deze foto's zijn UITSLUITEND referentiemateriaal voor het modelleren (verhoudingen, livrei, details). Ze worden niet in de
game, de ZIP-gamebestanden of als textuur gebruikt (tools/package_full.py neemt assets-src/ niet op).
"""
import json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets-src', 'references')
UA = 'RailWorldReferenceFetch/1.0 (modelling reference photos; licence-checked; low request rate)'
API = 'https://commons.wikimedia.org/w/api.php'


def get(url, binary=False):
    for i in range(8):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120)
            return r.read() if binary else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503): raise
            wait = min(300, int(e.headers.get('retry-after') or 20) + 10 * i); print(f'  {e.code}, wacht {wait}s', file=sys.stderr); time.sleep(wait)
    raise RuntimeError('blijvend beperkt: ' + url)


def api(**p):
    p.update(action='query', format='json', maxlag='5')
    for i in range(8):  # maxlag/ratelimit komen als JSON-fout terug (geen HTTP-fout): wachten en opnieuw
        time.sleep(3 + 4 * i); d = get(API + '?' + urllib.parse.urlencode(p))
        if 'error' not in d: return d
        print('  api-fout', d['error'].get('code'), file=sys.stderr)
    raise RuntimeError('API blijft weigeren')


def licence_ok(short):
    s = (short or '').lower()
    if not s: return None
    if 'nc' in re.findall(r'[a-z]+', s) or 'noncommercial' in s or re.search(r'\bnd\b', s) or 'noderiv' in s: return None
    if s.startswith('cc0') or 'public domain' in s or s.startswith('pd'): return 'CC0/PD'
    m = re.match(r'cc by(-sa)? ([1-4])\.[05]', s)
    return f'CC-BY{"-SA" if m.group(1) else ""}-{m.group(2)}.0' if m else None


def strip_html(x): return re.sub(r'<[^>]+>', '', x or '').strip()


def main():
    req = json.load(open(os.path.join(ROOT, 'tools', 'refs', 'refs-request.json')))
    per, width = int(req.get('perQuery', 4)), int(req.get('width', 1600))
    os.makedirs(OUT, exist_ok=True); sp = os.path.join(OUT, 'sources.json')
    sources = json.load(open(sp)) if os.path.exists(sp) else {}
    deadline = time.time() + float(os.environ.get('RW_FETCH_MINUTES', '60')) * 60
    for tid, queries in req['trains'].items():
        os.makedirs(os.path.join(OUT, tid), exist_ok=True)
        for q in queries:
            if time.time() > deadline: break
            try: hits = api(list='search', srsearch=q + ' filetype:bitmap', srnamespace=6, srlimit=per * 3)['query']['search']
            except Exception as e: print('zoeken mislukt', q, e, file=sys.stderr); continue
            titles = [h['title'] for h in hits if h['title'] not in sources][:per * 3]
            if not titles: continue
            d = api(prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=width, titles='|'.join(titles))
            got = 0
            for pg in d['query']['pages'].values():
                if got >= per: break
                t = pg['title']; ii = (pg.get('imageinfo') or [{}])[0]; em = ii.get('extmetadata', {}); g = lambda k: (em.get(k) or {}).get('value', '')
                if ii.get('mime') not in ('image/jpeg', 'image/png'): continue
                lic = licence_ok(g('LicenseShortName'))
                if not lic: continue
                url = ii.get('thumburl') or ii.get('url'); name = re.sub(r'[^A-Za-z0-9._-]+', '_', t[5:])[:80]
                if not name.lower().endswith(('.jpg', '.jpeg', '.png')): name += '.jpg'
                try: b = get(url, binary=True)
                except Exception as e: print('download mislukt', t, e, file=sys.stderr); continue
                time.sleep(3); open(os.path.join(OUT, tid, name), 'wb').write(b); got += 1
                sources[t] = dict(train=tid, query=q, file=f'{tid}/{name}', page='https://commons.wikimedia.org/wiki/' + urllib.parse.quote(t.replace(' ', '_')),
                                  license=lic, licenseUrl=g('LicenseUrl'), author=strip_html(g('Artist'))[:160], date=strip_html(g('DateTimeOriginal'))[:40],
                                  description=strip_html(g('ImageDescription'))[:300], use='alleen modelleerreferentie, niet in de game', checked=time.strftime('%Y-%m-%d'))
                json.dump(sources, open(sp, 'w'), indent=1, ensure_ascii=False)
            print(f'{tid}: "{q}" → {got}', file=sys.stderr)
    json.dump(sources, open(sp, 'w'), indent=1, ensure_ascii=False)
    print(f'{len(sources)} referentiefoto\'s', file=sys.stderr)


if __name__ == '__main__':
    main()
