"""LiDAR (near) and Copernicus DEM (background) -> height grids for the browser."""
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.fill import fillnodata
from rasterio.merge import merge
from rasterio.transform import from_origin
from rasterio.warp import reproject
from shapely.affinity import scale

import common as c

BACKGROUND_STEP = 90
BACKGROUND_RADIUS = 14040  # Copernicus tile N40 E014 ends just beyond
SEABED = -2.0  # conventional: there is no depth data
BLEND = 200  # metres where LiDAR fades into Copernicus


def grid(x0, z0, step):
    """Transform with cell centres on the grid points."""
    return from_origin(c.ORIGIN[0] + x0 - step / 2, c.ORIGIN[1] - z0 + step / 2, step, step)


def resample(files, x0, z0, nx, nz, step, method):
    out = np.full((nz, nx), np.nan, "float32")
    sources = [rasterio.open(f) for f in files]
    data, transform = merge(sources, nodata=-9999)
    data = data[0].astype("float32")
    data[(data < -100) | (data > 3000)] = np.nan
    reproject(data, out, src_transform=transform, src_crs=sources[0].crs or 4326, src_nodata=np.nan,
              dst_transform=grid(x0, z0, step), dst_crs=c.EPSG, dst_nodata=np.nan, resampling=method)
    return out


def lidar(kind):
    files = sorted((c.RAW / "lidar" / kind).rglob("*.tiff"))
    if not files:
        raise FileNotFoundError(f"No LiDAR files in {kind}")
    return files


def fill(a, distance):
    known = np.isfinite(a)
    return fillnodata(np.where(known, a, 0), known.astype("uint8"), max_search_distance=distance)


def save(name, a):
    """Decimetres as 16-bit little-endian integers, rows from north to south."""
    q = np.round(a * 10)
    if not np.isfinite(q).all() or np.abs(q).max() > 32767:
        raise ValueError(f"{name}: heights missing or out of range")
    (c.OUT / name).write_bytes(q.astype("<i2").tobytes())


def near(osm):
    x0, z0, x1, z1 = c.extent()
    nx, nz = (x1 - x0) // c.STEP + 1, (z1 - z0) // c.STEP + 1
    where = (x0, z0, nx, nz, c.STEP)
    dtm = resample(lidar("dtm"), *where, Resampling.average)
    copernicus = resample([c.RAW / "copernicus" / "N40_E014.tif"], *where, Resampling.bilinear)
    # Share of land in each cell (0-1), measured at 1 m for a smooth coast
    fine = from_origin(x0 - c.STEP / 2, -(z0 - c.STEP / 2), 1, 1)
    dry = [c.land(osm)] + [p for e in osm if e.get("tags", {}).get("man_made") in ("pier", "breakwater")
                           and (p := c.polygon(e)) is not None]
    mask = rasterize([scale(g, 1, -1, origin=(0, 0)) for g in dry], (nz * c.STEP, nx * c.STEP), transform=fine)
    share = mask.reshape(nz, c.STEP, nx, c.STEP).mean(axis=(1, 3))
    land = share > 0
    valid = np.isfinite(dtm) & land
    print(f"LiDAR covers {valid.sum() / land.sum():.1%} of the land")
    # Small gaps are filled from their edges, large ones from Copernicus, which includes trees and buildings
    h = fill(np.where(valid, dtm, np.nan), 25)
    h = np.where((h == 0) & ~valid, copernicus, h)
    h = np.maximum(h, 1)  # quays and beaches stay above the water
    iz, ix = np.mgrid[0:nz, 0:nx]
    edge = np.minimum.reduce([ix, iz, nx - 1 - ix, nz - 1 - iz]) * c.STEP
    t = np.clip(edge / BLEND, 0, 1)
    h = np.where(land, h * t + np.maximum(copernicus, 1) * (1 - t), SEABED)
    # The surface crosses sea level along the OSM coastline
    h = np.where((share > 0) & (share < 1), np.minimum(h, 2) * (2 * share - 1), h)
    save("terrain.bin", h)
    return dict(file="terrain.bin", x0=x0, z0=z0, nx=int(nx), nz=int(nz), step=c.STEP), h


def background():
    n = 2 * BACKGROUND_RADIUS // BACKGROUND_STEP + 1
    x0 = z0 = -BACKGROUND_RADIUS
    h = resample([c.RAW / "copernicus" / "N40_E014.tif"], x0, z0, n, n, BACKGROUND_STEP, Resampling.average)
    h = fill(h, 50)
    h = np.where(h <= 0.3, -40, h)
    save("background.bin", h)
    return dict(file="background.bin", x0=x0, z0=z0, nx=n, nz=n, step=BACKGROUND_STEP)
