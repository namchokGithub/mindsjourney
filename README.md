# MindsJourney

MindsJourney is a local-first web app that replays your Google Maps Timeline on an interactive 3D globe. Your file stays in your browser. The app has no server, no account, and no analytics.

> ทุกการเดินทางล้วนทิ้งร่องรอยไว้บนโลก แม้กาลเวลาจะพรากความทรงจำเหล่านั้นไป
>
> บัดนี้ ถึงเวลาเปิดเผยเส้นทางที่ถูกหลงลืม และจารึกเรื่องราวของเจ้าลงบนผืนพิภพอีกครั้ง
>
> ในนามของผู้สร้างระบบ ข้าขอเชื้อเชิญเจ้าเข้าสู่โลกใบนี้ ในฐานะ **Beta Tester Player** แห่งยุคแรกเริ่ม

![The globe with the routes of a month, the journey summary, and the player](docs/images/feature-guide/overview.webp)

| Replay a trip                                                                                                | Share a Journey Recap                                                                                      |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| ![A runner follows a recorded route through the streets of Bangkok](docs/images/feature-guide/playback.webp) | ![The Journey Recap editor with a neon picture of the routes](docs/images/feature-guide/journey-recap.webp) |

The pictures show the synthetic sample data. The [feature guide](FEATURE_GUIDE.md), in Thai, has more of them.

## Run the app

You need Node 22.12 or later and pnpm.

```bash
pnpm install
pnpm dev
```

To check the offline version, run `pnpm build` and then `pnpm preview`. Serve the app over HTTPS or from `localhost`. Browsers block the storage and offline features that it needs on other addresses.

## Deploy to GitHub Pages

Every push to the `release` branch runs `.github/workflows/deploy.yml`, which checks, builds, and publishes the app. Pushes to `main` do not deploy.

Set up the repository once, before the first deployment:

1. Open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
2. Open **Settings**, then **Environments**, then **github-pages**. Under **Deployment branches and tags**, add a branch rule for `release`. Without it, GitHub rejects the deployment.

To deploy what is on `main`, run `git push origin main:release`.

The workflow sets `SITE_URL` to the address of the site. Chat apps need it to show the preview picture of a link. If you serve the app from another address, change it there.

## Import your Timeline

1. Export Timeline from your phone.
   - On Android, open **Settings**, then **Location**, **Location services**, **Timeline**, and **Export Timeline data**.
   - On iPhone, open Google Maps, tap your picture, then **Your Timeline**, **Settings**, **Location & Privacy**, and **Export Timeline data**.
2. Drop the JSON file on the page.

Old Google Takeout files are not supported. To look around first, choose **Try sample data**. It offers half a year or five years, both synthetic.

## Know the limits

- The map comes from Natural Earth. It has coarse main roads. Detailed roads and streets, from OpenStreetMap, cover Thailand only.
- Solid lines join points from your file with straight lines. Dashed lines are estimates for trips without points, such as flights.
- City names are the nearest city within 50 km. You can rename any place.

## Learn more

- `CONTEXT.md` specifies the product and the design.
- `AGENTS.md` lists the commands and the working rules.

## Map data and licenses

The MIT License covers the code. The map data has its own terms:

| Map                                                         | Source                                                                                                                                               | Terms                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Borders, provinces, cities, roads, rivers, and world relief | [Natural Earth](https://www.naturalearthdata.com/)                                                                                                    | Public domain                                             |
| Geo style in Thailand                                       | [Copernicus DEM GLO-90](https://registry.opendata.aws/copernicus-dem/)                                                                                | Free with notice                                          |
| Satellite style, world and Thailand                         | [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) by Reto Stöckli, NASA Earth Observatory | Free with credit                                          |
| Roads, streets, and places of interest in Thailand          | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, extract by [Geofabrik](https://download.geofabrik.de/)                          | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Satellite style, four city areas and eastern Thailand       | [Copernicus Sentinel-2](https://registry.opendata.aws/sentinel-2-l2a-cogs/)                                                                           | Free with notice                                          |

- Contains modified Copernicus Sentinel data 2025–2026.
- Produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-90.

[LICENSES](public/map/LICENSES.md) lists the source and the terms of every file.

---

© *2026 Namchok Singhachai.* The code of MindsJourney is released under the [MIT License](LICENSE).
