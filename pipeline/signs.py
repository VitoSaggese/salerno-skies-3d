"""Road paint, traffic signs, street names and shop names.

From OSM: names, one-way streets, speed limits, lanes, crossings, stops and shops.
Placed by rule: give-way signs, and the exact point of every pole and of every sign on a wall.
"""
import collections
import math

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point
from shapely.ops import substring, unary_union

import common as c
from heights import number
from streets import ON_FOOT, streets, width as street_width

RANK = dict(motorway=6, motorway_link=5, primary=4, primary_link=4, secondary=3, secondary_link=3, tertiary=2,
            residential=1, unclassified=1, living_street=0)


class Network:
    """Junctions: points where at least three stretches open to cars meet."""

    def __init__(self, osm):
        self.ways = [(t, [(p["lat"], p["lon"]) for p in e["geometry"]], c.points(e["geometry"]), street_width(t))
                     for e, t in streets(osm) if t["highway"] in RANK]
        self.nodes = collections.defaultdict(list)
        for i, (_, keys, _, _) in enumerate(self.ways):
            for j, k in enumerate(keys):
                self.nodes[k].append((i, j))
        self.junctions = {k: v for k, v in self.nodes.items()
                          if sum((j > 0) + (j < len(self.ways[i][1]) - 1) for i, j in v) >= 3}

    def arms(self):
        """(tags, line leaving the junction, width, junction radius, highest rank, whether it goes the way of the street)."""
        for key, here in self.junctions.items():
            for i, j in here:
                t, keys, g, w = self.ways[i]
                others = [self.ways[a] for a, _ in here if a != i]
                radius = max([v[3] for v in others] or [w]) / 2
                rank = max(RANK[self.ways[a][0]["highway"]] for a, _ in here)
                for way in (1, -1):
                    end = j
                    while 0 <= end + way < len(keys):
                        end += way
                        if keys[end] in self.junctions:
                            break
                    if end != j:
                        yield t, LineString(g[j:end + 1] if way == 1 else g[end:j + 1][::-1]), w, radius, rank, way == 1

    def stretches(self):
        """Streets between junctions: (tags, line, width, junction at the start, junction at the end)."""
        for t, keys, g, w in self.ways:
            cuts = [0, *[j for j in range(1, len(g) - 1) if keys[j] in self.junctions], len(g) - 1]
            for a, b in zip(cuts, cuts[1:]):
                yield t, LineString(g[a:b + 1]), w, keys[a] in self.junctions, keys[b] in self.junctions


def _along(line, s):
    """Point and direction after `s` metres."""
    a, b = line.interpolate(max(s - .5, 0)), line.interpolate(min(s + .5, line.length))
    n = math.dist((a.x, a.y), (b.x, b.y)) or 1
    p = line.interpolate(s)
    return (p.x, p.y), ((b.x - a.x) / n, (b.y - a.y) / n)


class Spaced:
    """Keeps only things far enough from each other."""

    def __init__(self):
        self.kept = collections.defaultdict(list)

    def add(self, p, distance, group=None):
        if any(math.dist(p, q) < distance for q in self.kept[group]):
            return False
        self.kept[group].append(p)
        return True


def signs(osm, nodes, footprints):
    area, network = c.boundary(), Network(osm)
    walls = STRtree(footprints)
    asphalt = STRtree([LineString(g).buffer(w / 2) for _, _, g, w in network.ways])
    free = lambda p: not len(walls.query(Point(p).buffer(0.3), predicate="intersects"))
    r2 = lambda *v: [round(float(k), 2) for k in v]
    lines, crossings, arrows, poles = [], [], [], []
    spaced = Spaced()

    def zebra(p, d, w, with_signs):
        if area.contains(Point(p)) and spaced.add(p, 5, "zebra"):
            crossings.append(r2(*p, *d, w))
            for side in (1, -1) if with_signs else ():
                sign("crossing", p, d, w, side)

    def sign(kind, p, d, w, side=1, distance=0):
        """On the right of those who travel along `d` (side -1: the other way), facing them."""
        dx, dz = d[0] * side, d[1] * side
        q = (p[0] - dz * (w / 2 + .7) - dx * 2.6, p[1] + dx * (w / 2 + .7) - dz * 2.6)
        if not area.contains(Point(q)) or not free(q) or len(asphalt.query(Point(q), predicate="intersects")):
            return
        if spaced.add(q, 1.2) and (not distance or spaced.add(q, distance, kind)):
            poles.append([kind, *r2(*q, -dx, -dz)])

    # In OSM crossings, stops and give-ways are points on the street
    roads = [(t, LineString(c.points(e["geometry"])), street_width(t)) for e, t in streets(osm) if t["highway"] not in ON_FOOT]
    tree = STRtree([l for _, l, _ in roads])
    centers = [Point(network.ways[v[0][0]][2][v[0][1]]) for v in network.junctions.values()]
    junctions = STRtree(centers)

    def on_road(x, z):
        i = tree.nearest(Point(x, z))
        t, l, w = roads[i]
        return (t, l, w, l.project(Point(x, z))) if l.distance(Point(x, z)) < 3 else None

    for t, x, z in nodes:
        kind = t.get("highway")
        if kind == "crossing" and t.get("crossing") != "unmarked" and t.get("crossing:markings") != "no" and (v := on_road(x, z)):
            zebra(*_along(v[1], v[3]), v[2], RANK.get(v[0]["highway"], 0) >= 2)
        elif kind in ("stop", "give_way") and (v := on_road(x, z)):
            p, d = _along(v[1], v[3])
            way = {"forward": 1, "backward": -1}.get(t.get("direction"))
            if way is None:  # for those who go towards the nearest junction
                q = centers[junctions.nearest(Point(p))]
                way = 1 if (q.x - p[0]) * d[0] + (q.y - p[1]) * d[1] > 0 else -1
            if area.contains(Point(p)):
                spaced.add(p, 0, "stopped")
                sign("stop" if kind == "stop" else "giveWay", p, (d[0] * way, d[1] * way), v[2])
    zebras = unary_union([LineString([(x - dx * 2.2, z - dz * 2.2), (x + dx * 2.2, z + dz * 2.2)]).buffer(w / 2 + .5, cap_style="flat")
                          for x, z, dx, dz, w in crossings])

    for t, line, w, radius, rank, along in network.arms():
        highway, one_way = t["highway"], t.get("oneway") in ("yes", "1")
        if RANK[highway] >= 5 or line.length < radius + 9:
            continue
        # `d` goes away from the junction
        p, d = _along(line, radius + 3)
        if one_way and along:
            sign("oneWay", *_along(line, radius + 6), w)
        elif one_way:
            sign("noEntry", *_along(line, radius + 5), w)
        if RANK[highway] < rank and not (one_way and along) and rank >= 2 and not any(math.dist(p, q) < 25 for q in spaced.kept["stopped"]):
            sign("giveWay", *_along(line, radius + 1), w, -1)
            half = w / (2 if one_way else 4)
            shift = 0 if one_way else w / 4
            q = _along(line, radius + 1)[0]
            if area.contains(Point(q)) and not zebras.intersects(Point(q).buffer(w / 2)):
                # Stop line on the half of those who arrive
                lines.append([0.5, 0.6, 0.4] + r2(*[v for o in (shift - half + .2, shift + half - .2)
                                                 for v in (q[0] + d[1] * o, q[1] - d[0] * o)]))
        limit = t.get("maxspeed", "")
        if limit in ("20", "30", "40", "50") and (along or not one_way):
            if spaced.add(p, 220, t.get("name", "") + limit):
                sign("speed" + limit, *_along(line, radius + 10), w)
        if one_way and along and line.length > 32 and RANK[highway] >= 1:
            lanes = int(number(t.get("lanes")) or 1)
            q, dq = _along(line, radius + 13)
            for k in range(lanes):
                o = -w / 2 + w * (k + .5) / lanes
                f = (q[0] - dq[1] * o, q[1] + dq[0] * o)
                if area.contains(Point(f)) and zebras.distance(Point(f)) > 2.5:
                    arrows.append(r2(*f, *dq))

    for t, line, w, a, b in network.stretches():
        lanes, one_way = int(number(t.get("lanes")) or 0), t.get("oneway") in ("yes", "1")
        s0, s1 = 9 if a else 0, line.length - (9 if b else 0)
        if s1 - s0 < 8:
            continue
        piece = substring(line, s0, s1).intersection(area).difference(zebras)
        offsets = []
        if one_way and lanes >= 2:
            offsets = [(-w / 2 + w * k / lanes, 3, 4.5) for k in range(1, lanes)]
        elif not one_way and (RANK[t["highway"]] >= 2 or lanes >= 2):
            offsets = [(0, 3, 3)]
        if RANK[t["highway"]] >= 3:
            offsets += [(w / 2 - .35, 0, 0), (-w / 2 + .35, 0, 0)]
        for o, dash, gap in offsets:
            for g in getattr(piece, "geoms", [piece]):
                if g.geom_type != "LineString" or g.length < 5:
                    continue
                moved = g.offset_curve(o) if o else g
                for h in getattr(moved, "geoms", [moved]):
                    if h.length > 5:
                        lines.append([0.13, dash, gap] + r2(*[v for q in h.simplify(.05).coords for v in q]))
    return dict(lines=lines, crossings=crossings, arrows=arrows, signs=poles)


def _on_wall(p, footprint, half):
    """Point of the wall nearest to `p`: (distance, x, z, nx, nz) or None. `half` is half the width of what hangs there."""
    edge = list(footprint.exterior.coords) if footprint.geom_type == "Polygon" else []
    best = None
    for a, b in zip(edge, edge[1:]):
        side = LineString([a, b])
        if side.length < 2 * half + .2:
            continue
        q = side.interpolate(min(max(side.project(p), half), side.length - half))
        n = ((b[1] - a[1]) / side.length, (a[0] - b[0]) / side.length)
        if footprint.contains(Point(q.x + n[0] * .3, q.y + n[1] * .3)):
            n = (-n[0], -n[1])
        if footprint.contains(Point(q.x + n[0] * .3, q.y + n[1] * .3)):
            continue
        if best is None or q.distance(p) < best[0]:
            best = (q.distance(p), q.x + n[0] * .14, q.y + n[1] * .14, *n)
    return best


FOOD = {"bar", "cafe", "restaurant", "fast_food", "pub", "ice_cream"}


def shop_names(nodes, footprints):
    """Names of shops and bars, on the wall nearest to their OSM point: [name, kind, x, z, nx, nz]."""
    area, tree, spaced, out = c.boundary(), STRtree(footprints), Spaced(), []
    for t, x, z in nodes:
        kind = ("food" if t.get("amenity") in FOOD or t.get("shop") in ("pastry", "bakery") else
                "pharmacy" if t.get("amenity") == "pharmacy" else "bank" if t.get("amenity") == "bank" else
                "hotel" if t.get("tourism") == "hotel" else "shop" if t.get("shop", "vacant") != "vacant" else None)
        p = Point(x, z)
        if not kind or not t.get("name") or not area.contains(p):
            continue
        # Only walls with free space in front
        walls = [m for i in tree.query(p.buffer(10), predicate="intersects") if (m := _on_wall(p, footprints[i], 1.4))
                 and not len(tree.query(Point(m[1] + m[3] * 1.2, m[2] + m[4] * 1.2), predicate="within"))]
        if walls and (m := min(walls))[0] < 10 and spaced.add(m[1:3], 2.9):
            out.append([t["name"], kind, *[round(float(v), 2) for v in m[1:]]])
    return out


def street_names(osm, footprints, taken):
    """Name of the street on walls along it."""
    area, tree, spaced, out = c.boundary(), STRtree(footprints), Spaced(), []
    for m in taken:
        spaced.add(m, 0)
    for e, t in streets(osm):
        name = t.get("name")
        if not name or t["highway"].startswith("motorway"):
            continue
        line = LineString(c.points(e["geometry"]))
        for s in np.arange(min(5, line.length / 2), line.length, 60):
            p = line.interpolate(float(s))
            if not area.contains(p):
                continue
            i = tree.nearest(p)
            best = _on_wall(p, footprints[i], 1.2)
            if best and best[0] < 13 and spaced.add(best[1:3], 2.4) and spaced.add(best[1:3], 110, name):
                out.append([name, *[round(float(v), 2) for v in best[1:]]])
    return out
