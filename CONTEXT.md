# MindsJourney build context

This file specifies the first version of MindsJourney. It holds the product decisions, data shapes, and checks that an agent needs to build the app from one prompt. `AGENTS.md` holds the working rules. If the two files conflict on process, `AGENTS.md` wins.

## Goal

A person exports their Google Maps Timeline from a phone, drops the file into the app, and watches their travel history play back on a 3D globe. Everything runs in the browser. No location data leaves the device.

The first version is complete when every check in [Acceptance checks](#acceptance-checks) passes.

## Terms

Use these names in code, UI, and tests.

| Term | Meaning |
| --- | --- |
| Dataset | One imported file. |
| Visit | A stay at one place, with a start and an end. |
| Activity | A movement between two coordinates, with a transport mode and a distance from Google. |
| Path block | A `timelinePath` segment: a list of timed points. |
| Leg | One drawable movement, built from an activity and the path points recorded during it. |
| Recorded | Geometry that comes from path points in the file. |
| Estimated | Geometry that the app draws because the file has no points for that stretch. |
| Playhead | The current position in the playback. |

## Input formats

Support the two phone exports. Detect the format from the first character that is not whitespace: `{` means Android and `[` means iOS. Google does not document these formats. The Android fields below were checked against a real export. The iOS fields come from public samples and open-source parsers, so parse iOS leniently.

### Android: `Timeline.json`

```json
{
	"semanticSegments": [
		{
			"startTime": "2024-04-03T08:00:00.000+07:00",
			"endTime": "2024-04-03T10:00:00.000+07:00",
			"timelinePath": [
				{ "point": "13.7563000°, 100.5018000°", "time": "2024-04-03T08:14:00.000+07:00" }
			]
		},
		{
			"startTime": "2024-04-03T08:10:00.000+07:00",
			"endTime": "2024-04-03T08:40:00.000+07:00",
			"startTimeTimezoneUtcOffsetMinutes": 420,
			"endTimeTimezoneUtcOffsetMinutes": 420,
			"activity": {
				"start": { "latLng": "13.7563000°, 100.5018000°" },
				"end": { "latLng": "13.8000000°, 100.5500000°" },
				"distanceMeters": 7800.5,
				"probability": 0.9,
				"topCandidate": { "type": "IN_PASSENGER_VEHICLE", "probability": 0.8 }
			}
		},
		{
			"startTime": "2024-04-03T08:40:00.000+07:00",
			"endTime": "2024-04-03T17:00:00.000+07:00",
			"startTimeTimezoneUtcOffsetMinutes": 420,
			"endTimeTimezoneUtcOffsetMinutes": 420,
			"visit": {
				"hierarchyLevel": 0,
				"probability": 0.85,
				"topCandidate": {
					"placeId": "ChIJsynthetic",
					"semanticType": "UNKNOWN",
					"probability": 0.6,
					"placeLocation": { "latLng": "13.8000000°, 100.5500000°" }
				}
			}
		}
	],
	"rawSignals": [],
	"userLocationProfile": {}
}
```

- `rawSignals` holds Wi-Fi scans with MAC addresses, raw positions, and sensor guesses. It can be larger than `semanticSegments`. Never read it into memory, store it, or log it.
- Ignore `userLocationProfile` and segments that contain only `timelineMemory`.
- Optional fields include `activity.parking` and `visit.isTimelessVisit`. Ignore both.

### iOS: `location-history.json`

The root is an array of the same segment kinds, with these differences.

| Field | Android | iOS |
| --- | --- | --- |
| Coordinate | `"13.7563000°, 100.5018000°"` | `"geo:13.756300,100.501800"` |
| `placeLocation`, `start`, `end` | Object with `latLng` | Coordinate string |
| Place id key | `placeId` | `placeID` |
| Path point time | `time` | `durationMinutesOffsetFromStartTime`, relative to the segment `startTime` |
| Numbers | JSON numbers | Strings, such as `"7800.500000"` |
| Activity type | `IN_PASSENGER_VEHICLE` | `in passenger vehicle` or `in_subway` |
| Semantic type | `INFERRED_HOME` | `Home`, `Work`, `Unknown` |
| Segment order | Chronological | Path blocks may all come last |

Normalize type names with uppercase and underscores. Map `HOME` and `INFERRED_HOME` to home, and `WORK` and `INFERRED_WORK` to work.

### Behavior of the data

- Path blocks cover fixed windows, usually two hours. They run in parallel with visits and activities. A path block does not belong to one activity, so join points to activities by time.
- Most path points fall inside visits. They are GPS drift around one place. Do not draw them and do not count them as distance.
- Path times are rounded to the minute. Two different points can share a timestamp. Keep both, in file order, and guard against division by a zero time difference.
- A visit with `hierarchyLevel` above 0 sits inside a level 0 visit. Store it, but exclude it from statistics and playback.
- The export has no place names. It has only a place id and coordinates.

### Unsupported files

Reject a root object that has `timelineObjects` or `locations` with this message: "This is an older Google Takeout file. Export Timeline from your phone and import that file." Reject anything else as not a Timeline file.

## Data model

Parse input into these types at the worker boundary. Code past that boundary trusts them and does not validate again.

```ts
type EpochMs = number;
type LatLng = { lat: number; lng: number };
type TransportMode =
	| 'walking' | 'running' | 'cycling' | 'motorcycle' | 'car' | 'bus'
	| 'train' | 'subway' | 'tram' | 'ferry' | 'flight' | 'other';

type Dataset = {
	id: string; // hash of the sorted record ids
	fileName: string;
	source: 'android' | 'ios';
	importedAt: EpochMs;
	start: EpochMs;
	end: EpochMs;
	counts: { visits: number; activities: number; points: number; skipped: number };
	priority?: number; // which file counts where files differ, see Duplicates
	days?: DayRange[]; // local days on which this file counts before all others, see Duplicates
	isOnly?: boolean; // the user looks at this file alone, see Duplicates
};

type RecordBase = {
	id: string; // derived from content, see Duplicates
	datasetIds: string[];
	start: EpochMs;
	end: EpochMs;
};

type Visit = RecordBase & {
	at: LatLng;
	placeKey: string; // place id, or coordinates rounded to 4 decimals
	kind: 'home' | 'work' | 'other';
	level: number;
	utcOffsetMinutes: number;
	countryCode: string | null; // computed at import
	nearestCity: string | null; // computed at import
};

type Activity = RecordBase & {
	from: LatLng;
	to: LatLng;
	mode: TransportMode;
	distanceMeters: number;
	utcOffsetMinutes: number;
};

type PathBlock = RecordBase & {
	times: Float64Array;
	lats: Float64Array;
	lngs: Float64Array;
};

type Stretch = { kind: 'recorded' | 'estimated'; times: Float64Array; coords: Float64Array };
type Leg = { activityId: string; mode: TransportMode; start: EpochMs; end: EpochMs; stretches: Stretch[] };
```

- Read the offset from `startTimeTimezoneUtcOffsetMinutes` when it exists. Otherwise read it from the timestamp string. Show dates and times in the offset of the record, never in the time zone of the browser.
- Map unknown activity types to `other`. Do not drop them.

### Dexie tables

| Table | Key | Indexes |
| --- | --- | --- |
| `datasets` | `id` | `importedAt` |
| `visits` | `id` | `start`, `placeKey`, `*datasetIds` |
| `activities` | `id` | `start`, `*datasetIds` |
| `pathBlocks` | `id` | `start`, `*datasetIds` |
| `placeLabels` | `placeKey` | none |

`placeLabels` stores names that the user typed. Deleting a dataset does not delete them.

## Import pipeline

One module worker runs the whole import. The UI thread sends a `File` and receives typed messages.

1. Read the file with `file.stream()` and detect the format.
2. Parse with `JSONParser` from `@streamparser/json`. Use `keepStack: false` and the path `$.semanticSegments.*` for Android or `$.*` for iOS.
3. Validate each segment with Zod and convert it to a domain type. Skip a malformed segment and count it. Never stop the import for one bad segment.
4. When the stream ends, check `parser.isEnded`. A truncated file does not throw, so report "The file is incomplete" when the value is `false`.
5. Compute `countryCode` and `nearestCity` for each visit.
6. Write everything in one Dexie `rw` transaction. A crash or a cancel before the commit leaves the database unchanged.

The import state is a discriminated union: `idle`, `reading` with bytes read and total bytes, `saving`, `choosing` with the conflicts, and `done` with the summaries and the files that failed. Cancel terminates the worker.

Fail the import if it yields no records. Show the skipped count in the summary.

### Duplicates

People export again every few months, so files overlap. Handle duplicates in two steps.

1. **Same content.** Build the record id from the kind, start, end, and coordinates rounded to 5 decimals. For a path block, include a hash of its points. If the id already exists, add the dataset id to `datasetIds` instead of adding a row. A second import of the same content produces the same dataset id, so report "Already imported" and change nothing.
2. **Different content for the same time.** Google can revise a segment between exports, and two files can come from two phones or two people. `resolveTimeline` is a pure function that runs before statistics and playback. Each moment comes from one file, the one that ranks first, and the other files only fill the time that it lacks. A visit or trip at the edge stays when at least half of it is outside. Path points inside the time of a file that ranks higher are left out.
   - **Rank:** the `priority` of the dataset, then the latest `end`, then the latest import. The user's choice at the import sets `priority`. A newer export takes over the priority of the file that it shares records with.
   - **Two exports of the same Timeline** have records in common. There the older one may also fill small holes, and path points and nested visits that the newer one lost. Between files without a common record, a hole of up to 6 hours belongs to the file around it.

**The question at the import.** Before it saves, the import worker compares the file with each stored one (`src/timeline/find-conflicts.ts`). When more than 2 visits and trips differ in the shared time, and more than 20% of them, it waits and a window asks what to do. The user can take the new file for these days, keep the stored files for them, remove the files that overlap, replace all files, or leave the new file out. Files are deleted in the same transaction that saves the new one, so a failed import deletes nothing. A newer export of the same Timeline does not ask.

**The result.** A card stays until the user closes it. On the first journey it comes after the tour. For each file it counts new trips, updated trips, duplicates, new places, and conflicts (`src/timeline/summarize-import.ts`), and shows the date of the import. An updated trip is one that an earlier export of the same Timeline has with other content: both share more than half of the shorter one. Records in conflict count only as conflicts. A file that is already in never asks.

**One file or all.** With two files or more, the dataset menu is a choice between all files together, which is the default, and each file alone (`showDataset`). For one file alone, `resolveTimeline` drops every record that is not in that file, so the globe, the statistics, the calendar, and the records show nothing of the others. The choice stays after a reload of the page. Each change of it, also to all files, selects the last 30 days of data (`reloadFile`), because all days of a large file take long to draw. A file that comes in while the user looks at one file is shown alone next, unless the user kept the stored files at the question. When the shown file is deleted, all files show again. Home and work come from all files even then, because one file can lack the home that another one marks, and a link must never show it.

**Changing the choice.** This is for all files together. With conflicts, the card has a button that opens all files that differ, with their days, to choose one for each pair. The dataset menu opens the same window. The chosen file (`preferDataset`) goes before all others, not only the one of the pair. The dates of the globe stay when they include one of these days. Otherwise the globe goes to the last 30 of them, because the change would not show (`reloadDays`).

**Some days from the other file.** The same window takes days on which the other file of the pair counts. They are in `days` of the dataset, no two files share a day, and they go before the rank (`chooseDays`). `resolveTimeline` cuts visits at the local midnights where such days begin or end, and joins the parts again when both stay. A trip belongs to the day of its middle. Path blocks follow the visits and trips around them. The choice goes with the file when the user deletes it. A newer export takes over the days within its own time from the file that it shares records with. A new file that the user prefers at the import takes back all days in its time. The dataset menu shows the days of each file.

**Several files at once** go in one after another, each with its own question. The view loads once, after the last one. The app keeps up to 5 files (`MAX_DATASETS`), because it loads all of them at once. With 5, the import worker turns a file down before it reads it, and the button in the dataset menu is off until the user deletes one.

To delete a dataset, remove its id from every `datasetIds` array and delete the rows whose array is empty.

## Legs and routes

`buildLegs` is a pure function over the resolved timeline.

- For each activity, take the path points whose time falls inside the activity. Add `from` at the start and `to` at the end.
- If the activity has no path points inside it, the whole leg is one estimated stretch.
- If two consecutive points are more than 30 minutes and more than 1 km apart, the stretch between them is estimated.
- Every other stretch is recorded.
- Draw an estimated flight as a raised great-circle arc. Draw every other estimated stretch on the surface.
- Recorded stretches are solid. Estimated stretches are dashed and dimmer. The legend names both.
- Do not claim that a recorded stretch follows a road. It connects recorded points with straight lines.

## Statistics

Statistics are pure functions over the resolved timeline and the selected date range.

- Distance is the sum of `activity.distanceMeters`, in total and per transport mode. Do not add path length to it.
- Show time per transport mode, unique places by `placeKey`, unique countries, and days with data.
- Count level 0 visits only.
- Include a record when its start is inside the selected range. The range covers whole local days.

## Place names

The app must not call a geocoding service.

1. Use the label from `placeLabels` if the user set one.
2. Otherwise use "Home" or "Work" when `kind` says so.
3. Otherwise show "Near {city}, {country}". Take the nearest Natural Earth populated place within 50 km. Take the country from a point-in-polygon test, because the nearest city can be across a border. When a point is in no polygon, use the country of the nearest city, because the simplified coastline leaves some beaches in the sea.
4. Otherwise show the country, or the coordinates when the point is in no country.

The user can rename a place from its details.

## Map data

`scripts/build-map-data.mjs` downloads Natural Earth GeoJSON from `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/` and writes compact files to `public/map/`. Run it once during the build of the app and keep the output in the repository. The app itself never downloads from that address. Natural Earth is in the public domain.

| Layer | Use |
| --- | --- |
| `ne_50m_admin_0_countries` | Land fill, borders at world zoom, country lookup |
| `ne_10m_populated_places_simple` | City labels, nearest city |
| `ne_10m_coastline`, `ne_10m_admin_0_boundary_lines_land` | Outlines at regional zoom |
| `ne_10m_admin_1_states_provinces_lines` | Province lines at regional zoom |
| `ne_10m_admin_1_states_provinces` | Areas of provinces and states for the Exploration Progress |
| `ne_10m_roads`, `ne_10m_urban_areas`, `ne_10m_rivers_lake_centerlines` | Context at city zoom |
| `NE2_50M_SR_W` (picture, from `naciscdn.org`) | Ground of the Geo map style. `scripts/build-relief.sh` scales it to 4096 by 2048, about 0.7 MB. |
| Copernicus DEM GLO-90, elevation at 90 m (from `copernicus-dem-90m.s3.amazonaws.com`) | Sharper ground of the Geo map style in Thailand. `scripts/build-relief-detail.mjs` shades the mountains, finds seas and lakes, and packs them into `relief-thailand-1.pack`, 6 MB. The license asks for the notice in `public/map/LICENSES.md`. |
| OpenStreetMap, the Thailand extract by Geofabrik (from `download.geofabrik.de`) | Roads of Thailand and their names. `scripts/build-streets.mjs` packs them into `streets-thailand-main-1.pack`, 3.7 MB, and `streets-thailand-local-1.pack`, 34 MB. The license (ODbL) asks for a credit on the map and covers the packed files too. |
| The same OpenStreetMap extract | Places of interest in Thailand. `scripts/build-places.mjs` packs them into `places-thailand-1.pack`, 2.9 MB. The same license and credit. |
| Blue Marble Next Generation, July 2004 (picture, from `assets.science.nasa.gov`) | Ground of the Satellite map style. `scripts/build-satellite.sh` scales it to 4096 by 2048, about 0.6 MB. NASA asks for a credit to NASA Earth Observatory. |
| The same NASA picture at 500 m, and Copernicus Sentinel-2 scenes at 10 m from late 2025 (from `sentinel-cogs.s3.us-west-2.amazonaws.com`) | Sharper ground of the Satellite map style. `scripts/build-satellite-detail.mjs` packs them into `satellite-thailand-1.pack`, 20 MB. `scripts/build-satellite-region.mjs` builds 40 m pictures of whole regions from several clear days between November 2025 and February 2026, so far the east in `satellite-east-1.pack`, 5 MB. It finds the scenes through `earth-search.aws.element84.com`. The license asks for the notice "Contains modified Copernicus Sentinel data 2025–2026". |

- `public/map/LICENSES.md` lists the source and the terms of every map file. Update it and `README.md` when a file is added or its source changes.
- Store line layers as binary files of integer coordinates scaled by 10,000 and delta encoded. The 10m line layers above total about 7.5 MB with gzip.
- Load the 10m layers from the same origin the first time the camera goes below 2,000 km of visible width.
- Read country codes from `ISO_A2_EH`. `ISO_A2` is `-99` for France and Norway.

## Globe

Most people's data is local. A year of commuting is one dot at world zoom. The app must therefore work at two scales: a full globe, and a view 20 km wide.

A prototype on the versions in this file settled these choices. It drew 100,000 route points on an Apple M4.

- Use `three-globe` for the sphere, the atmosphere, and `getCoords`. Add it to React Three Fiber with `<primitive>`.
- Do not use its polygon layer for countries. The 50m countries needed about 6,300 draw calls and froze one frame for 1.3 seconds. Draw land into a 4096 by 2048 canvas texture, and draw borders as one merged `LineSegments`. The same scene then needed 4 draw calls.
- Do not use its path layer for routes, because it creates one object per path. Use one `LineSegments2` for recorded stretches and one for estimated stretches. Color segments by transport mode with vertex colors.
- Sort segments by time. Reveal a route by setting `geometry.instanceCount`, found by binary search on the segment times. Do not rebuild geometry during playback. Draw the partial segment at the playhead as a separate short line.
- Place every line at the true globe radius. A fixed altitude of 0.006 radii is 38 km, which puts routes above the camera at city zoom. Separate layers with `renderOrder`, and use `depthWrite: false` for routes.
- Set `camera.near` and `camera.far` from the camera distance on every zoom change. A fixed near plane clips the ground at city zoom.
- Additive blending turns dense areas solid white. Draw routes with normal blending and use additive blending only for the faint glow.
- Every route layer costs time per segment. Draw the unplayed route as plain one pixel lines, and skip the glow above 40,000 segments. With both layers as wide lines, 180,000 segments ran at 27 frames per second on an Apple M4. With this rule they run at about 60.
- Turn tone mapping off, because it darkens the land and shifts the route colors away from the legend.
- Show labels only for cities in view, ranked by population, and hide labels that collide.
- Show a scale bar. Streets exist only in Thailand. Elsewhere the map has coarse main roads. Do not hide this limit.
- Use `frameloop="demand"` while nothing moves.

### Map styles and layers

A button next to the zoom controls opens the map panel with three sections: the map style, the roads and places in Thailand, and the visualization. The button after it opens the vehicle styles. The style is the ground. The visualization, a layer in the code, is what the app draws from the user's data. Every layer works with every style, and one layer shows at a time. `localStorage` keeps every choice.

- **Panel:** a popover in a wide window, and a bottom sheet that leaves the globe free in a small one. It stays open while the user tries things, and the globe shows each change at once. Sections fold and stay folded after a reload. A folded section still shows its choice and its downloads. **Reset** returns the style, roads, places, and visualization to their defaults, but not the vehicle, the transport modes, or the folded sections.
- **Previews:** `public/images/map-styles/` has one picture for each style. They are screenshots of the app itself near Phuket with the synthetic sample. A new style needs one too. The visualizations are drawings in `src/ui/layer-picture.tsx` with the colors from `src/globe/palette.ts`.
- **Download status:** each choice that needs a pack shows its size, the progress in percent, **Saved**, **Failed**, or, without a network, **Not saved**. Saved means that the Cache API has every pack of the group. The arrow keys only move the focus, because choosing can start a large download.
- **Vehicle:** what moves along the route during playback. Its button opens a small popover in every window, which stays open while the user tries the styles. **Minimal Dot** is a glowing dot. **2D Icon** is the transport icon in a circle of its color, upright, with a tip that shows the direction. **3D Model** (the default, and first in the menu) is a low-poly model for each transport mode that turns with the route. `src/globe/vehicle-models.ts` builds the models from simple shapes, so there is no file to load and no license to keep. All models look toward +z, stand on y = 0, and have their origin on the ground under their middle. `src/globe/vehicle-material.ts` gives them a key, a fill, and a rim light, a finish for each surface (paint, glass, metal, rubber, skin), and a soft shadow on the ground, in one small shader without textures. `src/globe/vehicle-size.ts` sets the size on the screen: larger close up, smaller when the window shows a continent, always between 40 and 84 pixels long, and larger for a train than for a person. Each model is built once and stays in memory. `/vehicle-preview.html` in `pnpm dev` shows all models side by side, and the build leaves it out. A model leans back from the camera, because the camera looks straight down at the whole globe and would show only a roof. The model also stands at the start of the journey before playback, and at its end after it, so that a choice shows at once. The dot and the icon show only during playback. With 3D Model chosen, `src/ui/mode-icon.tsx` shows pictures of the models in place of the transport icons, also in the summary and the legend. `src/globe/draw-models.ts` draws those pictures once with a renderer of its own, only when the user opens the vehicle button or has the style. During a visit the vehicle of the trip before it waits. The Journey Recap has no vehicle.
- **Smooth changes:** `src/globe/crossfade.tsx` copies the last picture of the globe to a canvas above it and fades that out in 0.4 seconds. A new style shows only when its surface is loaded, so that the ground, lines, and names change together. With reduced motion there is no such fade.

`src/globe/map-styles.ts` holds the colors of the ground, so that a new style needs one more entry there. `src/globe/map-layers.ts` lists the layers.

| Style | Ground |
| --- | --- |
| Dark (default) | Muted blue land |
| Geo | Natural Earth relief, darkened so that routes stay visible. It has about 10 km per pixel, so it turns into one flat color at city zoom. Thailand has 93 m, which shows single hills, shores, and lakes. Flat land stays one color there too. |
| Satellite | NASA Blue Marble, slightly darkened, at 10 km per pixel. Thailand has 500 m, and its east has 40 m. Bangkok with its neighbor provinces, Chachoengsao, Rayong, and Chiang Mai have 10 m, which shows blocks and main roads but no houses. |
| Mono | Black and gray, so that only the routes have color |

| Layer | Route color |
| --- | --- |
| Routes (default) | Transport mode |
| Frequency | Number of trips on the same road |
| Heatmap | None. Faint gray routes under the time spent at places |
| Exploration | One color or hidden, only for the played part. The map is dark where the user has not been |
| Flow map | None. Faint gray routes under curves between places |

- The sharp pictures of Geo and Satellite come in packs. All packs of a style load when the user first chooses it. Do not load single tiles or only the pack in view, because the requests would tell the web host which places the user looks at. The Cache API keeps the packs for offline use. They are not in the precache, so other users do not download them.
- **Roads:** a choice in the map panel that works with every map style: **Main roads** (the default), **All streets**, or **Off**. They cover Thailand, with names along the road in English or else in Thai. Main roads are expressways, main roads, and side roads, 3.7 MB. They load by themselves once there is travel on the globe. All streets adds the small streets and sois, another 34 MB, so the user has to choose it. Small roads and their names appear as the camera comes closer. There are no icons for shops or sights. Each choice has its own pack, with squares of 0.16 degrees for main roads and 0.04 degrees for small ones. A worker unzips the squares in view. Up to 40 names show at once, and they are chosen again when the camera rests. Where there are roads, the coarse Natural Earth roads fade out below 90 km of visible width. The app never asks a tile server such as OpenFreeMap, because the requests would tell where the user looks.
- **Places of interest:** a switch in the map panel, off at first, because the icons compete with the routes of the user. It shows small muted icons with names in English or else in Thai, from OpenStreetMap, in Thailand only. Airports, stations, sights, and nature show first. Malls, hospitals, temples, and markets follow, and hotels, food, and shops show only close up. A place with a page in Wikipedia or Wikidata shows from further away. The pack has 134,575 places in squares of 0.08 degrees, 2.9 MB. It leaves out clinics, banks, and kindergartens. At most 30 places show at once, never over a city name, a street name, a panel at the bottom or the right, or a place of the user. They are not a source for the names of visits, because the nearest shop is often not the place that the user visited.
- Pick areas by population, never from a Timeline file, because the repository is public.
- Frequency shows the user's own trips, not live traffic. Live traffic needs an external service, which the privacy rules forbid.
- The view worker counts trips in cells of about 500 m. A trip counts once per cell, in either direction. A segment gets the average of its cells.
- The color scale is logarithmic, from 1 to the highest count in the date range. The summary shows it as a legend.

- The heatmap adds up the hours of all visits at each place in the date range. Hidden places have no heat and do not set the scale. Playback does not change it.
- It blurs each place by a fixed number of screen pixels, so nearby places melt together when the user zooms out. Its color scale is logarithmic, from zero to the longest total time at one place. Merged places above that keep the hottest color.

- Exploration clears the fog within 500 m of recorded ground routes, places, and both ends of every trip. A place reaches further with the hours spent there in the date range: `0.5 * sqrt(1 + hours / 2)` km, up to 2 km. During playback it grows from visit to visit. A road reaches further from the third trip on: `0.5 * sqrt(trips / 2)` km, up to 1.5 km. It has its full width from the first trip on. Flights and estimated routes do not count. During playback the fog clears along the way.
- The fog darkens the map by 82% on Dark and Mono and by 72% on Geo and Satellite, and the names in it too. Explored ground keeps the normal colors of the map. The border has no color and no glow. It is up to 12 pixels wide at every zoom and uneven, because round shapes look like the reach of a radio mast. The uneven border is only a picture and does not change the explored area.
- The routes have one color, because the colors of the transport modes would compete with the map. The map panel can hide them. The moving end of the route still shows during playback.
- The summary shows the explored area. The view worker counts cells of 250 m, so overlapping trips count once. Hiding a transport mode removes its routes from the area. On screen the cleared strip is at least 12 pixels wide, and more for a longer reach, so it looks wider than it is when the user zooms out.
- The summary also shows the new ground: the part of the explored area that the user had not been to before the date range. It does not show when there is no earlier data, because then everything is new. Ground within 250 m of the earlier area is not new, because two recordings of one road differ. Trips in the range widen the earlier roads too, so a road that the user takes more often does not look new at its sides. This reads the whole history, about 1 second for 10 years, so the worker measures it only while the summary shows the exploration layer, after the view.
- Cities visited are the nearest cities of the visits in the date range, within 50 km. Cities that the user only passed do not count. The app has no city borders, so this is an estimate.

- The flow map draws curves between the 30 pairs of places with the most trips in the date range. Width and color show the number of trips in both directions together. Playback does not change it.
- All legs between two visits are one trip. It counts only when the legs start and end at those visits, because after a gap in the data the way is unknown. Hiding a transport mode removes the trips that start or end with it, unless the rest still reaches both places.
- The curves bend to the side on the ground, so that they do not look like recorded routes. The summary lists the 5 most frequent pairs, and a click opens the newest trip of the pair.

## Playback

Playback is a state machine with the states `empty`, `paused`, `playing`, and `ended`.

- Travel time is mostly idle time, so do not map the playhead to the clock linearly. `buildSchedule` is a pure function that gives each leg `clamp(0.6 + 0.5 * ln(1 + km), 0.6, 4)` seconds and each visit 0.3 seconds. It returns arrays that convert between playhead seconds and timeline time by binary search.
- A GSAP tween with `ease: 'none'` moves the playhead across the schedule. Use `timeScale` for speed, `pause` for pause, and `seek` for scrubbing.
- The speeds are 1x, 2x, 4x, 8x, and 16x.
- Scrubbing works while playing and while paused. It moves the camera to that trip or visit and turns the follow back on. Restart returns to 0 and plays.
- Changing the date range rebuilds the schedule, pauses, and returns to 0.
- Keep the playhead outside React state. Components that need it every frame subscribe to the Zustand store and write to refs. The date text updates at most 10 times per second.
- The camera follows the playhead (`src/globe/follow-shot.ts`). Its width is the average of what the trips just before and just after the playhead need, between 20 km and the full globe. A zoom takes about 2 seconds at every speed, and is halfway 0.35 seconds before a long trip starts and 0.35 seconds after it ends. The playhead always stays in view. Exponential damping softens jumps such as a scrub. A drag or a wheel event stops the follow, and a **Follow** button resumes it, also while the playback is paused. When the vehicle then leaves the view, goes behind the globe, or is behind a panel for 0.3 seconds (`src/globe/lost-vehicle.tsx`), the button shows the vehicle, jumps three times, and keeps a soft glow. An arrow at the edge of the free space points to the vehicle, shows its 3D model turned the same way, or its icon with the other vehicle styles, and does the same as the button. With reduced motion the button only glows. The camera never returns by itself, because the user may want to look elsewhere. Manual zoom goes down to 4 km.
- If the user prefers reduced motion, cut the camera to each leg instead of flying.

After an import, select the last 30 days that have data and fit the camera to them. `localStorage` keeps the selected dates, so a reload of the page shows the same ones (`src/view/saved-range.ts`). Offer presets for the last 30 days, the last 12 months, and all time, and the calendar years when the data has more than one. A preset that would cover all the data stays out, and only one choice looks chosen. The calendar of From and To has a button for the month and one for the year. A chosen month or year applies at once, as its first or its last day, and after a year the months open. The date button shows the chosen dates while the globe still updates.

## Interface

- The globe fills the window. Controls float above it.
- **Logo:** the files are in `public/images/`. The top bar shows `mindsjourney-256x256.webp`, the Journey Recap the PNG with 128 pixels. `app-icon-512x512.png` and `apple-touch-icon.png` have the background of the app, because phones cut or fill transparent icons. The welcome screen plays `lottie.json`, the logo with vehicles that pass by, through `src/ui/mascot.tsx`. The tour and the button that repeats it show the same animation. The file and the light SVG player of `lottie-web` load when one of them first appears. The still logo stands in its place until then, without the file, and with reduced motion. The precache holds both, so it also plays offline.
- **Link preview:** chat apps show `link-preview.jpg`, made with the synthetic sample, and the texts from `vite.config.ts`. They never receive the part after the `#`, so the preview is the same for every link. A preview of the card itself needs a server. The picture needs a full address, which the build takes from `SITE_URL`.
- **Top left:** the logo, the app name, and the dataset menu, which lists, adds, and deletes datasets.
- **Top right:** the date range, the button for the journey calendar, and the button for the focus mode.
- **Loading:** `index.html` draws a ring where the globe will be, before any script runs, and the globe fades in over it. The first screen never waits for the globe. A small panel above the map controls shows how much of the sharp map pictures has arrived, and offers to try again when they fail. While the map panel is open, the panel shows this instead. Choosing another map style stops the download. A line at the top edge runs when a new date range takes longer than 0.3 seconds.
- **Dates:** the app draws its own calendar instead of the native date input. The month name opens a list of months to jump to. The arrow keys move by day and week, Page Up and Page Down by month, Home and End to the ends of the week.
- **Journey calendar:** a button next to the date range opens one square for each day of the whole timeline, not only of the date range. On a phone the button is in the menu of the date range. The newest year is at the top, and weeks start on Monday. Weeks go to the right in a wide window, and down in a narrow one and on every touch screen, where 53 columns would be too small for a finger. The color shows the distance, the places, or the places that the user had never been to before, in one hue. Its four levels each hold about a quarter of the days, because with equal steps one flight would make every other day look empty. A day with data but without travel looks different from a day without data. A visit counts for every day that it covers, a trip for the day on which it starts. Pointing at a day shows its date, distance, places, and cities. A click on a day, a month, or a year makes it the date range. A tap only shows the day, and a button opens it. A day inside a longer visit cannot open, because the date range would be empty. The arrow keys move by day and week, Page Up and Page Down by month. Dragging with the mouse or a click with Shift chooses several days, and the bar at the bottom adds them up. Shift with the arrow keys does the same, and Enter opens them. A finger that moves scrolls, so on a touch screen **Add days** makes the next tap the last day. Escape takes back a choice before it closes the calendar. Next to each year stand its distance, its travel days, its most days in a row with a trip, and its farthest day. The last two open on a click. A run stops at the end of the year. The calendar ignores hidden transport modes, as the statistics do. The view worker counts the days when the calendar first opens.
- **Native controls:** hints, folding text, menus, and dialogs come from `radix-ui`, not from the browser. Two inputs stay native: the file chooser, which only the browser can open, and the range input under the playback track, which is styled and keeps keyboard and screen reader support.
- **Tour:** the first journey on a device starts a tour of five steps: the player, the globe, the dates, the map and vehicle buttons, and the journey menu. The window goes dark except for the real controls, and a card with the logo explains them (`src/ui/tour.tsx`). Pressing play ends the first step. The other steps are only to read. Skip and Escape end the tour. `localStorage` keeps that it was shown, so it never starts again on its own, and it does not start for a user who already has data. The logo above the right end of the player (`src/ui/tour-guide.tsx`) asks whether to show it again, and **Show the tour** in the dataset menu opens it directly. In a small window the logo stands next to the transport modes, and it leaves while a sheet is expanded, in the focus mode, and during the tour. A control belongs to a step through `data-tour`.
- **About the app:** the version from `package.json` and links to GitHub and LinkedIn (`src/ui/app-info.tsx`). They stand below the logo on the player in a wide window, and at the end of the welcome screen. In a small window one button at the top left opens them.
- **Focus mode:** hides everything except the globe, the player, and the button that ends it. F toggles it, Escape ends it. The Follow button still appears after the user moves the camera. A click on the globe selects nothing, but what was selected before stays marked.
- **Right side on desktop, bottom sheet on tablet and mobile:** statistics and the legend. The legend toggles transport modes, one by one or all at once. On tablet and mobile a column of icons at the right side, above the summary button, does the same, except while the sheet is expanded. A button folds it, and `localStorage` keeps that. Folded, it shows how many modes are hidden. On a phone on its side the column becomes a row.
- **Place details:** a click on a place replaces the statistics with its visits in the date range: first, last, average stay, and a list with the newest first. A click on a visit moves the playhead there. A ring marks the place on the globe.
- **Journey menu:** Journey Recap, Trips, Compare, Personal Records, and Exploration Progress are a group in the top bar, next to the date range. From 1,280 pixels they have names, from 768 pixels only icons with hints. A smaller window has one button that opens them as a list. The button of the open tool is marked, and a second click closes the tool.
- **Comparison:** a button in the journey menu opens a window over the globe with two periods next to each other (`src/ui/compare-window.tsx`). In a small window it fills the screen. It compares whole years, whole months, or any dates. It opens with the selected date range, as a year or a month if it is one, and the nearest earlier year that has records on these dates. From then on the window has periods of its own, and the globe keeps its date range. **Compare equivalent date ranges** is on at first: when the timeline covers only a part of one year or month, both count only the dates that they share. For custom dates it gives both periods the same number of days. Without it, a warning says that the periods are not equally long. Years and months without records cannot be chosen. Choosing the same one twice makes the two change places (`src/view/compare-ranges.ts`).
  - **Overview:** one sentence with the difference in distance, a card for each total with the change in percent, a small line chart, and the distance of each transport type as bars on one scale. The change has no good or bad color, because more travel is neither.
  - **Chart:** the same chart in the whole window. It shows the distance, the days with a trip, or the new places, as a running total or for each day, week, or month, which depends on the length (`src/view/compare-series.ts`). Both lines start at the first day of their period. A line ends where the timeline ends, so that a year that is not over does not look like a year without travel.
  - **Without records:** when one period has none, the window says so instead of comparing with 0, and offers periods that do have some. A note warns when the periods are not equally long, or when the timeline covers only a part of one.
  - The view worker adds up both ranges from the timeline that it already holds, and the chart uses the days of the calendar.
- **Trips:** a button in the journey menu lists every trip of the date range (`src/view/trip-list.ts`): how many, their distance, and the days they were on. A trip is all legs between two visits, as in the trip details. The newest come first, in groups by day, or the longest. A chip for each transport type shows only the trips that use it, so a trip with two types counts for both. Types that the user hides on the map are left out. A button takes the whole timeline as the date range. A click opens the trip on the globe, and going back shows the list as it was, at that trip. A trip that the user clicks on the globe while the list is open leads back there too.
- **Personal Records:** a button in the journey menu opens three records of the whole timeline: the longest trip, the day with the most trips, and the newest place. A trip is all legs between two visits, as in the trip details. The day counts trips and not distance, because the distance would nearly always give the day of the longest flight. The newest place is the one with the latest first visit. The records count every transport mode. A click makes the days of a record the date range, shows hidden transport modes again, and selects the trip or the place. The view worker finds the records when the user first asks.
- **Exploration Progress:** a button in the journey menu shows how much of the world has a visit in the whole timeline: the visited countries, the count for each continent, and in each country the provinces or states, with the first visit, the number of visits, and the names that are still missing. Only visits count. A trip through a province does not. The borders of all regions come from `ne_10m_admin_1_states_provinces` in one file, `regions-world-2.pack`, 2.4 MB, that loads when the user first opens the progress. It stays one file for the world, because a file for each country would tell the web host where the user was. Lines are up to about 500 m off, so a place next to a border can count for the neighbor. A visit outside all regions of its country counts for the nearest one within 20 km. The regions of countries differ in size, so the app does not compare countries by them.
- **Clusters:** dots closer than about 30 pixels become one with a number, at the position of the most visited place. A click zooms in until they come apart. When even the closest zoom cannot separate them, the click lists the places. The selected place always stands alone, and playback counts only the places it has reached. The heatmap and the flow map show each place, because the curves end there.
- **Map menu:** a right click or a long press on the globe opens a menu that copies the coordinates of that point, latitude first, to paste into a search box. On a dot it takes the coordinates of the place. The app does not open a map site itself, because that would send the location. Next to the globe nothing opens (`src/globe/globe-menu.tsx`).
- **Trip details:** a click on a route opens the trip: all legs between two visits. It shows the start, end, distance, time, and transport of each leg, and lists every trip between the same two places, in both directions, with the newest first. The count follows the rules of the flow map, so a trip with an unknown end and a round trip have none. A white edge marks the trip on the globe. A place wins over a route under the same click. On the flow map, a click on a curve opens the newest trip of that pair.
- **Journey Recap:** the interface calls the share card this. The code and this document keep the word card for the picture itself. A button in the journey menu and in the trip details opens an editor that makes a picture of the routes. The editor fills the window and puts the card first, like a photo app and not like a form: the card stands in the middle, with light behind it in its own colors, and a bar at the bottom opens one tool at a time (style, route, color, numbers, size, journey). The styles are small live cards with the user's own route. A label at the top always says whether home and work are hidden, and opens that switch. One **Share** button holds sending, PNG, SVG, and the link. The styles Minimal route, Neon journey, Journey stats, and Chronological set the background, color, route color, glow, and stops, which the user can then change. The route has one color, a gradient, the colors of the transport modes with their names, or colors by time with a scale. It can be thin, normal, or thick. Sizes are 1:1, 4:5, 9:16, and 16:9, at 1080 or 1920 pixels. The card always shows the logo with the app name, the date, and up to four numbers, but no place names. The dates in the editor are those of the globe. **Area** keeps only visits and trips within 50 km of the place with the most visits around it, and the numbers then count only these. Trips of hidden transport modes are neither drawn nor counted. Estimated routes are dashed. `buildCard` returns shapes in picture pixels, and the preview is the same canvas that becomes the PNG. `toSvg` writes the same shapes as SVG with the Latin part of Geist inside, but programs such as Illustrator may show another font. **Map outline** draws the Natural Earth coasts and borders behind the route, with provinces when the card is narrower than 2,000 km. The files load on first use. The file goes to the device or, after a tap on **Send the picture**, to its share menu.
- **Card link:** the editor also makes a link that holds the card itself after `#card=`, so it needs no server. The link holds the choices, the dates, the numbers, and the routes as compressed binary data, but no free text, so nobody can put their own words under the logo. Times and transport modes go in only when they color the routes, and stops only when the card shows them. Roads that repeat are left out and the grid gets coarser until the link has at most 1,900 characters, because Discord cuts messages at 2,000. The link opens a page with only the card and a button to the app. It never reads or changes the data on that device. A link that is cut off or changed shows a message.
- **Window edges:** the controls keep clear of the notch and the rounded corners through the `--edge-*` variables in `src/index.css`. The credit for OpenStreetMap stays visible in every layout, because its license asks for that.
- **Phone on its side:** below 31 rem of height and between 35 and 64 rem of width, the `sideways` variant and `useIsSideways` put the sheet at the right side with the whole height. It does not collapse there. The scale and the map credit move below the top bar. While the bars of **Distance by date** are open, the transport modes and the logo leave. Where a panel makes the player too narrow, the bars and their button leave.
- **Bottom sheet:** it sits above the player and does not block the globe. In a low window it may take the space of the globe. Collapsed, it shows only its heading. A place or a trip opens collapsed, the summary opens expanded. Buttons do everything that a swipe does. The camera centers the globe in the part of the window that stays free.
- **Bottom:** play or pause, restart, speed, the scrubber, and the current local date and time. The part of the track that is still to come is dimmer. With the 3D Model vehicle style, the thumb is the model that travels now, seen from the side with its front to the right, otherwise it is a dot. During playback a soft light runs along the track to the thumb and the model bobs a little, but not with reduced motion.
- **Distance by date:** a button in the player opens a bar for each year, month, or day of the date range. Up to 62 days start with days, up to 24 months with months, and longer ranges with years. A year or month opens the next level, a day moves the playhead there, and the path above the bars leads back. The date range itself does not change. The height is the cube root of the distance, so that a flight does not flatten the other days.
- **Scrubber preview:** pointing at the scrubber opens a card above that part, and a ring marks it on the globe. The distance is the largest text, then come the transport mode in its color, the time it took, and both ends with a home, work, or place sign. A picture of the 3D model stands beside them with every vehicle style. A visit shows its place and how long it was. A frame marks the part on the track, and an arrow with a line points to its middle. The card stays inside the window while the arrow keeps its place. A mouse has to stay on the track for 150 ms before the card opens, and then the card follows at once. It fades in and rises by 4 pixels in 140 ms, or just appears with reduced motion. The playhead and the camera do not move. A touch drag and the arrow keys show the same preview. A pointer within 4 pixels of a visit picks the visit, because visits are only a few pixels wide. Trip ends take the name of the visit next to them when it is within 2 km, otherwise the nearest city.
- **Empty state:** the globe turns slowly behind a drop zone. Faint stars stand still behind it (`src/globe/stars.tsx`) and fade out when a journey opens. The text says that the file stays on the device. **How to export your Timeline** opens a window with the steps for Android and for iPhone (`src/ui/export-guide.tsx`). The steps follow Google's help page, https://support.google.com/maps/answer/6258979, checked on 2026-12-27. Google does change these menus. A **Try sample data** button loads synthetic data.
- **Sample data:** **Try sample data** on the welcome screen offers two files. The first has 26 weeks of a made-up person in Bangkok, from January to July 2026. The last 30 days, which open first, hold the drives to Rayong, Chiang Mai, and Phuket with the ferry to Phi Phi. The weeks before hold trips to South Korea, Japan, the United Kingdom, and the United States. Every route on land or water follows real roads, rails, and ferry lines. `scripts/build-sample-routes.mjs` finds them once with public OpenStreetMap services and stores them in `scripts/sample-routes.json`, so `scripts/build-sample.mjs` needs no network. The weekend rides and runs in Bangkok draw the face of a bear, 13 km wide, on real streets. Home, work, the gym, and the cafe stand on its outline. The eyes, the nose, and the mouth start without a recorded way there, because that line would cross the face. Long drives stay out of the face too.
  - The second file (`scripts/sample-years.mjs`) has five years of another person, with another home and work. 2023 to 2025 have no gap. 2021 and 2022 have records in one month each, and not on every day, to show how the app handles missing data. It holds trips to every region of Thailand and to 8 countries on 6 continents, and days out on all sides of Bangkok. It ends a few days before the first file starts, so the two files do not conflict. It has 7 MB, or 0.7 MB on the way to the browser. The service worker does not store it in advance, so it needs a connection the first time.
- Use a near-black blue background, muted land, and bright color only for routes. Do not rely on color alone to separate recorded from estimated.
- Support the keyboard: Space toggles playback, the arrow keys scrub, F toggles the focus mode, Escape leaves the selected place or trip, and every control has a visible focus state and a label.
- Buttons and rows are at least 44 pixels high on touch screens.
- Write the UI in English. Keep all UI text in `src/copy.ts` so that a translation can replace it. The feature guide keeps its own texts in `src/guide/content.ts`, so that they do not load with the app.
- Confirm before deleting a dataset.

## Privacy

- The production `index.html` has this Content Security Policy. Inject it at build time, because the dev server needs a WebSocket.

```text
default-src 'self'; connect-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'
```

- Call `z.config({ jitless: true })` before any schema runs, because the policy blocks `eval`.
- Bundle fonts. Do not use a font CDN.
- **Hide home and work** is one switch for the globe and the Journey Recap, in the map settings and in the editor. It is on at first for everybody. `localStorage` keeps the choice, and the reset of the map does not change it. A message tells it once, after the tour and the import, with a button that turns it off.
  - It cuts a circle around each place that the files mark as home or work, also when the date range or the shown file has no visit there. The user chooses a radius of 500 m, 1 km, 2 km, 4 km, or 8 km. It starts at 2 km. The middle of the circle is 20 to 50 % of the radius away from the place, in a direction that is random for each device and radius but always the same there, because several circles would narrow the place down. For the same reason a user who shares pictures should keep one radius. A place well inside the circle of another one gets no circle of its own. Straight lines turn towards the middle, so that they do not point at the place. The gap still tells the neighborhood.
  - The view worker cuts the data (`hideEnds` and `hideLegs`), so no position inside a circle reaches the globe. Every other place in a circle is hidden too. Hidden places and trip ends move to the middle of the circle. They have no dot, name, or heat, and the flow curves end at the middle. The vehicle disappears inside, and the camera does not go there.
  - The globe marks each circle as a private area (`src/globe/private-areas.tsx`): a dashed edge where the routes stop, darker ground, a lock, and the words when there is room. Circles that overlap have one edge around both. It does not say which one is home. A circle too small on the screen shows nothing. The Journey Recap has no such mark.
  - The names Home and Work, times, distances, statistics, and the explored area stay complete, because they come from the whole data. A screenshot with an open panel can still tell when the user was at home.
  - A file that marks no home or work hides nothing, and the switch says so. The app does not guess a home.
  - It protects what others see on the screen or in a picture. The database in the browser still holds everything.
- **Card links always hide home and work**, also when the switch is off, with the chosen radius. Browsers do not send the part after the `#` to the web host. Everyone who has the link can read the routes in it, the app that carries the message included, and nobody can take a link back. The editor says so before the user copies it.
- Do not add analytics or error reporting. Do not log coordinates, place ids, or file contents.
- `docs/sample/` holds a real personal export and Git ignores it. An agent may import it locally to check the app. Never commit it, copy it into a fixture, or quote its values in code, documents, logs, or replies.

## Dependencies

These versions were installed together without peer dependency conflicts on 2026-12-27. Use Node 22.12 or later and pnpm.

| Purpose | Packages |
| --- | --- |
| App | `react` 19.3, `react-dom` 19.3, `zustand` 5.1, `zod` 4.6, `date-fns` 4.4 |
| Storage | `dexie` 4.4, `dexie-react-hooks` 4.4 |
| Import | `@streamparser/json` 0.0.26 |
| Journey Recap | `d3-geo` 3.1, the version that `three-globe` also uses |
| 3D | `three` 0.188, `@react-three/fiber` 9.8, `three-globe` 2.45, `gsap` 3.15 |
| Welcome animation | `lottie-web` 5.13, the light player without `eval` |
| UI | `tailwindcss` 4.3, `@tailwindcss/vite` 4.3, `lucide-react` 1.96, and shadcn/ui through the `shadcn` CLI 4.24 |
| Build | `vite` 8.4, `@vitejs/plugin-react` 6.4, `typescript` 6.0, `vite-plugin-pwa` 2.0, `workbox-build` 7.4, `workbox-window` 7.4 |
| Checks | `vitest` 5.1, `fake-indexeddb` 6.2, `eslint` 10, `typescript-eslint` 8.77, `eslint-plugin-react-hooks` 7.1, `prettier` 3.10 |

- Stay on TypeScript 6.0. `typescript-eslint` 8.77 requires a version below 6.1.
- `@streamparser/json` is an addition to the original stack. On a synthetic 100 MB file in Node, it added about 6 MB of memory, compared with about 400 MB for `JSON.parse`. It took about 1.1 seconds instead of 0.25, off the main thread.
- Load the globe with a dynamic import, because it makes up most of the bundle.
- Precache the app and `public/map/` with `vite-plugin-pwa`. Raise `maximumFileSizeToCacheInBytes` to fit the largest map file, and include the binary extension in `globPatterns`.
- Use `registerType: 'prompt'`. An old service worker keeps serving the previous build, so clear site data before you check a new build.

## Source layout

```text
scripts/build-map-data.mjs    # Natural Earth download and packing
public/map/                   # Packed map data
src/
  domain/                     # Types, geo math, hidden ground, time helpers. No dependencies on other folders.
  parser/                     # Format detection, Zod schemas, conversion to domain types
  storage/                    # Dexie schema, import transaction, delete, queries
  timeline/                   # resolveTimeline, buildLegs, buildSchedule
  statistics/                 # Totals over the resolved timeline
  places/                     # Country and nearest city lookup, labels
  import/                     # Worker entry and its client
  globe/                      # React Three Fiber scene, layers, camera
  share/                      # Journey Recap: route selection, hidden places, layout, canvas, links
  playback/                   # Store and GSAP clock
  view/                       # Worker that builds route segments, schedule and statistics for a range
  ui/                         # Panels, controls, shadcn/ui components
  guide/                      # Feature guide, a page of its own at /guide.html. Offline it has no pictures
  copy.ts
```

The `view` worker reads the database and does the heavy work, so that a large history never blocks the page.

`parser`, `timeline`, and `statistics` import only from `domain`. They never import React, Three.js, or Dexie. `globe` and `ui` do not import from `parser`. Enforce these rules with ESLint `no-restricted-imports`.

## Tests

Write Vitest tests for logic only. Check the UI in a browser. All fixtures are synthetic.

- **Parser:** both formats, numbers as strings, negative coordinates, a malformed segment, a truncated file, a legacy file, and `rawSignals` that never reach the output.
- **Duplicates:** the same file twice, overlapping files, a revised segment, and deletion of one of two overlapping datasets.
- **Legs:** no points, one point, a long gap, equal timestamps, a flight, and a route across the antimeridian.
- **Statistics:** nested visits, range edges at local midnight, and totals that stay the same after a duplicate import.
- **Schedule:** conversion in both directions, an empty range, and a single visit.
- **Journey Recap:** hidden places, the area, numbers that match the statistics, and routes that stay inside the card.
- **Card links:** the round trip of every value, the length limit, and links that are cut off, changed, or too large when unpacked.
- **Places:** a point near a border, a point at sea, and France for the country code.

## Build order

Finish the check for each step before you start the next one.

1. Create the project, the lint rules, and the scripts `dev`, `build`, `preview`, `test`, `lint`, `typecheck`, `format`, and `map-data`. Check that `build`, `lint`, and `typecheck` pass.
2. Write `domain`, `parser`, and the synthetic sample generator. Check with tests.
3. Write `storage`, `timeline`, `statistics`, and `places`. Check with tests.
4. Write the import worker and a plain import screen. Check by importing `docs/sample/Timeline.json` if it exists.
5. Build the map data and the static globe. Check with screenshots at world, 400 km, and 40 km widths.
6. Add routes, playback, and the camera. Check in a browser.
7. Add the full interface and the responsive layouts. Check at 1440, 820, and 390 pixels wide.
8. Add the PWA and the Content Security Policy. Check the production build offline.
9. Update the commands, structure, and status in `AGENTS.md` and `README.md`.

## Acceptance checks

Run these against the production build in a real browser.

1. An Android file and an iOS file import, and the record counts match an independent count of the file.
2. Total distance equals the sum of `distanceMeters` from a separate script that does not use app code.
3. Importing the same file twice leaves every statistic unchanged.
4. Data, labels, and datasets survive a page reload.
5. A synthetic 100 MB file imports without freezing the page. No main-thread task runs longer than 200 ms.
6. With 100,000 route points, playback holds 50 frames per second or more on a recent laptop. State the machine.
7. Play, pause, restart, speed, scrubbing, and a change of date range all work, including during playback.
8. Recorded and estimated stretches are easy to tell apart in a screenshot.
9. A route in a single city is readable, and the camera does not clip the ground.
10. The app starts and plays with the network off.
11. The network log shows requests to the app's own origin only.
12. `test`, `lint`, `typecheck`, and `build` pass, and the browser console has no errors.

Report a check that you could not run as not run, with the reason.

## Out of scope

Video export, cloud synchronization, accounts, live tracking, route planning, old Takeout formats, street maps, and dataset export.
