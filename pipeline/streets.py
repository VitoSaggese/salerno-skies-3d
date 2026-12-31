"""Streets from OSM -> two soft masks that the browser turns into asphalt and pavements.

Real: routes, lanes and widths where OSM has them. Rebuilt with rules: other widths, pavements.
"""
from PIL import Image, ImageDraw, ImageFilter

import common as c
from heights import number

# Usual widths in metres, when OSM does not say
WIDTHS = dict(motorway=11, motorway_link=6, primary=11, primary_link=6, secondary=9, secondary_link=6, tertiary=8,
              residential=6, unclassified=6, living_street=5, service=4, pedestrian=5, footway=2, path=1.5,
              steps=2.5, track=3, cycleway=2)
PAVEMENTS = dict(primary=2.2, primary_link=1.5, secondary=2, secondary_link=1.5, tertiary=1.8, residential=1.4,
                 unclassified=1.2)
ON_FOOT = {"pedestrian", "footway", "path", "steps", "cycleway"}
COVERED = {"yes", "covered", "building_passage"}
PIXEL = 0.75  # metres
BLUR = 0.9  # soft edges let the browser draw them sharp at any distance


def width(tags):
    kind = tags["highway"]
    if w := number(tags.get("width")):
        return min(w, 16)
    lanes = number(tags.get("lanes"))
    return max(lanes * 3, 3.5) if lanes and kind not in ON_FOOT else WIDTHS[kind]


def streets(osm):
    """Streets on the ground, with their tags: no tunnels, bridges or squares."""
    for e in osm:
        t = e.get("tags", {})
        if (e["type"] == "way" and t.get("highway") in WIDTHS and t.get("tunnel", "no") not in COVERED
                and t.get("bridge", "no") == "no" and t.get("area") != "yes"):
            yield e, t


def masks(osm, grid):
    """Roads, and everything paved. The real edge is where the mask is at half strength."""
    x0, z0 = grid["x0"], grid["z0"]
    lx, lz = ((grid[n] - 1) * c.STEP for n in ("nx", "nz"))
    k = 2 / PIXEL
    roads, paved = (Image.new("L", (round(lx * k), round(lz * k))) for _ in range(2))
    draw_roads, draw_paved = ImageDraw.Draw(roads), ImageDraw.Draw(paved)

    def strip(draw, line, w):
        points = [((x - x0) * k, (z - z0) * k) for x, z in line]
        draw.line(points, fill=255, width=max(round(w * k), 1))
        r = w * k / 2
        for x, z in points:
            draw.ellipse((x - r, z - r, x + r, z + r), fill=255)

    for e, t in streets(osm):
        line, w, kind = c.points(e["geometry"]), width(t), t["highway"]
        if kind in ON_FOOT:
            strip(draw_paved, line, w)
        else:
            strip(draw_roads, line, w)
            side = 0 if t.get("sidewalk") == "no" else PAVEMENTS.get(kind, 0)
            strip(draw_paved, line, w + 2 * side)
    for name, im in (("roads.webp", roads), ("pavements.webp", paved)):
        im = im.filter(ImageFilter.GaussianBlur(BLUR * k)).resize((round(lx / PIXEL), round(lz / PIXEL)), Image.BOX)
        im.convert("RGB").save(c.OUT / name, quality=95, method=6)
