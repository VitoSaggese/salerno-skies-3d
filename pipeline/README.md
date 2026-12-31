# City data pipeline

Turns the original data into the small files in `public/data` and `public/models`. It runs only on your computer: the site does not need Python.

The originals are not in the repository. Put them in `data/raw`:

| File | Where to get it |
|---|---|
| `osm/area.json` | [Overpass](https://overpass-turbo.eu/), ways and relations with their geometry, box 40.668,14.742,40.691,14.776 |
| `osm/nodes.json` | Overpass, same box, nodes with `natural`, `highway`, `amenity`, `shop`, `barrier` or `tourism` |
| `lidar/dtm/`, `lidar/dsm/` | [MASE](https://sim.mase.gov.it/pst/), 2 m tiles C40661474, C40661476, C40681474, C40681476, DTM and DSM Last |
| `copernicus/N40_E014.tif` | Copernicus DEM GLO-30, tile N40 E014 |

```
python -m venv .venv
.venv/Scripts/python -m pip install -r pipeline/requirements.txt
.venv/Scripts/python pipeline/city.py
.venv/Scripts/python pipeline/landmarks.py
```

`landmarks.py` writes the models in `public/models` and needs the buildings made by `city.py`.

On Mac and Linux use `.venv/bin/python`. Licences are in [CREDITS.md](../CREDITS.md).
