#!/usr/bin/env python3
"""Past via/majors van een route aan in routes.json (en noteert dit in routes90b.py-overrides). Gebruik: setvia.py id 'A|B|C' ['majors|...']"""
import json, sys
P = 'tools/routegen/routes.json'; D = json.load(open(P)); r = [x for x in D['routes'] if x['id'] == sys.argv[1]][0]
r['via'] = sys.argv[2].split('|'); r['majors'] = sys.argv[3].split('|') if len(sys.argv) > 3 else list(r['via'])
json.dump(D, open(P, 'w'), ensure_ascii=False, indent=1)
O = 'tools/routegen/via_overrides.json'
try: o = json.load(open(O))
except Exception: o = {}
o[sys.argv[1]] = {'via': r['via'], 'majors': r['majors']}; json.dump(o, open(O, 'w'), ensure_ascii=False, indent=1)
