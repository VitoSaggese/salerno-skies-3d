"""Roof shapes from the LiDAR: volumes of different heights, flat or pitched.

An OSM footprint is often a whole block. It is cut where the measured height jumps, and each part gets
the roof that best fits its points: flat, one pitch or two.
"""
import math

import numpy as np
import shapely
from shapely.affinity import rotate
from shapely.geometry import Polygon, box
from shapely.geometry.polygon import orient

JUMP = 2.2  # smallest difference between two volumes, in metres
AREA, SIDE = 35, 4.5  # smallest volume
COURTYARD = 2.2  # lower than this it is a courtyard, not a building
MAX_CUTS = 6
WELL = 4  # how much lower an inner area must be, in metres


def _surfaces(g):
    """Only parts with a surface: cuts can leave lines and points."""
    return shapely.union_all([k for k in getattr(g, "geoms", [g]) if k.geom_type == "Polygon" and k.area > 0.5])


def _best_cut(p):
    """Best cut of the points (u, v, h): (gain, axis, position) or None."""
    n, best = len(p), None
    total = p[:, 2].var() * n
    for axis in (0, 1):
        q = p[np.argsort(p[:, axis])]
        s, s2 = np.cumsum(q[:, 2]), np.cumsum(q[:, 2] ** 2)
        k = np.arange(1, n)
        sse = s2[:-1] - s[:-1] ** 2 / k + (s2[-1] - s2[:-1]) - (s[-1] - s[:-1]) ** 2 / (n - k)
        # Cut only between rows of points, away from the edges
        ok = (np.diff(q[:, axis]) > 1e-3) & (q[:-1, axis] - q[0, axis] > SIDE - 1) & (q[-1, axis] - q[1:, axis] > SIDE - 1)
        if not ok.any():
            continue
        i = int(np.argmin(np.where(ok, sse, np.inf)))
        if best is None or total - sse[i] > best[0]:
            best = (total - sse[i], axis, (q[i, axis] + q[i + 1, axis]) / 2)
    return best and (best[0] / max(total, 1e-6), *best[1:])


def _two_pitches(p):
    """Two equal pitches: (error, axis across the ridge, ridge, slope, ridge height)."""
    best = None
    for axis in (0, 1):
        lo, hi = p[:, axis].min(), p[:, axis].max()
        if not 5 < hi - lo < 26:
            continue
        for c in np.linspace(lo + 0.35 * (hi - lo), lo + 0.65 * (hi - lo), 7):
            d = np.abs(p[:, axis] - c)
            a = np.vstack([np.ones_like(d), -d]).T
            (y, k), *_ = np.linalg.lstsq(a, p[:, 2], rcond=None)
            r = float(np.sqrt(np.mean((a @ (y, k) - p[:, 2]) ** 2)))
            if 0.14 < k < 0.75 and (best is None or r < best[0]):
                best = (r, axis, c, k, y)
    return best


def _one_pitch(p):
    """One pitch: (error, slope along u, slope along v, height at the origin)."""
    a = np.stack([p[:, 0], p[:, 1], np.ones(len(p))], 1)
    x, *_ = np.linalg.lstsq(a, p[:, 2], rcond=None)
    k = math.hypot(x[0], x[1])
    return (float(np.sqrt(np.mean((a @ x - p[:, 2]) ** 2))), *x) if 0.1 < k < 0.7 else None


def _clean(g):
    """Valid outlines in decimetres, without splinters or tiny holes."""
    g = g.buffer(-0.4, join_style="mitre").buffer(0.4, join_style="mitre", mitre_limit=2).simplify(0.15)
    g = shapely.set_precision(g, 0.1)
    for k in getattr(g, "geoms", [g]):
        if k.geom_type == "Polygon" and k.area > 6:
            yield orient(Polygon(k.exterior, [r for r in k.interiors if Polygon(r).area > 12]))


def _wells(shape, q):
    """Courtyards and low parts inside the building: areas much lower than the median."""
    if len(q) < 30:
        return []
    low = q[:, 2] < np.median(q[:, 2]) - WELL
    cells = shapely.union_all([box(u - 1.05, v - 1.05, u + 1.05, v + 1.05) for u, v in q[low, :2]]) if low.sum() > 6 else None
    found = []
    for g in getattr(cells, "geoms", [cells] if cells else []):
        g = g.buffer(-1.1).buffer(1.1)
        for k in getattr(g, "geoms", [g]):
            if k.is_empty or k.area < 28:
                continue
            frame = box(*k.bounds)
            k = (frame if k.area > 0.55 * frame.area else k.simplify(1.6).buffer(0)).intersection(shape)
            if k.geom_type == "Polygon" and 28 < k.area < 0.6 * shape.area:
                found.append(k)
    return found


def volumes(p, survey, ground):
    """Parts of `p`: (polygon, height at its first point, slope along x, slope along z). None to keep it whole."""
    x, z, h, above = survey.samples(p)
    if len(h) < 8:
        return None
    r = shapely.minimum_rotated_rectangle(p)
    a, b = np.array(r.exterior.coords[0]), np.array(r.exterior.coords[1])
    angle = math.degrees(math.atan2(*(b - a)[::-1]))
    o = p.centroid
    t = math.radians(angle)
    u, v = (x - o.x) * math.cos(t) + (z - o.y) * math.sin(t), -(x - o.x) * math.sin(t) + (z - o.y) * math.cos(t)
    straight = rotate(p, -angle, origin=o)
    points = np.stack([u + o.x, v + o.y, h, above], 1)
    result = []

    def split(shape, q, cuts):
        if shape.is_empty or shape.area < 1:
            return
        if len(q) >= 6:
            h = q[:, 2]
            pitches = _two_pitches(q) if len(q) >= 10 and shape.area > 45 else None
            spread = float(np.sqrt(np.mean((h - np.median(h)) ** 2)))
            if pitches and pitches[0] < 0.85 and pitches[0] < 0.72 * spread:
                return result.append((shape, q, pitches))
            one = _one_pitch(q) if len(q) >= 8 and shape.area < 700 else None
            if one and one[0] < 0.7 and one[0] < 0.6 * spread:
                return result.append((shape, q, one))
            t = _best_cut(q) if cuts < MAX_CUTS and spread > 0.8 and shape.area > 2 * AREA else None
            if t:
                _, axis, c = t
                before = q[:, axis] < c
                x0, y0, x1, y1 = shape.bounds
                halves = [box(x0 - 1, y0 - 1, c, y1 + 1), box(c, y0 - 1, x1 + 1, y1 + 1)] if axis == 0 else \
                    [box(x0 - 1, y0 - 1, x1 + 1, c), box(x0 - 1, c, x1 + 1, y1 + 1)]
                pieces = [_surfaces(shape.intersection(m)) for m in halves]
                if abs(np.median(h[before]) - np.median(h[~before])) > JUMP and min(m.area for m in pieces) > AREA and t[0] > 0.25:
                    split(pieces[0], q[before], cuts + 1)
                    split(pieces[1], q[~before], cuts + 1)
                    return
        result.append((shape, q, None))

    for k in _wells(straight, points):
        inside = shapely.contains_xy(k, points[:, 0], points[:, 1])
        if inside.sum() < 5:
            continue
        # Open down to the ground, or just a low part?
        if np.median(points[inside, 3]) > 3.5:
            result.append((k, points[inside], None))
        straight, points = _surfaces(straight.difference(k)), points[~inside]
    for g in getattr(straight, "geoms", [straight]):
        if g.geom_type == "Polygon":
            split(g, points[shapely.contains_xy(g, points[:, 0], points[:, 1])], 0)
    roofs = []

    def add(shape, plane):
        for g in getattr(shape, "geoms", [shape]):
            if g.geom_type != "Polygon" or g.area < 1:
                continue
            for r in _clean(rotate(g, angle, origin=o)):
                x0, z0 = r.exterior.coords[0]
                roofs.append((r, *plane(x0, z0)))

    whole = min(shapely.box(*p.bounds).area, 1e9)
    for shape, q, pitches in result:
        if len(q) and np.median(q[:, 3]) < COURTYARD and shape.area > AREA and shape.area < 0.6 * whole:
            continue  # a courtyard missing in OSM
        lowest = ground(rotate(shape, angle, origin=o)) + 2.5
        if pitches and len(pitches) == 4:
            _, ku, kv, y0 = pitches
            low = min(ku * a + kv * b + y0 for a, b in shapely.get_coordinates(shape))
            y0 += max(lowest - low, 0)
            gx, gz = ku * math.cos(t) - kv * math.sin(t), ku * math.sin(t) + kv * math.cos(t)

            def sloping(px, pz):
                u, v = px - o.x, pz - o.y
                return (ku * (u * math.cos(t) + v * math.sin(t) + o.x) + kv * (-u * math.sin(t) + v * math.cos(t) + o.y) + y0, gx, gz)
            add(shape, sloping)
        elif pitches:
            _, axis, c, k, y = pitches
            x0, y0, x1, y1 = shape.bounds
            halves = [(box(x0 - 1, y0 - 1, c, y1 + 1), 1), (box(c, y0 - 1, x1 + 1, y1 + 1), -1)] if axis == 0 else \
                [(box(x0 - 1, y0 - 1, x1 + 1, c), 1), (box(x0 - 1, c, x1 + 1, y1 + 1), -1)]
            widest = max(c - shape.bounds[axis], shape.bounds[axis + 2] - c)
            y = max(y, lowest + k * widest)
            # The slope, turned back into scene coordinates
            e = (math.cos(t), math.sin(t)) if axis == 0 else (-math.sin(t), math.cos(t))
            for m, s in halves:
                def plane(px, pz, s=s):
                    w = (px - o.x) * e[0] + (pz - o.y) * e[1] + (o.x if axis == 0 else o.y)
                    return y + s * k * (w - c), s * k * e[0], s * k * e[1]
                add(shape.intersection(m), plane)
        else:
            y = max(float(np.median(q[:, 2])) if len(q) else float(np.median(h)), lowest)
            add(shape, lambda *_: (y, 0.0, 0.0))
    return roofs or None
