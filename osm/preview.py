"""Render a quick SVG preview of the export to decide map framing."""
import sys
sys.path.insert(0, '/home/user/hakot/osm')
from common import *

fs = load()
brg = [f for f in fs if f['properties'].get('admin_level') == '10' and f['geometry']['type'] in ('Polygon', 'MultiPolygon')]
lons = [c[0] for f in brg for r in rings(f['geometry']) for c in r]
lats = [c[1] for f in brg for r in rings(f['geometry']) for c in r]
P = Proj(min(lons), (min(lats) + max(lats)) / 2, max(lats))
W = (max(lons) - min(lons)) * P.kx
Hh = (max(lats) - min(lats)) * P.ky
print('land extent m', round(W), round(Hh))
city = [f for f in fs if f['properties'].get('admin_level') == '6'][0]
s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-300 -300 {W+600} {Hh+600}" width="1400" height="{1400*(Hh+600)/(W+600):.0f}" style="background:#ddd">']
for r in rings(city['geometry']):
    s.append('<path d="M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in map(P, r)) + 'Z" fill="#9cd" stroke="#357" stroke-width="20"/>')
for f in brg:
    n = f['properties']['name']
    for r in rings(f['geometry']):
        pts = [P(c) for c in r]
        s.append('<path d="M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts) + f'Z" fill="{"#f6c" if n in FEATURED else "#f4f0e6"}" stroke="#555" stroke-width="12"/>')
    cx, cy = centroid([P(c) for c in rings(f['geometry'])[0]])
    s.append(f'<text x="{cx:.0f}" y="{cy:.0f}" font-size="150" text-anchor="middle">{n}</text>')
cls = {'trunk': ('#c33', 30), 'secondary': ('#e80', 22), 'tertiary': ('#aa0', 16), 'residential': ('#777', 6), 'unclassified': ('#777', 6), 'living_street': ('#777', 6)}
for f in fs:
    h = f['properties'].get('highway')
    if h and f['geometry']['type'] == 'LineString':
        c, w = cls[h]
        s.append('<path d="M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in map(P, f['geometry']['coordinates'])) + f'" fill="none" stroke="{c}" stroke-width="{w}"/>')
    if f['properties'].get('waterway'):
        s.append('<path d="M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in map(P, f['geometry']['coordinates'])) + '" fill="none" stroke="#28c" stroke-width="14"/>')
s.append('</svg>')
open('/tmp/claude-0/s/240550796829/scratchpad/preview.svg', 'w').write('\n'.join(s))
