"""Building heights: OSM tag, then DSM - DTM, then number of levels, then a default."""
import re

import numpy as np
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from shapely import contains_xy
from shapely.affinity import scale

import common as c
from terrain import lidar, resample

LIDAR_YEAR = 2008
LEVEL = 3.2
MINIMUM = 2.5  # lower than this, the building was not there in 2008 or the data is unreliable
DEFAULTS = {"garage": 3, "garages": 3, "kiosk": 3, "roof": 4, "shed": 3, "church": 14, "industrial": 8,
            "commercial": 9, "school": 11, "hospital": 16, "apartments": 19, "house": 7}
DEFAULT = 10


def number(text):
    m = re.match(r"\s*(\d+(?:[.,]\d+)?)", text or "")
    return float(m[1].replace(",", ".")) if m else None


class Survey:
    def __init__(self):
        x0, z0, x1, z1 = c.extent()
        self.x0, self.z0 = x0, z0
        nx, nz = (x1 - x0) // 2 + 1, (z1 - z0) // 2 + 1
        where = (x0, z0, nx, nz, 2)
        self.dsm = resample(lidar("dsm"), *where, Resampling.nearest)
        self.ndsm = self.dsm - resample(lidar("dtm"), *where, Resampling.nearest)

    def samples(self, p):
        """Measured points inside the footprint, away from the edges: x, z, elevation, height above ground."""
        inner = p.buffer(-1)
        empty = (np.zeros(0),) * 4
        if inner.is_empty:
            return empty
        x0, z0, x1, z1 = inner.bounds
        i0, j0 = max(int((z0 - self.z0) // 2), 0), max(int((x0 - self.x0) // 2), 0)
        piece = self.dsm[i0:int((z1 - self.z0) // 2) + 2, j0:int((x1 - self.x0) // 2) + 2]
        if not piece.size:
            return empty
        i, j = np.nonzero(np.isfinite(piece))
        x, z = self.x0 + (j + j0) * 2.0, self.z0 + (i + i0) * 2.0
        inside = contains_xy(inner, x, z)
        i, j = i[inside] + i0, j[inside] + j0
        return x[inside], z[inside], self.dsm[i, j], self.ndsm[i, j]

    def median(self, p):
        """Median of DSM - DTM inside the footprint, without the edges when there is room."""
        for inner in (p.buffer(-2), p):
            if inner.is_empty:
                continue
            x0, z0, x1, z1 = inner.bounds
            i0, j0 = max(int((z0 - self.z0) // 2), 0), max(int((x0 - self.x0) // 2), 0)
            piece = self.ndsm[i0:int((z1 - self.z0) // 2) + 2, j0:int((x1 - self.x0) // 2) + 2]
            if not piece.size:
                return None
            transform = from_origin(self.x0 + j0 * 2 - 1, -(self.z0 + i0 * 2 - 1), 2, 2)
            inside = geometry_mask([scale(inner, 1, -1, origin=(0, 0))], piece.shape, transform, invert=True)
            v = piece[inside & np.isfinite(piece)]
            if v.size >= 3:
                return float(np.median(v))
        return None


def height(tags, p, survey):
    """Returns (height in metres, method used)."""
    if h := number(tags.get("height")):
        return h, "osm"
    if (number(tags.get("start_date")) or 0) <= LIDAR_YEAR:
        h = survey.median(p)
        if h is not None and MINIMUM <= h <= 120:
            return h, "lidar"
    if n := number(tags.get("building:levels")):
        return n * LEVEL, "levels"
    return DEFAULTS.get(tags["building"], 4 if p.area < 40 else DEFAULT), "default"
