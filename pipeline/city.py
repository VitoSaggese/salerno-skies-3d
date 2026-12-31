"""Builds the city data. Usage: .venv/Scripts/python pipeline/city.py"""
import collections

import numpy as np
from shapely.geometry import LineString
from shapely.geometry.polygon import orient

import common as c
import heights
import terrain

LANDMARKS = ["Castello di Arechi", "Palazzo di Città", "Stazione Marittima - Molo Manfredi", "Crescent di Salerno"]
CATHEDRAL = 1572255916  # no name in OSM: recognised by its website, cattedraledisalerno.it
SEAFRONT = 185483089  # a stretch of Lungomare Trieste


def elevation(h, grid, x, z):
    """Bilinear height at any point of the grid."""
    fx = np.clip((np.asarray(x) - grid["x0"]) / grid["step"], 0, grid["nx"] - 1.001)
    fz = np.clip((np.asarray(z) - grid["z0"]) / grid["step"], 0, grid["nz"] - 1.001)
    i, j = fz.astype(int), fx.astype(int)
    u, v = fx - j, fz - i
    return (h[i, j] * (1 - u) + h[i, j + 1] * u) * (1 - v) + (h[i + 1, j] * (1 - u) + h[i + 1, j + 1] * u) * v


def parts(p):
    return [g for g in getattr(p, "geoms", [p]) if g.geom_type == "Polygon" and g.area > 4]


def buildings(osm, grid, h, survey):
    area = c.boundary()
    tiles, methods, places = collections.defaultdict(list), collections.Counter(), {}
    for e in osm:
        tags = e.get("tags", {})
        if tags.get("building", "no") == "no" or tags.get("location") == "underground":
            continue
        footprint = c.polygon(e)
        if footprint is None or not area.contains(footprint.representative_point()):
            continue
        height, method = heights.height(tags, footprint, survey)
        methods[method] += 1
        for p in parts(footprint.simplify(0.2)):
            p = orient(p)
            edge = np.array(p.exterior.segmentize(3).coords)
            ground = elevation(h, grid, edge[:, 0], edge[:, 1])
            base, top = float(ground.min()) - 1, float(np.median(ground)) + height
            top = max(top, float(ground.max()) + 2.5)  # on slopes the roof stays above ground
            # Decimetres [x, z, x, z, ...]: the outline first, then the courtyards
            rings = [[round(v * 10) for xy in r.coords[:-1] for v in xy] for r in (p.exterior, *p.interiors)]
            g = p.representative_point()
            tiles[(int(g.x // c.TILE), int(g.y // c.TILE))].append(
                dict(id=f"{e['type'][0]}{e['id']}", rings=rings, base=round(base, 1), top=round(top, 1),
                     method=method, type=tags["building"]))
            name = "Duomo" if e["id"] == CATHEDRAL else tags.get("name")
            if name in LANDMARKS or name == "Duomo":
                places[name.split(" - ")[0].replace(" di Salerno", "")] = [round(g.x, 1), round(top, 1), round(g.y, 1)]
    seafront = next(e for e in osm if e["id"] == SEAFRONT)
    m = LineString(c.points(seafront["geometry"])).interpolate(0.5, normalized=True)
    places["Lungomare"] = [round(m.x, 1), round(float(elevation(h, grid, m.x, m.y)), 1), round(m.y, 1)]
    index = []
    for (i, j), items in sorted(tiles.items()):
        name = f"buildings/{i}_{j}.json"
        c.write_json(name, items)
        index.append(dict(file=name, x=(i + .5) * c.TILE, z=(j + .5) * c.TILE))
    print("Buildings:", sum(methods.values()), dict(methods))
    return index, dict(methods), places


def main():
    c.OUT.mkdir(parents=True, exist_ok=True)
    osm = c.elements()
    near, h = terrain.near(osm)
    far = terrain.background()
    index, methods, places = buildings(osm, near, h, heights.Survey())
    c.write_json("scene.json", dict(
        origin=c.ORIGIN, epsg=c.EPSG, convergence=round(c.convergence(), 6), terrain=near, background=far,
        buildings=index, heightMethods=methods, places=places))


if __name__ == "__main__":
    main()
