"""Shared paths, coordinates and geometry. Scene: x = east, z = south, metres in UTM 33N."""
import json
import math
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import polygonize, unary_union

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "public" / "data"
EPSG = 32633

# 40.68 N 14.76 E in UTM, rounded. Do NOT change it when the area grows: everything would move
ORIGIN = (479718.0, 4503263.0)

STEP = 4  # metres between terrain points
MARGIN = 300  # metres of terrain around the area
TILE = 500  # side of a building tile, in metres

_to_utm = Transformer.from_crs(4326, EPSG, always_xy=True)


def to_scene(lon, lat):
    e, n = _to_utm.transform(lon, lat)
    return np.asarray(e) - ORIGIN[0], ORIGIN[1] - np.asarray(n)


def convergence():
    """Angle from true north to UTM grid north, in radians, positive towards east."""
    lon, lat = _to_utm.transform(*ORIGIN, direction="INVERSE")
    x, z = to_scene(lon, lat + 0.01)
    return -math.atan2(float(x), float(-z))


def points(geometry):
    x, z = to_scene([p["lon"] for p in geometry], [p["lat"] for p in geometry])
    return list(zip(x.tolist(), z.tolist()))


def boundary():
    data = json.loads((ROOT / "data" / "area.geojson").read_text("utf8"))
    ring = shape(data["features"][0]["geometry"]).exterior.coords
    x, z = to_scene([p[0] for p in ring], [p[1] for p in ring])
    return Polygon(zip(x, z))


def extent():
    """Terrain rectangle (x0, z0, x1, z1), a multiple of the step."""
    x0, z0, x1, z1 = boundary().bounds
    down = lambda v: math.floor((v - MARGIN) / STEP) * STEP
    up = lambda v: math.ceil((v + MARGIN) / STEP) * STEP
    return down(x0), down(z0), up(x1), up(z1)


def elements():
    return json.loads((RAW / "osm" / "area.json").read_text("utf8"))["elements"]


def nodes():
    """OSM nodes with their tags, in the scene: (tags, x, z)."""
    for n in json.loads((RAW / "osm" / "nodes.json").read_text("utf8"))["elements"]:
        x, z = to_scene(n["lon"], n["lat"])
        yield n["tags"], float(x), float(z)


def polygon(e):
    """Polygon of a closed way or a multipolygon relation, None if it is not an area."""
    if e["type"] == "way":
        g = e.get("geometry", [])
        if len(g) < 4 or g[0] != g[-1]:
            return None
        p = Polygon(points(g))
    else:
        lines = {"outer": [], "inner": []}
        for m in e.get("members", []):
            if m.get("geometry") and m["role"] in lines:
                lines[m["role"]].append(LineString(points(m["geometry"])))
        outer, inner = (unary_union(list(polygonize(unary_union(lines[r])))) for r in ("outer", "inner"))
        p = outer.difference(inner)
    p = p if p.is_valid else p.buffer(0)
    return None if p.is_empty else p


def land(osm):
    """Dry land inside the extent, cut along the OSM coastline."""
    x0, z0, x1, z1 = extent()
    coast = [LineString(points(e["geometry"])) for e in osm
             if e["type"] == "way" and e.get("tags", {}).get("natural") == "coastline"]
    zone = box(x0, z0, x1, z1)
    parts = list(polygonize(unary_union([*coast, zone.exterior])))
    # In Salerno the sea is south: land is what touches the northern edge
    north = LineString([(x0 + 1, z0 + 1), (x1 - 1, z0 + 1)])
    result = unary_union([p for p in parts if p.intersects(north)])
    if not 0 < result.area < zone.area:
        raise ValueError("Incomplete coastline")
    return result


def write_json(name, data):
    f = OUT / name
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf8")
    return f.stat().st_size
