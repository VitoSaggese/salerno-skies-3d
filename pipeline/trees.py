"""Trees: mapped ones from OSM, the others are treetops seen by the 2008 LiDAR. Crown width is not measured."""
import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point

import common as c
from streets import ON_FOOT, streets, width

HEIGHTS = (3, 28)  # metres: below there are cars and hedges, above cranes and pylons
UNKNOWN = 6
# Here the LiDAR sees containers, boats and building sites
EXCLUDED = dict(landuse={"industrial", "port", "harbour", "railway", "construction"}, man_made={"pier", "breakwater"},
                place={"square"}, highway={"pedestrian"}, leisure={"marina", "pitch"}, amenity={"parking"})


def trees(osm, nodes, survey, footprints):
    """[x, z, height, kind]: 0 near a street, 1 far from streets."""
    area, h = c.boundary(), np.nan_to_num(survey.ndsm)
    highest = h.copy()
    for i in range(-2, 3):
        for j in range(-2, 3):
            np.maximum(highest, np.roll(h, (i, j), (0, 1)), out=highest)
    i, j = np.nonzero((h == highest) & (h > HEIGHTS[0]) & (h < HEIGHTS[1]))
    x, z, tall = survey.x0 + 2.0 * j, survey.z0 + 2.0 * i, h[i, j]

    lines = [(LineString(c.points(e["geometry"])), width(t), t["highway"]) for e, t in streets(osm)]
    asphalt = [line.buffer(w / 2 + .3) for line, w, kind in lines if kind not in ON_FOOT]
    bridges = [LineString(c.points(e["geometry"])).buffer(9) for e in osm
               if e["type"] == "way" and e.get("tags", {}).get("bridge", "no") != "no"]
    excluded = [p for e in osm for k, values in EXCLUDED.items() if e.get("tags", {}).get(k) in values
                and (k != "highway" or e["tags"].get("area") == "yes") and (p := c.polygon(e)) is not None]
    forbidden = shapely.union_all([*(p.buffer(2.5) for p in footprints), *asphalt, *bridges, *excluded])
    good = shapely.contains_xy(area.intersection(c.land(osm)), x, z) & ~shapely.contains_xy(forbidden, x, z)
    tops = np.c_[x, z, tall][good]

    # A mapped tree takes the height of the nearest treetop, and replaces those around it
    used = np.zeros(len(tops), bool)
    mapped = [(px, pz, 0) for t, px, pz in nodes if t.get("natural") == "tree" and area.contains(Point(px, pz))]
    out = []
    for px, pz, kind in mapped:
        d = np.hypot(tops[:, 0] - px, tops[:, 1] - pz)
        k = int(d.argmin())
        out.append((px, pz, tops[k, 2] if d[k] < 5 else UNKNOWN, kind))
        used |= d < 5
    index = STRtree([line for line, _, _ in lines])
    p = shapely.points(tops[~used][:, :2])
    near = np.zeros(len(p), bool)
    near[index.query(p, predicate="dwithin", distance=25)[0]] = True
    out += [(a, b, q, int(not n)) for (a, b, q), n in zip(tops[~used], near)]
    print("Trees:", len(out), "from OSM:", len(mapped), "near streets:", sum(t[3] != 1 for t in out))
    return [int(round(v * 10)) if i < 3 else v for t in out for i, v in enumerate(t)]  # decimetres
