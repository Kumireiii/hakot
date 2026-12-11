"""Turn the OpenStreetMap export into a compact map + road graph for the Hakot mock-up.

Output: /home/user/hakot/src/city.json
"""
import sys, json, math, heapq, random
sys.path.insert(0, '/home/user/hakot/osm')
from common import load, Proj, rings, FEATURED, dp
from shapely.geometry import Polygon, MultiPolygon, Point, LineString, box
from shapely.ops import unary_union

random.seed(1210)
fs = load()
polys = [f for f in fs if f['properties'].get('admin_level') in ('6', '10') and f['geometry']['type'] in ('Polygon', 'MultiPolygon')]
brg_f = [f for f in polys if f['properties']['admin_level'] == '10']
city_f = [f for f in polys if f['properties']['admin_level'] == '6'][0]

lons = [c[0] for f in brg_f for r in rings(f['geometry']) for c in r]
lats = [c[1] for f in brg_f for r in rings(f['geometry']) for c in r]
M = 260  # frame margin in metres
P0 = Proj(min(lons), (min(lats) + max(lats)) / 2, max(lats))
def P(c):
    x, y = P0(c)
    return (x + M, y + M)
W = round((max(lons) - min(lons)) * P0.kx + 2 * M)
H = round((max(lats) - min(lats)) * P0.ky + 2 * M)
frame = box(0, 0, W, H)

def shp(f):
    ps = [Polygon([P(c) for c in r]).buffer(0) for r in rings(f['geometry'])]
    return unary_union(ps)

def d_of(geom, tol=4):
    out = []
    gs = geom.geoms if hasattr(geom, 'geoms') else [geom]
    for g in gs:
        if g.is_empty or g.geom_type != 'Polygon':
            continue
        for ring in [g.exterior, *g.interiors]:
            pts = dp([(round(x), round(y)) for x, y in ring.coords], tol)
            if len(pts) >= 3:
                out.append('M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts) + 'Z')
    return ''.join(out)

# ---------- land, lake, barangays ----------
label_pts = {}
for f in fs:
    if f['geometry']['type'] == 'Point':
        for r in f['properties'].get('@relations', []):
            if r.get('role') == 'label':
                label_pts[r['rel']] = P(f['geometry']['coordinates'])

city = shp(city_f)
bshapes = {f['properties']['name']: shp(f) for f in brg_f}
land_union = unary_union(list(bshapes.values()))
diff = city.difference(land_union)
parts = sorted(diff.geoms if hasattr(diff, 'geoms') else [diff], key=lambda g: -g.area)
city_water = parts[0]
gaps = [g for g in parts[1:] if g.area > 20000]
# extend the lake beyond the city's municipal waters, east of Landayan's shore tip
ld = bshapes['Landayan']
tip = max(ld.exterior.coords if ld.geom_type == 'Polygon' else [c for g in ld.geoms for c in g.exterior.coords], key=lambda c: c[0])
wtop = min(city_water.exterior.coords, key=lambda c: c[1])
east = Polygon([tip, (W + 3000, tip[1] + 1600), (W + 3000, -3000), (wtop[0] - 400, -3000), wtop]).convex_hull
lake = unary_union([city_water, east]).difference(land_union.buffer(1)).intersection(box(-3000, -3000, W + 3000, H + 3000))
city_land = city.difference(city_water)

brgys = []
for f in brg_f:
    name = f['properties']['name']
    g = bshapes[name]
    rid = int(f['properties']['@id'].split('/')[1])
    lp = label_pts.get(rid)
    if not lp or not g.contains(Point(lp)):
        rp = g.representative_point(); lp = (rp.x, rp.y)
    x0, y0, x1, y1 = g.bounds
    brgys.append({'name': name, 'id': FEATURED.get(name) or name.lower().replace(' ', '-').replace('ñ', 'n'),
                  'feat': name in FEATURED, 'd': d_of(g), 'lx': round(lp[0]), 'ly': round(lp[1]),
                  'bb': [round(x0), round(y0), round(x1), round(y1)], 'area': round(g.area)})

# ---------- road graph ----------
CLS = {'trunk': 0, 'secondary': 1, 'tertiary': 2, 'unclassified': 3, 'residential': 3, 'living_street': 3}
ways = []
for f in fs:
    p = f['properties']
    if p.get('highway') in CLS and f['geometry']['type'] == 'LineString':
        ways.append((CLS[p['highway']], p.get('name') or '', [P(c) for c in f['geometry']['coordinates']], f['geometry']['coordinates']))
key = lambda c: (round(c[0], 7), round(c[1], 7))
count = {}
for _, _, _, raw in ways:
    for i, c in enumerate(raw):
        k = key(c)
        count[k] = count.get(k, 0) + (2 if i in (0, len(raw) - 1) else 1)
nid = {}; nodes = []
def node(k, xy):
    if k not in nid:
        nid[k] = len(nodes); nodes.append((round(xy[0], 1), round(xy[1], 1)))
    return nid[k]
names = ['']; nidx = {'': 0}
edges = []  # [a, b, len, cls, name, pts]
for cls, name, pts, raw in ways:
    if name not in nidx:
        nidx[name] = len(names); names.append(name)
    start = 0
    for i in range(1, len(raw)):
        if count[key(raw[i])] > 1 or i == len(raw) - 1:
            seg = pts[start:i + 1]
            L = sum(math.dist(seg[j], seg[j + 1]) for j in range(len(seg) - 1))
            a, b = node(key(raw[start]), seg[0]), node(key(raw[i]), seg[-1])
            if a != b and L > 0.5:
                edges.append([a, b, L, cls, nidx[name], seg[1:-1]])
            start = i
adj = [[] for _ in nodes]
for ei, e in enumerate(edges):
    adj[e[0]].append(ei); adj[e[1]].append(ei)
# largest connected component
comp = [-1] * len(nodes); cid = 0; sizes = []
for s in range(len(nodes)):
    if comp[s] >= 0: continue
    st = [s]; comp[s] = cid; n = 0
    while st:
        u = st.pop(); n += 1
        for ei in adj[u]:
            e = edges[ei]; v = e[1] if e[0] == u else e[0]
            if comp[v] < 0: comp[v] = cid; st.append(v)
    sizes.append(n); cid += 1
main = max(range(cid), key=lambda c: sizes[c])
print('nodes', len(nodes), 'edges', len(edges), 'main component', sizes[main])

def mid(e):
    pts = [nodes[e[0]], *e[5], nodes[e[1]]]
    half = e[2] / 2; acc = 0
    for j in range(len(pts) - 1):
        L = math.dist(pts[j], pts[j + 1])
        if acc + L >= half:
            t = (half - acc) / L if L else 0
            return (pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t), j, t
        acc += L
    return pts[-1], len(pts) - 2, 1

def split(ei):
    """Insert a node at the middle of edge ei; return the new node id."""
    e = edges[ei]
    pts = [nodes[e[0]], *e[5], nodes[e[1]]]
    (mx, my), j, t = mid(e)
    m = len(nodes); nodes.append((round(mx, 1), round(my, 1))); comp.append(comp[e[0]]); adj.append([])
    p1, p2 = pts[1:j + 1], pts[j + 1:-1]
    e1 = [e[0], m, e[2] / 2, e[3], e[4], p1]
    e2 = [m, e[1], e[2] / 2, e[3], e[4], p2]
    edges[ei] = e1
    adj[e[1]].remove(ei); adj[m].append(ei)
    edges.append(e2); ne = len(edges) - 1
    adj[m].append(ne); adj[e[1]].append(ne)
    return m

# ---------- households on real residential streets ----------
PLAN = {'sa': (14, 3), 'ld': (14, 3), 'lg': (12, 2), 'sv': (12, 2), 'p1': (13, 3), 'p2': (13, 3)}
used = set(); households = []; streets_by_b = {}
cand_all = [ei for ei, e in enumerate(edges) if e[3] == 3 and comp[e[0]] == main and e[2] > 28]
for b in brgys:
    if not b['feat']: continue
    g = bshapes[b['name']].buffer(-15)
    cand = [(ei, mid(edges[ei])[0]) for ei in cand_all if g.contains(Point(mid(edges[ei])[0]))]
    n_hh, n_pk = PLAN[b['id']]
    # purok centres: densest residential spots, kept apart
    centres = []
    pts = [c for _, c in cand]
    dens = [(sum(1 for q in pts if math.dist(p, q) < 220), p) for p in pts[::2]]
    dens.sort(key=lambda t: -t[0])
    for dn, p in dens:
        if all(math.dist(p, c) > 650 for c in centres):
            centres.append(p)
        if len(centres) == n_pk: break
    per = [n_hh // n_pk + (1 if i < n_hh % n_pk else 0) for i in range(n_pk)]
    for pi, c in enumerate(centres):
        near = sorted([t for t in cand if math.dist(t[1], c) < 300 and t[0] not in used], key=lambda t: math.dist(t[1], c))
        named = [t for t in near if names[edges[t[0]][4]]]
        pool = named if len(named) >= per[pi] * 1.5 else near
        chosen = [pool[0]]
        while len(chosen) < per[pi] and len(chosen) < len(pool):
            nxt = max((t for t in pool if t not in chosen), key=lambda t: min(math.dist(t[1], s[1]) for s in chosen))
            chosen.append(nxt)
        for ei, _ in chosen:
            used.add(ei)
        for ei, _ in chosen:
            street = names[edges[ei][4]] or 'Unnamed street'
            households.append({'b': b['id'], 'pk': pi + 1, 'st': street, 'ei': ei})
# split edges (after choosing, so indexes stay valid) and assign codes
for i, h in enumerate(households):
    h['n'] = split(h.pop('ei'))
cnt = {}
for h in households:
    cnt[h['b']] = cnt.get(h['b'], 0) + 1
    h['code'] = f"{h['b'].upper()}-{cnt[h['b']]:02d}"
# streets with households: their edges inside the barangay, for the serviced tracker
for b in brgys:
    if not b['feat']: continue
    g = bshapes[b['name']].buffer(20)
    sts = {}
    for h in households:
        if h['b'] == b['id'] and h['st'] != 'Unnamed street':
            sts.setdefault(h['st'], [])
    for st in sts:
        ni = nidx[st]
        sts[st] = [ei for ei, e in enumerate(edges) if e[4] == ni and g.contains(Point(mid(e)[0]))]
    streets_by_b[b['id']] = sts

# ---------- depot and MRF (simulated locations) ----------
def nearest_node(pt, cls_max):
    best = None
    for ei, e in enumerate(edges):
        if e[3] > cls_max or comp[e[0]] != main: continue
        for v in (e[0], e[1]):
            d = math.dist(nodes[v], pt)
            if best is None or d < best[0]: best = (d, v)
    return best[1]
nueva = bshapes['Nueva'].representative_point()
depot = nearest_node((nueva.x, nueva.y), 2)
chry = bshapes['Chrysanthemum']
cx0, cy0, cx1, cy1 = chry.bounds
mrf = nearest_node(((cx0 + cx1) / 2, cy1 - 150), 2)

# ---------- simplify edge geometry, export ----------
out_edges = []
for e in edges:
    pts = dp([nodes[e[0]], *[(round(x), round(y)) for x, y in e[5]], nodes[e[1]]], 2.5)[1:-1]
    out_edges.append([e[0], e[1], round(e[2], 1), e[3], e[4], [round(v) for p in pts for v in p]])
labels = []
for nm in set(names[e[4]] for e in edges if e[3] <= 1 and names[e[4]]):
    es = [e for e in edges if names[e[4]] == nm]
    e = max(es, key=lambda e: e[2])
    (mx, my), j, t = mid(e)
    pts = [nodes[e[0]], *e[5], nodes[e[1]]]
    a = math.degrees(math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]))
    if a > 90: a -= 180
    if a < -90: a += 180
    labels.append({'t': nm, 'x': round(mx), 'y': round(my), 'a': round(a)})
water = []
for f in fs:
    if f['properties'].get('waterway') in ('river', 'stream') and f['geometry']['type'] == 'LineString':
        pts = dp([P(c) for c in f['geometry']['coordinates']], 4)
        water.append('M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts))

data = {
    'W': W, 'H': H, 'attr': '© OpenStreetMap contributors',
    'lake': d_of(lake, 6), 'land': d_of(city_land, 6), 'gaps': d_of(unary_union(gaps), 6) if gaps else '',
    'brgys': brgys, 'water': ''.join(water), 'labels': labels,
    'nodes': [round(v) for p in nodes for v in p], 'edges': out_edges, 'names': names,
    'hh': households, 'streets': streets_by_b, 'depot': depot, 'mrf': mrf,
}
s = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
open('/home/user/hakot/src/city.json', 'w').write(s)
print('frame', W, H, 'bytes', len(s), 'households', len(households), 'gaps', len(gaps))
print('streets', {k: list(v) for k, v in streets_by_b.items()})
print('depot', nodes[depot], 'mrf', nodes[mrf])
