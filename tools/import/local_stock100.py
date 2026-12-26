#!/usr/bin/env python3
# 10.0 RC: lokale producten (S-Bahn, RE, RB, Sprinter …) mogen geen hogesnelheidsmaterieel krijgen.
# Oorzaak: had een route vóór de import alleen langeafstandslijnen, dan viel een nieuwe S-Bahn-/RE-lijn terug op het
# materieel van de eerste lijn (ICE 3/4, Railjet). Het vervangmaterieel komt uit de bestaande data: wat andere routes van
# hetzelfde land al voor dat product gebruiken (9.8-regelingen). Idempotent.
#   python3 tools/import/local_stock100.py            (alle regelingen)
import json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
LOCAL = {'SPR', 'S', 'RE', 'RB', 'R', 'REX', 'IRE', 'L', 'P'}
STOCK = {('DE', 'SPR'): ['br430', 'br423', 'mireo'], ('DE', 'S'): ['br430', 'br423', 'mireo'], ('DE', 'RE'): ['talent2', 'kiss', 'mireo'],
         ('DE', 'RB'): ['talent2', 'flirt'], ('DE', 'IRE'): ['flirt', 'mireo'],
         ('AT', 'SPR'): ['obb_cityjet'], ('AT', 'S'): ['obb_cityjet'], ('AT', 'RE'): ['obb_cityjet', 'obb_talent'], ('AT', 'REX'): ['obb_cityjet'],
         ('AT', 'R'): ['obb_talent', 'obb_cityjet'], ('AT', 'RB'): ['obb_talent', 'obb_cityjet'],
         ('NL', 'SPR'): ['ns_sng', 'ns_slt'], ('NL', 'RE'): ['ns_sng', 'ns_slt'],
         ('BE', 'L'): ['nmbs_am08', 'nmbs_am96', 'nmbs_am80'], ('BE', 'S'): ['nmbs_am08', 'nmbs_am96', 'nmbs_am80'], ('BE', 'P'): ['nmbs_am08', 'nmbs_am96', 'nmbs_am80']}
SRC_CC = {'gtfs-de': 'DE', 'irail': 'BE', 'gtfs-nl': 'NL', 'ovapi': 'NL'}
_T = json.load(open(os.path.join(ROOT, 'data/trains.json')))['trains']; HST = {t['id'] for t in _T if t.get('cat') == 'hst'}; IDS = {t['id'] for t in _T}
assert all(x in IDS for v in STOCK.values() for x in v), 'onbekend materieel in STOCK'

def fix_stock(product, trains, cc, route_cc=None):
    """geeft passend materieel terug (ongewijzigd als het al klopt of er geen landregel is)"""
    if product not in LOCAL or not trains or not all(t in HST for t in trains): return trains
    c = 'AT' if (cc == 'DE' and route_cc == 'AT') else (route_cc if cc is None else cc)
    return STOCK.get((c, product), trains)

def main():
    n = 0; d0 = os.path.join(ROOT, 'data/timetables')
    for f in sorted(os.listdir(d0)):
        if not f.endswith('.json'): continue
        rid = f[:-5]; rp = os.path.join(ROOT, 'data/routes', f)
        rcc = json.load(open(rp)).get('country') if os.path.exists(rp) else None
        p = os.path.join(d0, f); raw = open(p).read(); d = json.loads(raw); ch = False
        for l in d.get('lines', []):
            if l.get('freight'): continue
            nt = fix_stock(l.get('product'), l.get('trains'), SRC_CC.get(l.get('source')), rcc)
            if nt != l.get('trains'): l['trains'] = nt; ch = True; n += 1
        if ch:
            compact = not raw.lstrip().startswith('{\n')
            open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')) if compact else json.dumps(d, ensure_ascii=False, indent=1))
    print('lokale lijnen met hogesnelheidsmaterieel gecorrigeerd:', n)

if __name__ == '__main__': main()
