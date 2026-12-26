# MindsJourney

MindsJourney is a local-first web app that replays your Google Maps Timeline on an interactive 3D globe. Your file stays in your browser. The app has no server, no account, and no analytics.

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

## Import your Timeline

1. Export Timeline from your phone.
   - On Android, open **Settings**, then **Location**, **Location services**, **Timeline**, and **Export Timeline data**.
   - On iPhone, open Google Maps, tap your picture, then **Settings**, **Location & Privacy**, and **Export Timeline data**.
2. Drop the JSON file on the page.

Old Google Takeout files are not supported. To look around first, choose **Try sample data**. The sample is synthetic.

## Know the limits

- The map comes from Natural Earth. It has main roads and no streets.
- Solid lines join points from your file with straight lines. Dashed lines are estimates for trips without points, such as flights.
- City names are the nearest city within 50 km. You can rename any place.

## Learn more

- `CONTEXT.md` specifies the product and the design.
- `AGENTS.md` lists the commands and the working rules.

Map data is from [Natural Earth](https://www.naturalearthdata.com/), which is in the public domain. The Satellite style uses [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) by Reto Stöckli, NASA Earth Observatory. Its pictures of cities and of eastern Thailand contain modified Copernicus Sentinel data 2025–2026.

The Geo style in Thailand is produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-90.

---

© *2026 Namchok Singhachai.* MindsJourney is released under the [MIT License](LICENSE).
