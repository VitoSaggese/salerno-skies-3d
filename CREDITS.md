# Data sources and licences

The code is under the [MIT licence](LICENSE). The data in `public/data` keeps the licences of its sources. None of these sources endorses this project.

| Data | Source | Licence |
|---|---|---|
| Buildings, streets, coastline, green areas, mapped trees, street furniture, shop names | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), 29-30 December 2026 | ODbL |
| Terrain, building heights and roofs, treetops | LiDAR PST-A, 2 m, survey of 15 February 2008, [MASE](https://sim.mase.gov.it/pst/) | CC BY 4.0 |
| Background terrain, and gaps in the LiDAR | Copernicus DEM GLO-30 | [Copernicus WorldDEM-30 licence](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf) |

The files in `public/data/buildings`, `trees.json`, `signs.json`, `furniture.json`, and the ground and street maps are derived from OpenStreetMap, under the ODbL. All data was modified: cropped, resampled and combined.

## Limits

- Heights are from 2008: what was built later is missing from the LiDAR.
- Of 1,188 buildings, 1,161 heights come from the LiDAR, 2 from OpenStreetMap and 25 are default values. Each building says which one in `method`.
- Roof shapes come from the LiDAR, with one point every 2 m: small houses get a typical roof. Wall and roof colours are invented.
- Street widths come from OpenStreetMap only where it has them (`width`, `lanes`). The others, and all the pavements, are typical values.
- Crossings, stops, one-way streets, speed limits, street names and shop names come from OpenStreetMap. The exact place of each pole and wall sign follows a rule. Most give-way signs are guesses.
- Shops may have closed or changed since they were mapped. Their signs do not copy the real ones.
- 136 trees come from OpenStreetMap. The others are treetops seen by the LiDAR in 2008: some may be gone, some may be something else. Crown shape is a guess.
- Bridges are straight from one end to the other: their real height is not known.
- Copernicus includes trees and buildings, so the terrain it fills in can be too high.
- There is no depth data: the seabed is conventional.

## Landmarks

The models in `public/models` are original, made by `pipeline/landmarks.py`, with outlines from OpenStreetMap.

| Landmark | Measured | Guessed |
|---|---|---|
| Cathedral | heights of nave, transept, courtyard and bell tower (LiDAR) | arches, windows, columns, colours |
| Arechi Castle | heights of tower, high part, courtyard and wings (LiDAR) | battlements, openings, colours |
| Town hall | heights and courtyard (LiDAR) | porticoes, windows, colours |
| Crescent | radii and arc (outline) | columns, colours; "about 30 m" high according to the sources |
| Cruise terminal | outline only | everything else: 11 m is an estimate |

Shapes and dates were checked on Italian Wikipedia and [cattedraledisalerno.it](https://www.cattedraledisalerno.it/).

## Copernicus notice

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

The organisations in charge of the Copernicus programme, by law or by delegation, are not liable for any use of the Copernicus WorldDEM-30.
