"""Shared helpers: load the OSM export, project to local metres, polygons."""
import json, math

SRC = '/home/user/hakot/osm/export.geojson'
FEATURED = {'San Antonio': 'sa', 'Landayan': 'ld', 'Langgam': 'lg', 'San Vicente': 'sv', 'Pacita I': 'p1', 'Pacita II': 'p2'}


def load():
    d = json.load(open(SRC))
    return d['features']


class Proj:
    def __init__(self, lon0, lat0, lat_top):
        self.lon0, self.lat0, self.top = lon0, lat0, lat_top
        self.kx = 111320 * math.cos(math.radians(lat0))
        self.ky = 110540

    def __call__(self, c):
        return ((c[0] - self.lon0) * self.kx, (self.top - c[1]) * self.ky)


def rings(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates'][0]]
    return [p[0] for p in geom['coordinates']]


def inside(pt, ring):
    x, y = pt
    c = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def inside_any(pt, rs):
    return any(inside(pt, r) for r in rs)


def dp(pts, tol):
    """Douglas-Peucker simplification."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1e-9
    best, idx = -1, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        d = abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L if L > 1e-9 else math.hypot(p[0] - a[0], p[1] - a[1])
        if d > best:
            best, idx = d, i
    if best > tol:
        return dp(pts[:idx + 1], tol)[:-1] + dp(pts[idx:], tol)
    return [a, b]


def area(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def centroid(r):
    A = area(r) or 1e-9
    cx = sum((r[i][0] + r[(i + 1) % len(r)][0]) * (r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1]) for i in range(len(r))) / (6 * A)
    cy = sum((r[i][1] + r[(i + 1) % len(r)][1]) * (r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1]) for i in range(len(r))) / (6 * A)
    return cx, cy
