#!/usr/bin/env python3
"""9.8: beeldvergelijking 9.7.1 <-> 9.8 uit identieke camerastandpunten (tests/e2e/compare98.cjs).

Gebruik: python3 tools/report98.py <map-9.7.1> <map-9.8> <uitvoermap> [renderer-label]

Per standpunt: naast-elkaar-JPEG (links 9.7.1, rechts 9.8) en objectieve beeldmaten (geen schoonheidsoordeel):
  - detail  = gemiddelde gradiëntsterkte (Sobel-achtig) in de 3D-scène; meer = meer zichtbare vorm/textuur
  - fijn    = aandeel pixels met een sterke lokale rand (> 0.08); maat voor fijn detail
  - kleur   = entropie van het kleurhistogram (bits); meer = rijker kleurenpalet, minder vlakke vlakken
  - verschil = gemiddeld absoluut verschil tussen beide beelden (0..1); hoeveel er zichtbaar veranderd is
De onderste strook (bedieningsbalk; in CLEAN-opnames verborgen) en de bovenste 4 % (lucht) tellen niet mee.
"""
import json, os, re, sys
import numpy as np
from PIL import Image


def load(p):
    return np.asarray(Image.open(p).convert('RGB'), dtype=np.float32) / 255.0


def metrics(a):
    h = a.shape[0]
    a = a[int(h * 0.04):int(h * 0.96)]
    g = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    gx = np.zeros_like(g); gy = np.zeros_like(g)
    gx[:, 1:-1] = g[:, 2:] - g[:, :-2]; gy[1:-1] = g[2:] - g[:-2]
    mag = np.hypot(gx, gy)
    q = (a * 15.999).astype(np.int32); idx = q[..., 0] * 256 + q[..., 1] * 16 + q[..., 2]
    hist = np.bincount(idx.ravel(), minlength=4096).astype(np.float64); p = hist[hist > 0] / hist.sum()
    return {'detail': round(float(mag.mean()), 4), 'fijn': round(float((mag > 0.08).mean()), 4), 'kleur': round(float(-(p * np.log2(p)).sum()), 3)}


def main():
    A, B, OUT = sys.argv[1:4]; label = sys.argv[4] if len(sys.argv) > 4 else ''
    os.makedirs(OUT, exist_ok=True)
    key = lambda f: re.sub(r'^v[0-9]+_', '', f)
    fa = {key(f): f for f in os.listdir(A) if f.endswith('.png')}
    fb = {key(f): f for f in os.listdir(B) if f.endswith('.png')}
    rows = []
    for k in sorted(set(fa) & set(fb)):
        a, b = load(os.path.join(A, fa[k])), load(os.path.join(B, fb[k]))
        if a.shape != b.shape:
            continue
        ma, mb = metrics(a), metrics(b)
        diff = round(float(np.abs(a - b).mean()), 4)
        jpg = k.replace('.png', '.jpg')
        s = Image.new('RGB', (a.shape[1] * 2 + 8, a.shape[0]), (20, 20, 20))
        s.paste(Image.open(os.path.join(A, fa[k])).convert('RGB'), (0, 0)); s.paste(Image.open(os.path.join(B, fb[k])).convert('RGB'), (a.shape[1] + 8, 0))
        s.thumbnail((1600, 1600)); s.save(os.path.join(OUT, jpg), quality=84)
        for side, f in (('a', fa[k]), ('b', fb[k])):
            im = Image.open(os.path.join(A if side == 'a' else B, f)).convert('RGB'); im.thumbnail((1100, 1100)); im.save(os.path.join(OUT, side + '_' + jpg), quality=84)
        rows.append({'shot': k[:-4], 'jpg': jpg, 'v971': ma, 'v98': mb, 'verschil': diff})
    def avg(v, m):
        xs = [r[v][m] for r in rows]; return round(sum(xs) / len(xs), 4) if xs else None
    summ = {m: {'v971': avg('v971', m), 'v98': avg('v98', m)} for m in ('detail', 'fijn', 'kleur')}
    for m in summ:
        a, b = summ[m]['v971'], summ[m]['v98']; summ[m]['wijziging_pct'] = round((b - a) / a * 100, 1) if a else None
    summ['verschil_gem'] = round(sum(r['verschil'] for r in rows) / len(rows), 4) if rows else None
    json.dump({'renderer': label, 'standpunten': len(rows), 'samenvatting': summ, 'per_standpunt': rows}, open(os.path.join(OUT, 'metrics.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps({'renderer': label, 'standpunten': len(rows), 'samenvatting': summ}, ensure_ascii=False))


if __name__ == '__main__':
    main()
