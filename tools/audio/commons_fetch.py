#!/usr/bin/env python3
"""9.6 Real Sound Engine: opnames van Wikimedia Commons ophalen MET licentiecontrole (draait in GitHub Actions,
omdat Commons vanuit de ontwikkelcontainer rate-limited is).

- Leest tools/audio/commons-request.json: {"titles": ["File:…"], "categories": ["Category:…"], "maxMB": 25}
- Vraagt per bestand de metadata op via de officiële MediaWiki-API (imageinfo/extmetadata): licentie, maker, URL, sha1.
- Licentiefilter: alleen commercieel bruikbaar. Toegelaten: CC0, publiek domein, CC BY 3.0/4.0, CC BY-SA 3.0/4.0 (SA wordt
  gemarkeerd: de bewerkte opname valt dan onder dezelfde licentie). Geweigerd: NC, ND, onbekend, ontbrekend.
- Downloadt de originelen (sha1 gecontroleerd) naar assets-src/commons-audio/ en schrijft sources.json met alle metadata.
Niets wordt in de game zelf gezet: knippen/normaliseren gebeurt daarna met tools/assets/import_sounds.py.
"""
import hashlib, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets-src', 'commons-audio')
UA = 'RailWorldAssetFetch/1.0 (licence-checked asset import; low request rate)'
API = 'https://commons.wikimedia.org/w/api.php'


class Throttled(Exception):
    pass


def get(url, binary=False, max_wait=90):
    """Herhaalt bij 429/503 met Retry-After. Vraagt de server langer te wachten dan max_wait, dan Throttled:
    het bestand gaat achteraan de wachtrij (een volgende run hervat, reeds opgehaalde bestanden worden overgeslagen)."""
    for i in range(6):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120)
            return r.read() if binary else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503): raise
            wait = int(e.headers.get('retry-after') or 20) + 5 * i
            if wait > max_wait: raise Throttled(wait)
            print(f'  {e.code}, wacht {wait}s', file=sys.stderr); time.sleep(wait)
    raise Throttled(0)


def api(**p):
    p.update(action='query', format='json', maxlag='5')
    time.sleep(1.5)
    return get(API + '?' + urllib.parse.urlencode(p), max_wait=900)


def licence_ok(short):
    s = (short or '').lower()
    if not s: return None, 'geen licentie'
    if 'nc' in re.findall(r'[a-z]+', s) or 'noncommercial' in s: return None, 'NC'
    if re.search(r'\bnd\b', s) or 'noderiv' in s: return None, 'ND'
    if s in ('cc0', 'cc0 1.0', 'public domain', 'pd') or s.startswith('pd-') or 'public domain' in s: return ('PD' if 'public' in s or s.startswith('pd') else 'CC0-1.0'), None
    m = re.match(r'cc by(-sa)? ([34])\.0', s)
    if m: return f'CC-BY{"-SA" if m.group(1) else ""}-{m.group(2)}.0', None
    return None, f'onbekend ({short})'


def strip_html(x): return re.sub(r'<[^>]+>', '', x or '').strip()


def main():
    req = json.load(open(os.path.join(ROOT, 'tools', 'audio', 'commons-request.json')))
    max_b = int(req.get('maxMB', 25)) * 1_000_000
    titles = list(dict.fromkeys(req.get('titles', [])))
    for cat in req.get('categories', []):
        d = api(list='categorymembers', cmtitle=cat, cmtype='file', cmlimit=200)
        titles += [m['title'] for m in d['query']['categorymembers'] if m['title'] not in titles][:int(req.get('maxPerCategory', 40))]
    os.makedirs(OUT, exist_ok=True)
    srcp = os.path.join(OUT, 'sources.json'); sources = json.load(open(srcp)) if os.path.exists(srcp) else {}
    rejected = {}
    for i in range(0, len(titles), 25):
        chunk = titles[i:i + 25]
        d = api(prop='imageinfo', iiprop='url|size|mime|sha1|extmetadata', titles='|'.join(chunk))
        for pg in d['query']['pages'].values():
            t = pg['title']; ii = (pg.get('imageinfo') or [{}])[0]; em = ii.get('extmetadata', {}); g = lambda k: (em.get(k) or {}).get('value', '')
            if not (ii.get('mime', '').startswith('audio') or ii.get('mime') in ('application/ogg', 'video/webm')): rejected[t] = 'geen audio'; continue
            lic, why = licence_ok(g('LicenseShortName'))
            if not lic: rejected[t] = 'licentie: ' + why; continue
            if (ii.get('size') or 0) > max_b: rejected[t] = f'te groot ({ii.get("size")} B)'; continue
            name = re.sub(r'[^A-Za-z0-9._-]+', '_', t[5:])[:90].rstrip('. ')  # geen punt of spatie op het einde (ongeldig onder Windows)
            sources[t] = dict(file=name, url=ii['url'].split('?')[0], page='https://commons.wikimedia.org/wiki/' + urllib.parse.quote(t.replace(' ', '_')),
                              license=lic, licenseUrl=g('LicenseUrl'), author=strip_html(g('Artist'))[:200], credit=strip_html(g('Credit'))[:200],
                              description=strip_html(g('ImageDescription'))[:400], sha1=ii.get('sha1'), size=ii.get('size'), mime=ii.get('mime'),
                              shareAlike='-SA-' in lic, checked=time.strftime('%Y-%m-%d'))
    deadline = time.time() + float(os.environ.get('RW_FETCH_MINUTES', '70')) * 60; gap = float(os.environ.get('RW_FETCH_GAP', '20'))
    def save():
        json.dump(sources, open(srcp, 'w'), indent=1, ensure_ascii=False)
        json.dump(rejected, open(os.path.join(OUT, 'rejected.json'), 'w'), indent=1, ensure_ascii=False)
    save()
    # volgorde: eerst de expliciet gevraagde titels (zelf geselecteerd), daarna categorieleden; binnen elke groep klein → groot
    wanted = set(req.get('titles', [])); total, cap = 0, int(req.get('maxTotalMB', 500)) * 1_000_000
    queue = []
    for t, s_ in sorted(sources.items(), key=lambda kv: (kv[0] not in wanted, kv[1]['size'] or 0)):
        if total + (s_['size'] or 0) > cap: s_['skipped'] = 'totale limiet'; continue
        total += s_['size'] or 0; queue.append(t)
    done = failed = 0; tries = {}; dropped = []
    while queue and time.time() < deadline:
        t = queue.pop(0); s_ = sources[t]; p = os.path.join(OUT, s_['file'])
        if os.path.exists(p) and hashlib.sha1(open(p, 'rb').read()).hexdigest() == s_['sha1']: s_.pop('pending', None); continue
        print('download', t, file=sys.stderr); time.sleep(gap)
        try: b = get(s_['url'], binary=True)
        except Throttled as e:
            tries[t] = tries.get(t, 0) + 1; print(f'  beperkt (Retry-After {e.args[0]} s), later opnieuw', file=sys.stderr)
            if tries[t] < 3: queue.append(t)
            else: dropped.append(t)
            time.sleep(min(120, max(30, int(e.args[0] or 0) // 5))); continue
        if hashlib.sha1(b).hexdigest() != s_['sha1']: print('  sha1 klopt niet, overgeslagen', file=sys.stderr); failed += 1; continue
        open(p, 'wb').write(b); s_.pop('pending', None); done += 1; save()
    for t in queue + dropped: sources[t]['pending'] = True  # niet opgehaald binnen de tijd: volgende run
    save(); print(f'{done} opgehaald, {len(queue)} nog te doen, {failed} sha1-fouten', file=sys.stderr)
    print(f'{len(sources)} bronnen aanvaard, {len(rejected)} geweigerd', file=sys.stderr)


if __name__ == '__main__':
    main()
