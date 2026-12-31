"""Builds the city data. Usage: .venv/Scripts/python pipeline/city.py"""
import collections

import numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient

import common as c
import furniture
import heights
import roofs
import signs
import streets
import terrain
import trees

PIXEL = 0.75  # metres per pixel of the ground map
COLORS = dict(land="#a9a48c", grass="#7f9160", wood="#5f7a4c", beach="#dbcba4", square="#cfc4b1", railway="#6d6258",
              sea="#5d7f86", pitch="#7a9a64")
LANDMARKS = ["Castello di Arechi", "Palazzo di Città", "Stazione Marittima - Molo Manfredi", "Crescent di Salerno"]
CATHEDRAL = 1572255916  # no name in OSM: recognised by its website, cattedraledisalerno.it
SEAFRONT = 185483089  # a stretch of Lungomare Trieste
# Buildings with a model made by landmarks.py
MODELS = {"w104213919", "w1572255916", "w1572255917", "w109259979", "w398179921", "w670934102"}


def elevation(h, grid, x, z):
    """Bilinear height at any point of the grid."""
    fx = np.clip((np.asarray(x) - grid["x0"]) / grid["step"], 0, grid["nx"] - 1.001)
    fz = np.clip((np.asarray(z) - grid["z0"]) / grid["step"], 0, grid["nz"] - 1.001)
    i, j = fz.astype(int), fx.astype(int)
    u, v = fx - j, fz - i
    return (h[i, j] * (1 - u) + h[i, j + 1] * u) * (1 - v) + (h[i + 1, j] * (1 - u) + h[i + 1, j + 1] * u) * v


def parts(p):
    return [g for g in getattr(p, "geoms", [p]) if g.geom_type == "Polygon" and g.area > 4]


def rings(p):
    """Decimetres [x, z, x, z, ...]: the outline first, then the courtyards."""
    return [[round(v * 10) for xy in r.coords[:-1] for v in xy] for r in (p.exterior, *p.interiors)]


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
        id = f"{e['type'][0]}{e['id']}"
        for p in parts(footprint.simplify(0.2)):
            p = orient(p)
            edge = np.array(p.exterior.segmentize(3).coords)
            ground = elevation(h, grid, edge[:, 0], edge[:, 1])
            base, top = float(ground.min()) - 1, float(np.median(ground)) + height
            top = max(top, float(ground.max()) + 2.5)  # on slopes the roof stays above ground
            g = p.representative_point()
            highest = lambda f: float(elevation(h, grid, *shapely.get_coordinates(f.boundary.segmentize(3)).T).max())
            volumes = roofs.volumes(p, survey, highest) if method == "lidar" and id not in MODELS else None
            shape = {"volumes": [[rings(f), round(y, 1), round(sx, 3), round(sz, 3)] for f, y, sx, sz in volumes]} if volumes else {}
            tiles[(int(g.x // c.TILE), int(g.y // c.TILE))].append(
                dict(id=id, rings=rings(p), base=round(base, 1), top=round(top, 1),
                     method=method, type=tags["building"], **shape))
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


def ground(osm, grid, survey):
    """Map of the ground from above: grass, woods, beaches, squares and railways. Streets are in streets.py."""
    x0, z0 = grid["x0"], grid["z0"]
    lx, lz = ((grid[n] - 1) * c.STEP for n in ("nx", "nz"))
    k = 2 / PIXEL  # drawn at double size, then reduced: soft edges
    im = Image.new("RGB", (round(lx * k), round(lz * k)), COLORS["sea"])
    d = ImageDraw.Draw(im)
    pixels = lambda line: [((x - x0) * k, (z - z0) * k) for x, z in line]

    def area(p, color):
        for g in parts(p):
            d.polygon(pixels(g.exterior.coords), fill=COLORS[color])

    area(c.land(osm), "land")
    areas = dict(landuse=dict(grass="grass", forest="wood", farmland="grass", flowerbed="grass"),
                 leisure=dict(park="grass", garden="grass", pitch="pitch", playground="grass", dog_park="grass"),
                 natural=dict(wood="wood", scrub="wood", beach="beach"),
                 man_made=dict(pier="square", breakwater="square"), place=dict(square="square"))
    for key, values in areas.items():
        for e in osm:
            color = values.get(e.get("tags", {}).get(key))
            if color and (p := c.polygon(e)) is not None:
                area(p, color)
    # Green under the trees: more than 2 m above the ground, away from buildings
    crowns = Image.fromarray(((survey.ndsm > 2) * 255).astype("uint8")).resize(im.size, Image.BILINEAR)
    mask = ImageDraw.Draw(crowns)
    for e in osm:
        if e.get("tags", {}).get("building") and (p := c.polygon(e)) is not None:
            for g in parts(p.buffer(3)):
                mask.polygon(pixels(g.exterior.coords), fill=0)
    im.paste(COLORS["wood"], mask=crowns)
    rails = []
    for e in osm:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("tunnel", "no") != "no" or t.get("bridge", "no") != "no":
            continue
        if t.get("railway") == "rail":
            rails.append(LineString(c.points(e["geometry"])))
        elif t.get("highway") in streets.WIDTHS and t.get("area") == "yes" and (p := c.polygon(e)) is not None:
            area(p, "square")
    for line in rails:
        for p in parts(line.buffer(1.5, quad_segs=3)):
            d.polygon(pixels(p.exterior.coords), fill=COLORS["railway"])
            for hole in p.interiors:  # a closed loop must stay empty inside
                d.polygon(pixels(hole.coords), fill=COLORS["land"])
    im = im.resize((round(lx / PIXEL), round(lz / PIXEL)), Image.LANCZOS)
    im.save(c.OUT / "ground.webp", quality=82, method=6)
    return dict(file="ground.webp", width=lx, depth=lz)


def bridges(osm, grid, h):
    """Bridges and viaducts: straight from one end to the other, never below the ground."""
    x0, z0, x1, z1 = c.extent()
    area, out = box(x0 + 10, z0 + 10, x1 - 10, z1 - 10), []
    for e in osm:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("bridge", "no") == "no":
            continue
        width = 4 if t.get("railway") == "rail" else streets.WIDTHS.get(t.get("highway"))
        line = LineString(c.points(e["geometry"]))
        if not width or not area.contains(line):
            continue
        s = np.linspace(0, 1, max(2, int(line.length // 6) + 1))
        q = np.array([line.interpolate(v, normalized=True).coords[0] for v in s])
        below = elevation(h, grid, q[:, 0], q[:, 1])
        y = np.maximum(below[0] + (below[-1] - below[0]) * s, below) + 0.4
        out.append(dict(width=width, points=[round(float(v), 1) for r in zip(q[:, 0], y, q[:, 1]) for v in r]))
    return out


def main():
    c.OUT.mkdir(parents=True, exist_ok=True)
    osm = c.elements()
    near, h = terrain.near(osm)
    far = terrain.background()
    survey = heights.Survey()
    index, methods, places = buildings(osm, near, h, survey)
    c.write_json("scene.json", dict(
        origin=c.ORIGIN, epsg=c.EPSG, convergence=round(c.convergence(), 6), terrain=near, background=far,
        ground=ground(osm, near, survey), buildings=index, heightMethods=methods, places=places,
        bridges=bridges(osm, near, h)))
    streets.masks(osm, near)
    footprints = [p for e in osm if e.get("tags", {}).get("building") and (p := c.polygon(e)) is not None]
    nodes = list(c.nodes())
    c.write_json("trees.json", trees.trees(osm, nodes, survey, footprints))
    things = furniture.furniture(osm, nodes, footprints)
    c.write_json("furniture.json", things)
    walls = [g for p in footprints for g in parts(p.simplify(0.2))]
    shops = signs.shop_names(nodes, walls)
    data = signs.signs(osm, nodes, footprints)
    # The bus stop sign looks along the street, towards those who arrive on the near lane
    data["signs"] += [["busStop", x, z, -dz, dx] for x, z, dx, dz, _ in things["busStops"]]
    c.write_json("signs.json", dict(**data, shopNames=shops, streetNames=signs.street_names(osm, walls, [s[2:4] for s in shops])))
    print("Signs:", len(data["signs"]), "crossings:", len(data["crossings"]), "shop names:", len(shops))


if __name__ == "__main__":
    main()
