"""Models of the landmarks: public/models/*.glb and landmarks.json. Usage: .venv/Scripts/python pipeline/landmarks.py

Outlines from OpenStreetMap. Heights of cathedral, castle and town hall from the 2008 LiDAR.
Arches, windows, columns and battlements are simplified guesses: see CREDITS.md.
"""
import json
import math
import struct

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

import common as c

MODELS = c.ROOT / "public" / "models"
LEVEL, COLUMN = 3.2, 3.1  # metres per floor and per column of windows
FLOODLIT, BLIND, WINDOWS = 2.0, 1.0, 0.998  # kind of wall: lit at night, without windows, with modern windows
ROOF = (0, 0, 0, -1)


def linear(hex_color):
    """From sRGB to linear, as glTF wants."""
    v = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]


STONE, TUFF, BRICK, PLASTER = "#d9c8a4", "#b9a684", "#b8795a", "#e6d6b4"
TILES, LEAD, DARK, TRIM, GLASS = "#a9654a", "#9d9a90", "#4a4138", "#efe4cb", "#5f7680"


class Model:
    def __init__(self, name, replaces, base, volumes=(), lookout=None):
        self.name, self.replaces, self.base = name, replaces, base
        self.volumes, self.lookout = list(volumes), lookout
        self.pos, self.nor, self.col, self.walls = [], [], [], []

    def triangle(self, a, b, d, facing, color, walls):
        a, b, d = (np.asarray(p, float) for p in (a, b, d))
        n = np.cross(b - a, d - a)
        l = np.linalg.norm(n)
        if l < 1e-6:
            return
        n /= l
        if n @ np.asarray(facing, float) < 0:
            n, b, d, walls = -n, d, b, [walls[0], walls[2], walls[1]]
        self.pos += [a, b, d]
        self.nor += [n] * 3
        self.col += [linear(color)] * 3
        self.walls += walls

    def face(self, points, facing, color, w=FLOODLIT):
        """Flat convex polygon."""
        m = [(0, 0, p[1] - self.base, w) if w >= 0 else ROOF for p in points]
        for i in range(1, len(points) - 1):
            self.triangle(points[0], points[i], points[i + 1], facing, color, [m[0], m[i], m[i + 1]])

    def wall(self, p, q, y0, y1, facing, color, w=FLOODLIT, y2=None):
        """Wall between two points (x, z). With w < 1 it has windows; y2 is the top at q, if different."""
        y2 = y1 if y2 is None else y2
        n = math.floor(math.dist(p, q) / COLUMN) if w < 1 else 0
        point = lambda s, y: (s[0], y, s[1])
        m = lambda k, y, top: (k, (top - y) / LEVEL if w < 1 else 0, y - self.base, w)
        a, b, d, e = point(p, y0), point(q, y0), point(p, y1), point(q, y2)
        ma, mb, md, me = m(0, y0, y1), m(n, y0, y2), m(0, y1, y1), m(n, y2, y2)
        self.triangle(a, b, d, facing, color, [ma, mb, md])
        self.triangle(b, e, d, facing, color, [mb, me, md])

    def flat(self, shape, y, color, up=1):
        for t in shapely.constrained_delaunay_triangles(shape).geoms:
            self.face([(x, y, z) for x, z in t.exterior.coords[:3]], (0, up, 0), color, -1)

    def prism(self, shape, y0, y1, color, roof=None, w=FLOODLIT, below=False):
        for f in getattr(shape, "geoms", [shape]):
            for ring in (f.exterior, *f.interiors):
                pp = list(ring.coords)
                for p, q in zip(pp, pp[1:]):
                    if math.dist(p, q) > 0.01:
                        self.wall(p, q, y0, y1, outward(f, p, q), color, w)
            self.flat(f, y1, roof or color)
            if below:
                self.flat(f, y0, color, -1)

    def opening(self, p, t, n, width, y0, height, arch=True, color=DARK, out=0.15):
        """Arch or window: a dark shape just in front of the wall. p is the centre, t goes along the wall, n points out."""
        r = width / 2
        straight = height - r if arch else height
        edge = [(-r, 0), (r, 0), (r, straight)]
        edge += [(r * math.cos(a), straight + r * math.sin(a)) for a in np.linspace(0, math.pi, 9)[1:-1]] if arch else []
        edge.append((-r, straight))
        self.face([(p[0] + t[0] * s + n[0] * out, y0 + h, p[1] + t[1] * s + n[1] * out) for s, h in edge],
                    (n[0], 0, n[1]), color, BLIND)

    def row(self, p, q, shape, count, width, y0, height, arch=True, color=DARK, margin=0.0):
        """Evenly spaced openings along the wall from p to q."""
        l = math.dist(p, q)
        t = ((q[0] - p[0]) / l, (q[1] - p[1]) / l)
        n = outward(shape, p, q)
        for i in range(count):
            s = margin + (l - 2 * margin) * (i + 0.5) / count
            self.opening((p[0] + t[0] * s, p[1] + t[1] * s), t, (n[0], n[2]), width, y0, height, arch, color)

    def battlements(self, shape, y, color, step=2.6, height=1.3):
        for f in getattr(shape, "geoms", [shape]):
            line = f.exterior
            for i in range(int(line.length // step)):
                a, b = (line.interpolate(i * step + s) for s in (0.4, 1.8))
                piece = LineString([a, b]).buffer(0.35, cap_style="flat")
                if not piece.is_empty:
                    self.prism(piece, y - 0.1, y + height, color)

    def drum(self, x, z, r, y0, y1, color, sides=16, w=FLOODLIT):
        self.prism(Point(x, z).buffer(r, quad_segs=sides // 4), y0, y1, color, w=w)

    def dome(self, x, z, r, y0, height, color, sides=16, bands=5):
        p = lambda i, k: (x + r * math.cos(k * math.pi / 2 / bands) * math.cos(2 * math.pi * i / sides),
                          y0 + height * math.sin(k * math.pi / 2 / bands),
                          z + r * math.cos(k * math.pi / 2 / bands) * math.sin(2 * math.pi * i / sides))
        for i in range(sides):
            for k in range(bands):
                q = [p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)]
                facing = (q[0][0] + q[1][0] - 2 * x, r, q[0][2] + q[1][2] - 2 * z)
                self.face(q[:3], facing, color)
                self.face([q[0], q[2], q[3]], facing, color)

    def write(self):
        """Small glb: compact attributes (KHR_mesh_quantization) and shared vertices."""
        pos = np.asarray(self.pos, "<f4")
        center = np.round(pos.mean(axis=0))
        nor = np.round(np.asarray(self.nor) * 127).astype("i1")
        col = np.round(np.clip(np.asarray(self.col), 0, 1) * 65535).astype("<u2")
        vertices = np.zeros(len(pos), [("p", "<f4", 3), ("n", "i1", 4), ("c", "<u2", 4), ("m", "<f4", 4)])
        vertices["p"], vertices["n"][:, :3], vertices["m"] = np.round(pos - center, 3), nor, np.asarray(self.walls, "<f4")
        vertices["c"][:, :3], vertices["c"][:, 3] = col, 65535
        unique, indices = np.unique(vertices, return_inverse=True)
        indices = indices.astype("<u4" if len(unique) > 65535 else "<u2").ravel()
        data = unique.tobytes()
        tail = indices.tobytes()
        tail += b"\0" * (-len(tail) % 4)
        step, n = vertices.dtype.itemsize, len(unique)
        attribute = lambda offset, kind, shape, **k: {"bufferView": 0, "byteOffset": offset, "componentType": kind, "count": n,
                                                  "type": shape, **k}
        gltf = {
            "asset": {"version": "2.0", "generator": "pipeline/landmarks.py",
                      "copyright": "Salerno Skies; outlines © OpenStreetMap contributors (ODbL), heights LiDAR MASE (CC BY 4.0)"},
            "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0, "scenes": [{"nodes": [0]}],
            "nodes": [{"name": self.name, "mesh": 0, "translation": center.tolist()}],
            "materials": [{"pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 1}}],
            "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2, "_WALL": 3},
                                        "indices": 4, "material": 0}]}],
            "accessors": [
                attribute(0, 5126, "VEC3", min=unique["p"].min(axis=0).tolist(), max=unique["p"].max(axis=0).tolist()),
                attribute(12, 5120, "VEC3", normalized=True), attribute(16, 5123, "VEC4", normalized=True),
                attribute(24, 5126, "VEC4"),
                {"bufferView": 1, "componentType": 5125 if indices.itemsize == 4 else 5123, "count": len(indices), "type": "SCALAR"}],
            "bufferViews": [{"buffer": 0, "byteLength": len(data), "byteStride": step, "target": 34962},
                            {"buffer": 0, "byteOffset": len(data), "byteLength": len(tail), "target": 34963}],
            "buffers": [{"byteLength": len(data) + len(tail)}],
        }
        text = json.dumps(gltf, ensure_ascii=False, separators=(",", ":")).encode("utf8")
        text += b" " * (-len(text) % 4)
        body = data + tail
        MODELS.mkdir(parents=True, exist_ok=True)
        (MODELS / f"{self.name}.glb").write_bytes(
            struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(body)) + struct.pack("<I4s", len(text), b"JSON") + text
            + struct.pack("<I4s", len(body), b"BIN\0") + body)
        print(self.name, len(indices) // 3, "triangles", 28 + len(text) + len(body), "bytes")
        return {"file": f"{self.name}.glb", "replaces": self.replaces, "lookout": self.lookout,
                "volumes": [{"rings": [[round(v * 10) for p in list(f.exterior.coords)[:-1] for v in p]], "base": self.base, "top": y}
                             for f, y in self.volumes]}


def outward(shape, p, q):
    """Horizontal normal of the side p-q, pointing out of the shape."""
    l = math.dist(p, q)
    n = ((q[1] - p[1]) / l, (p[0] - q[0]) / l)
    m = Point((p[0] + q[0]) / 2 + n[0] * 0.02, (p[1] + q[1]) / 2 + n[1] * 0.02)
    s = -1 if shape.contains(m) else 1
    return n[0] * s, 0, n[1] * s


def axes(origin, facing):
    """Coordinates along an axis: u forward, v to the right."""
    l = math.hypot(*facing)
    a, b = facing[0] / l, facing[1] / l
    return lambda u, v: (origin[0] + a * u - b * v, origin[1] + b * u + a * v)


def cathedral():
    # Axis of the nave from the OSM outline, heights from the LiDAR
    s = axes((-10.5, -16), (72, 20.5))
    rect = lambda u0, u1, v0, v1: Polygon([s(u0, v0), s(u1, v0), s(u1, v1), s(u0, v1)])
    bell_tower = rect(-7.7, 1.7, 16.6, 26)
    m = Model("cathedral", ["w1572255916", "w1572255917"], 15,
                [(rect(0, 76, -23, 17), 48), (bell_tower, 62)], [*s(39, -2), 50.5])

    def pitches(u0, u1, v0, vc, v1, eaves, ridge, color, overhang=0.5):
        for a, b in ((v0 - overhang, vc), (v1 + overhang, vc)):
            pp = [(u0, a), (u1, a), (u1, b), (u0, b)]
            m.face([(s(*p)[0], y, s(*p)[1]) for p, y in zip(pp, (eaves, eaves, ridge, ridge))], (0, 1, 0), color, -1)

    def gable(u, v0, vc, v1, eaves, ridge, facing):
        pp = [(*s(u, v0), eaves), (*s(u, v1), eaves), (*s(u, vc), ridge)]
        n = np.subtract(s(facing, 0), s(0, 0))
        m.face([(x, y, z) for x, z, y in pp], (n[0], 0, n[1]), STONE)

    # Nave and aisles
    nave = rect(0, 59, -10.5, 5.5)
    m.prism(nave, 30, 45, STONE)
    pitches(-0.4, 60, -10.5, -2.5, 5.5, 45, 50, TILES)
    gable(0, -10.5, -2.5, 5.5, 45, 50, -1)
    for v0, v1, y0, y1 in ((-24, -10.5, 33.5, 38.5), (5.5, 16.6, 38.5, 34)):
        aisle = rect(0, 59, v0, v1)
        y = min(y0, y1)
        m.prism(aisle, 14, y, STONE)
        pp = [(0, v0, y0), (59, v0, y0), (59, v1, y1), (0, v1, y1)]
        m.face([(s(u, v)[0], h + 0.05, s(u, v)[1]) for u, v, h in pp], (0, 1, 0), TILES, -1)
        n = np.subtract(s(0, 0), s(1, 0))
        m.face([(s(0, v)[0], h, s(0, v)[1]) for v, h in ((v0, y), (v1, y), (v1, y1), (v0, y0))], (n[0], 0, n[1]), STONE)
        outer = v0 if v0 < -20 else v1
        m.row(s(2, outer), s(57, outer), aisle, 9, 1.4, y - 6.5, 3.4)
    for v in (-10.5, 5.5):
        m.row(s(2, v), s(57, v), nave, 9, 1.3, 40.2, 3)
    # Transept and the three apses
    transept = rect(59, 76, -22, 17)
    m.prism(transept, 14, 46.5, STONE)
    for a, b in ((58.5, 67.5), (76.5, 67.5)):
        m.face([(s(u, v)[0], y, s(u, v)[1]) for u, v, y in
                  ((a, -22.5, 46.5), (a, 17.5, 46.5), (b, 17.5, 50), (b, -22.5, 50))], (0, 1, 0), TILES, -1)
    for v, facing in ((-22, -1), (17, 1)):
        n = np.subtract(s(0, facing), s(0, 0))
        m.face([(s(u, v)[0], y, s(u, v)[1]) for u, y in ((59, 46.5), (76, 46.5), (67.5, 50))],
                 (n[0], 0, n[1]), STONE)
        m.row(s(60, v), s(75, v), transept, 3, 1.5, 38, 4)
    for v, r, y in ((-1.5, 7.2, 42), (-15.5, 3.9, 38), (12, 3.9, 38)):
        apse = Point(s(76, v)).buffer(r, quad_segs=6)
        m.prism(apse, 13, y, STONE)
        m.dome(*s(76, v), r + 0.3, y, r * 0.35, TILES, 24, 3)
        for a in (-0.6, 0, 0.6):
            g = math.atan2(20.5, 72) + a
            n = (math.cos(g), math.sin(g))
            x, z = s(76, v)
            m.opening((x + n[0] * r, z + n[1] * r), (-n[1], n[0]), n, 1.2, y - 7, 3.6)
    # Courtyard with a portico and a loggia above. 28 columns in all, says the cathedral website
    courtyard = rect(-30, 0, -14, 8.5)
    wings = rect(-36, 0, -20, 15).difference(courtyard)
    m.prism(wings, 14, 33, STONE, TILES)
    m.flat(courtyard, 20.35, "#cfc6b2")
    sides = [((-30, -14), (0, -14), 8), ((-30, 8.5), (0, 8.5), 8), ((-30, -14), (-30, 8.5), 6), ((0, -14), (0, 8.5), 6)]
    for p, q, count in sides[:3]:
        m.row(s(*p), s(*q), wings, count, 2.7, 20.4, 5.2)
        m.row(s(*p), s(*q), wings, count * 2, 1.0, 27.6, 2.8)
        for i in range(count + 1):
            u, v = (p[k] + (q[k] - p[k]) * i / count for k in (0, 1))
            m.drum(*s(u, v), 0.35, 20.3, 24, TRIM, 8)
    m.row(s(0, -10), s(0, 5), rect(0, 59, -24, 16.6), 3, 2.6, 20.4, 6)
    m.row(s(-36, -19), s(-36, 14), wings, 7, 1.5, 26, 3.2)
    m.row(s(-36, -6), s(-36, 1), wings, 1, 3.2, 17, 5.5)
    # Bell tower: four cubes (two of travertine, two of brick), a drum and a dome
    for i in range(4):
        r = 0.25 * i
        cube = rect(-7.7 + r, 1.7 - r, 16.6 + r, 26 - r)
        y0, y1 = 14 if i == 0 else 15 + 9.4 * i, 15 + 9.4 * (i + 1)
        m.prism(cube, y0, y1, STONE if i < 2 else BRICK)
        m.prism(cube.buffer(0.3, join_style="mitre"), y1 - 0.5, y1, TRIM, below=True)
        pp = list(cube.exterior.coords)
        for p, q in zip(pp, pp[1:]):
            m.row(p, q, cube, 2, 1.5, y0 + 3.2 if i else 18.5, 4.2, margin=2.6)
    x, z = s(-3, 21.3)
    m.drum(x, z, 3.7, 52.4, 57.6, BRICK, 24)
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        m.drum(x + 3.9 * math.cos(a), z + 3.9 * math.sin(a), 0.22, 52.6, 57, TRIM, 4)
    m.drum(x, z, 4.1, 57.1, 57.7, TRIM, 24)
    m.dome(x, z, 3.8, 57.7, 4.3, LEAD, 24, 6)
    return m


def castle():
    osm = Polygon([(-381.3, -449.3), (-400.3, -466.9), (-421.8, -483.7), (-428.2, -485.1), (-430.4, -478.5), (-462.7, -489),
                   (-476.4, -482.7), (-478, -486.6), (-487.1, -488.2), (-488.4, -498.8), (-487, -502.8), (-465.6, -519.1),
                   (-469.4, -523.4), (-449.7, -534.8), (-404.5, -500.6), (-368.7, -467.3), (-366.8, -462.8)])
    tower = Polygon([(-463, -524), (-452, -533), (-443, -525), (-443.5, -512), (-453, -511), (-456, -517)])
    m = Model("castle", ["w104213919"], 240, [(osm, 262), (tower, 284)], [-451, -521, 284.6])
    # Low terrace to the south, then the high part, the courtyard and the east wing going down
    m.prism(osm, 236, 256.5, TUFF, "#a39a7c")
    high = Polygon([(-486, -502), (-465, -518), (-441, -521), (-437, -508), (-446, -503), (-464, -505), (-476, -499)])
    west = Polygon([(-486, -503), (-478, -509), (-473, -504), (-477, -498), (-484, -498)])
    east = Polygon([(-419, -486), (-409, -497), (-399, -497), (-394, -486), (-402, -475)])
    wing = Polygon([(-394, -486), (-402, -475), (-385, -456), (-378, -462)])
    courtyard = Polygon([(-440, -500), (-433, -508), (-422, -510), (-409, -497), (-419, -486), (-428, -489)])
    m.prism(high, 250, 272, TUFF, "#b0a387")
    m.battlements(high, 272, TUFF)
    m.prism(west, 250, 274, TUFF)
    m.battlements(west, 274, TUFF)
    m.flat(courtyard, 261, "#a89c80")
    for line, y in (([(-441, -517), (-422, -509), (-406, -499)], 270.5), ([(-442, -503), (-430, -491), (-419, -486)], 265)):
        walls = LineString(line).buffer(1.1, cap_style="flat")
        m.prism(walls, 248, y, TUFF)
        m.battlements(walls, y, TUFF)
    m.prism(east, 250, 269.3, PLASTER, "#a9907a")
    m.prism(wing, 245, 260, TUFF, "#b0a387")
    m.battlements(wing, 260, TUFF)
    m.prism(tower, 250, 284, TUFF)
    m.battlements(tower, 284, TUFF, 2.4)
    for shape, y, count in ((tower, 277, 1), (high, 267, 3), (east, 264.5, 3)):
        pp = list(shape.exterior.coords)
        for p, q in zip(pp, pp[1:]):
            if math.dist(p, q) > 7:
                m.row(p, q, shape, count, 1.0, y, 2.4)
    return m


def town_hall():
    osm = Polygon([(-366.4, 193.3), (-357.6, 139.3), (-330, 139.9), (-316.4, 141.3), (-289.2, 149), (-301.3, 187.5),
                   (-320, 188), (-330.5, 186.4)])
    courtyard = Polygon([(-333, 150), (-312, 151), (-313, 163), (-332, 161)])
    m = Model("town-hall", ["w109259979"], 2.5, [(osm, 31)])
    low = Polygon([(-348, 171), (-306, 171), (-304, 184), (-320, 187.4), (-330.5, 185.8), (-346, 188.5)])
    m.prism(osm.difference(courtyard).difference(low), 1.5, 31, PLASTER, "#c4b59b")
    m.prism(low.intersection(osm), 1.5, 27, PLASTER, "#b9ab92")
    m.flat(courtyard, 6, "#b5ab97")
    band = osm.buffer(0.45, join_style="mitre").difference(osm.buffer(-0.6, join_style="mitre"))
    south = Polygon([(-347, 178), (-303, 178), (-303, 200), (-347, 200)])
    m.prism(band.difference(south), 29.6, 31.7, TRIM, below=True)
    m.prism(band, 8.6, 9.3, TRIM, below=True)
    pp = list(osm.exterior.coords)
    edges = [(p, q) for p, q in zip(pp, pp[1:])]
    for i, (p, q) in enumerate(edges):
        n = max(round(math.dist(p, q) / 4.4), 1)
        # Porticoes on the north and west sides, large windows on the first floor
        arcade = i < 4
        m.row(p, q, osm, n, 2.9 if arcade else 1.7, 2, 5.8 if arcade else 4, arcade)
        for y, h, width, arch in ((11, 5.2, 2.0, True), (18.2, 3, 1.6, False), (23.4, 2.6, 1.5, False)):
            m.row(p, q, osm, n, width, y, h, arch, GLASS)
    # The middle part sticks out a little on Via Roma
    p, q = np.array((-333, 139.83)), np.array((-316.4, 141.3))
    l = np.linalg.norm(q - p)
    n = np.array(((q - p)[1], -(q - p)[0])) / l
    center = Polygon([p, q, q + n * 1.2, p + n * 1.2])
    m.prism(center, 1.5, 32.6, TRIM)
    m.row(tuple(p + n * 1.2), tuple(q + n * 1.2), center, 3, 3.4, 2, 6.4)
    m.row(tuple(p + n * 1.2), tuple(q + n * 1.2), center, 3, 3, 11, 9.5, True, GLASS)
    m.row(tuple(p + n * 1.2), tuple(q + n * 1.2), center, 3, 1.8, 23.4, 3, False, GLASS)
    return m


def circle(points):
    a = np.array([[2 * x, 2 * z, 1] for x, z in points])
    x, z, k = np.linalg.lstsq(a, np.array([x * x + z * z for x, z in points]), rcond=None)[0]
    return x, z, math.sqrt(k + x * x + z * z)


def crescent():
    e = next(e for f in (c.OUT / "buildings").glob("*.json") for e in json.loads(f.read_text("utf8")) if e["id"] == "w670934102")
    r = e["rings"][0]
    pp = [(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]
    # Centre and radii come from the OSM outline, so the arc can be smooth
    x, z, inner = circle(pp[16:28])
    outer = float(np.mean([math.dist(p, (x, z)) for p in pp[43:]]))
    angle = lambda p: math.atan2(p[1] - z, p[0] - x) % (2 * math.pi)
    a0, a1 = angle(pp[28]), angle(pp[15])
    p = lambda radius, a: (x + radius * math.cos(a), z + radius * math.sin(a))
    sector = lambda r0, r1, start=a0, a=a1, n=60: Polygon(
        [p(r0, t) for t in np.linspace(start, a, n)] + [p(r1, t) for t in np.linspace(a, start, n)])
    y0, y1 = e["base"], e["base"] + 30
    m = Model("crescent", ["w670934102"], y0, [(Polygon(pp), y1)])
    print("  crescent: radius", round(inner, 1), "-", round(outer, 1), "arc", round(math.degrees(a1 - a0)), "degrees")
    light = "#e3d3b3"

    def curved_wall(radius, ya, yb, facing, w, start=a0, a=a1, color=light):
        """Curved wall: windows follow the length of the arc."""
        pieces = 60
        columns = math.floor(radius * (a - start) / COLUMN) if w < 1 else 0
        for i in range(pieces):
            t0, t1 = start + (a - start) * i / pieces, start + (a - start) * (i + 1) / pieces
            q0, q1 = p(radius, t0), p(radius, t1)
            n = (math.cos((t0 + t1) / 2) * facing, 0, math.sin((t0 + t1) / 2) * facing)
            k = [columns * i / pieces, columns * (i + 1) / pieces]
            mu = lambda j, y: (k[j], (yb - y) / LEVEL if w < 1 else 0, y - y0, w)
            v = [(q0[0], ya, q0[1]), (q1[0], ya, q1[1]), (q0[0], yb, q0[1]), (q1[0], yb, q1[1])]
            m.triangle(v[0], v[1], v[2], n, color, [mu(0, ya), mu(1, ya), mu(0, yb)])
            m.triangle(v[1], v[3], v[2], n, color, [mu(1, ya), mu(1, yb), mu(0, yb)])

    setback = 2.6
    curved_wall(inner + setback, y0 + 6.5, y1 - 3, -1, WINDOWS)
    curved_wall(inner + setback + 1.5, y0 - 1, y0 + 6.5, -1, BLIND, color="#6b5f50")
    curved_wall(outer, y0 - 1, y1, 1, WINDOWS)
    m.flat(sector(inner - 0.3, outer), y1, "#cdbfa3")
    # Cornices and giant columns towards the square
    m.prism(sector(inner - 0.3, inner + setback), y1 - 3.2, y1, TRIM, below=True)
    m.prism(sector(inner - 0.8, inner), y1 - 0.7, y1 + 0.1, TRIM, below=True)
    m.flat(sector(inner + setback, inner + setback + 1.5), y0 + 6.5, light, -1)
    count = round(inner * (a1 - a0) / 6.4)
    for i in range(count + 1):
        q = p(inner + 0.95, a0 + (a1 - a0) * i / count)
        m.drum(*q, 0.95, y0 - 0.5, y1 - 4, TRIM, 12)
        m.prism(Point(q).buffer(1.25, cap_style="square"), y1 - 4, y1 - 3.2, TRIM, below=True)
    # The two ends, as in the OSM outline
    for shape in (Polygon(pp[1:16]), Polygon(pp[27:44])):
        m.prism(shape.buffer(0), y0 - 1, y1, light, "#cdbfa3", w=WINDOWS)
        m.prism(shape.buffer(0.5, join_style="mitre"), y1 - 1.2, y1 + 0.2, TRIM, below=True)
    return m


def cruise_terminal():
    outline = Polygon([(-660.4, 693.6), (-675.1, 682.9), (-685.4, 652.1), (-700.6, 614.6), (-699.1, 607.1), (-699.7, 602),
                        (-706.5, 581.5), (-679.4, 571.6), (-676.1, 581.3), (-672.3, 588.8), (-648.6, 655.7), (-659.1, 692.9)])
    a, b = np.array((-693, 576.5)), np.array((-661, 690))
    axis = (b - a) / np.linalg.norm(b - a)
    across = np.array((-axis[1], axis[0]))
    length = float(np.linalg.norm(b - a))
    m = Model("cruise-terminal", ["w398179921"], 0, [(outline, 9)])
    # A single shell, like an oyster, above glass walls. Its height, 11 m, is an estimate
    def section(t):
        center = a + axis * (t * (length + 5) - 2.5)
        cut = LineString([center - across * 60, center + across * 60]).intersection(outline.buffer(1.6))
        d = [float(np.dot(np.array(p) - center, across)) for g in getattr(cut, "geoms", [cut]) for p in g.coords]
        return center, d

    def elevation(t, s):
        edge = 5.2 + 2.2 * math.sin(math.pi * t) + 1.3 * math.cos(2 * math.pi * t + 0.8) * (2 * s - 1)
        ridge = (11 - edge) * math.sin(math.pi * t) ** 0.6 if 0 < t < 1 else 0
        # The crest slides from one side to the other
        crest = 0.5 + 0.18 * math.sin(2 * math.pi * t)
        f = min(max(s / crest if s < crest else (1 - s) / (1 - crest), 0), 1)
        return edge + max(ridge, 0) * math.sin(math.pi / 2 * f) ** 1.3

    def ceiling(p):
        t = (float(np.dot(np.array(p) - a, axis)) + 2.5) / (length + 5)
        center, d = section(t)
        return elevation(t, (float(np.dot(np.array(p) - center, across)) - min(d)) / (max(d) - min(d))) - 0.7

    glass = outline.buffer(-3.2).segmentize(6)
    pp = list(glass.exterior.coords)
    for p, q in zip(pp, pp[1:]):
        if math.dist(p, q) > 0.01:
            m.wall(p, q, -0.5, ceiling(p), outward(glass, p, q), "#8fa0a6", WINDOWS, ceiling(q))
    m.prism(outline.buffer(-0.8), -0.5, 1.1, "#c9c7c0")
    n, k = 40, 14
    grid = []
    for i in range(n + 1):
        center, d = section(i / n)
        if not d:
            continue
        points = [center + across * (min(d) + (max(d) - min(d)) * j / k) for j in range(k + 1)]
        grid.append([(q[0], elevation(i / n, j / k), q[1]) for j, q in enumerate(points)])
    down = lambda q, s=0.9: (q[0], q[1] - s, q[2])
    for r0, r1 in zip(grid, grid[1:]):
        for j in range(k):
            q = [r0[j], r0[j + 1], r1[j + 1], r1[j]]
            for t in (q[:3], [q[0], q[2], q[3]]):
                m.face(t, (0, 1, 0), "#e4e3dc", BLIND)
                m.face([down(v) for v in t], (0, -1, 0), "#b9b8b1", BLIND)
        for j, s in ((0, -1), (k, 1)):
            m.face([r0[j], r1[j], down(r1[j]), down(r0[j])], (across[0] * s, 0, across[1] * s), "#d6d5cd", BLIND)
    for line, s in ((grid[0], -1), (grid[-1], 1)):
        for j in range(k):
            m.face([line[j], line[j + 1], down(line[j + 1]), down(line[j])], (axis[0] * s, 0, axis[1] * s), "#d6d5cd", BLIND)
    return m


if __name__ == "__main__":
    landmarks = [f().write() for f in (cathedral, castle, town_hall, crescent, cruise_terminal)]
    (MODELS / "landmarks.json").write_text(json.dumps(landmarks, ensure_ascii=False, separators=(",", ":")), "utf8")
