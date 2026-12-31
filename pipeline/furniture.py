"""Bus stops, benches, bollards, bins and drinking fountains, where OSM has them. They all face the nearest street."""
import math

from shapely import STRtree
from shapely.geometry import LineString, Point

import common as c
from streets import ON_FOOT, streets


def furniture(osm, nodes, footprints):
    area = c.boundary()
    lines = [LineString(c.points(e["geometry"])) for e, t in streets(osm) if t["highway"] not in ON_FOOT]
    tree, buildings = STRtree(lines), STRtree(footprints)
    here = [(t, x, z) for t, x, z in nodes if area.contains(Point(x, z)) and not len(buildings.query(Point(x, z), predicate="within"))]

    def to_street(x, z):
        """Direction of the nearest street."""
        l = lines[tree.nearest(Point(x, z))]
        q = l.interpolate(l.project(Point(x, z)))
        n = math.hypot(q.x - x, q.y - z)
        return ((q.x - x) / n, (q.y - z) / n) if n > .3 else (0.0, 1.0)

    def places(key, values):
        return [[round(v, 2) for v in (x, z, *to_street(x, z))] for t, x, z in here if t.get(key) in values]

    stops = [(t, x, z) for t, x, z in here if t.get("highway") == "bus_stop"]
    return dict(
        benches=places("amenity", {"bench"}), bins=places("amenity", {"waste_basket"}),
        fountains=places("amenity", {"drinking_water"}), bollards=places("barrier", {"bollard"}),
        busStops=[[round(v, 2) for v in (x, z, *to_street(x, z))] + [int(t.get("shelter") == "yes")] for t, x, z in stops],
    )
