# Sources and licenses of the map data

The MIT License of MindsJourney covers the code. The files in this folder come from the sources below and keep their own terms. All of them were changed: scaled, cut, recolored, or converted to a smaller format.

| Files | Source | Terms |
| --- | --- | --- |
| `boundaries.bin`, `cities.json`, `coastline.bin`, `countries.bin`, `countries.json`, `provinces.bin`, `regions-world-2.pack`, `rivers.bin`, `roads.bin`, `urban.bin` | [Natural Earth](https://www.naturalearthdata.com/) 5.1.2, 1:10m and 1:50m | [Public domain](https://www.naturalearthdata.com/about/terms-of-use/) |
| `relief.webp` | Natural Earth II with shaded relief, 1:50m | [Public domain](https://www.naturalearthdata.com/about/terms-of-use/) |
| `relief-thailand-1.pack` | [Copernicus DEM GLO-90](https://registry.opendata.aws/copernicus-dem/), with colors and the outline of Thailand from Natural Earth | Copernicus DEM license, see below |
| `satellite.webp` | [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), July 2004 | [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/), see below |
| `satellite-thailand-1.pack` | Blue Marble Next Generation, July 2004, and [Copernicus Sentinel-2 L2A](https://registry.opendata.aws/sentinel-2-l2a-cogs/), November and December 2025 | NASA media guidelines and Sentinel data terms, see below |
| `satellite-east-1.pack` | Copernicus Sentinel-2 L2A, November 2025 to February 2026, with the outline of Thailand from Natural Earth | Sentinel data terms, see below |
| `streets-thailand-main-1.pack`, `streets-thailand-local-1.pack`, `places-thailand-1.pack` | [OpenStreetMap](https://www.openstreetmap.org/), from the [Thailand extract by Geofabrik](https://download.geofabrik.de/asia/thailand.html) of 26 December 2026 | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), see below |

## OpenStreetMap

© OpenStreetMap contributors.

The data is available under the Open Database License. The two `streets-` packs and `places-thailand-1.pack` are databases derived from it. The first two have roads only, with simplified lines. The third has names, kinds, and positions of places. All are cut into squares. The files are available under the same license. `scripts/build-streets.mjs` and `scripts/build-places.mjs` make them from the public extract. Whoever passes them on must keep this notice and the license. The app shows the credit on the map while the roads or the places of interest are on.

The routes of the synthetic sample, `public/sample/Timeline.json` and `scripts/sample-routes.json`, also come from OpenStreetMap and have the same license. `scripts/build-sample-routes.mjs` finds them with the public servers of [OSRM](https://project-osrm.org/), [FOSSGIS](https://routing.openstreetmap.de/), and [Overpass](https://overpass-api.de/), and with the extract of Thailand. The person, the places they call home and work, and the dates are made up.

## Copernicus DEM

Produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-90.

The license allows copying, distribution, and changes free of charge. Whoever passes on `relief-thailand-1.pack` must keep both sentences above and pass on the same duties. ESA publishes the [license text of the 30 m version](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).

## Copernicus Sentinel-2

Contains modified Copernicus Sentinel data 2025–2026.

The [legal notice on Sentinel data](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice) allows copying, distribution, and changes free of charge. Whoever passes on these pictures must keep the sentence above.

## NASA Blue Marble

Blue Marble Next Generation by Reto Stöckli, NASA Earth Observatory.

NASA content is generally not subject to copyright in the United States. NASA asks to be named as the source. Its use here does not mean that NASA endorses MindsJourney.
