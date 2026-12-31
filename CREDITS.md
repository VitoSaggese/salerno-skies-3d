# Data sources and licences

The code is under the [MIT licence](LICENSE). The data in `public/data` keeps the licences of its sources. None of these sources endorses this project.

| Data | Source | Licence |
|---|---|---|
| Buildings, streets, coastline, green areas, mapped trees | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), 29-30 December 2026 | ODbL |
| Terrain, building heights, treetops | LiDAR PST-A, 2 m, survey of 15 February 2008, [MASE](https://sim.mase.gov.it/pst/) | CC BY 4.0 |
| Background terrain, and gaps in the LiDAR | Copernicus DEM GLO-30 | [Copernicus WorldDEM-30 licence](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf) |

The files in `public/data/buildings`, `trees.json`, and the ground and street maps are derived from OpenStreetMap, under the ODbL. All data was modified: cropped, resampled and combined.

## Limits

- Heights are from 2008: what was built later is missing from the LiDAR.
- Of 1,188 buildings, 1,161 heights come from the LiDAR, 2 from OpenStreetMap and 25 are default values. Each building says which one in `method`.
- Street widths come from OpenStreetMap only where it has them (`width`, `lanes`). The others, and all the pavements, are typical values.
- 136 trees come from OpenStreetMap. The others are treetops seen by the LiDAR in 2008: some may be gone, some may be something else. Crown shape is a guess.
- Bridges are straight from one end to the other: their real height is not known.
- Copernicus includes trees and buildings, so the terrain it fills in can be too high.
- There is no depth data: the seabed is conventional.

## Copernicus notice

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

The organisations in charge of the Copernicus programme, by law or by delegation, are not liable for any use of the Copernicus WorldDEM-30.
