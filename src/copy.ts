import type { PlaceKind, TransportMode } from '@/domain/types';
import type { MapLayerName } from '@/globe/map-layers';
import type { MapStyleName } from '@/globe/map-styles';
import type { ImportFailure } from '@/import/messages';

/** Every text in the interface. Replace this file to translate the app. */
export const copy = {
  appName: 'MindsJourney',
  empty: {
    title: 'See where your days took you',
    body: 'Import your Google Maps Timeline and replay it on the globe.',
    privacy: 'Your file stays on this device. The app never uploads it.',
    choose: 'Choose Timeline file',
    drop: 'or drop it anywhere on this page',
    sample: 'Try sample data',
    howTo: 'How to export your Timeline',
    android:
      'Android: open Settings, then Location, Location services, Timeline, and Export Timeline data.',
    ios: 'iPhone: open Google Maps, tap your picture, then Settings, Location & Privacy, and Export Timeline data.',
  },
  dropHere: 'Drop your Timeline file to import it',
  loading: 'Loading your journey',
  viewFailed: 'The app could not read its saved data. Reload the page to try again.',
  globeFailed: 'The globe could not start. Your browser may have WebGL turned off.',
  datasets: {
    menu: 'Files',
    add: 'Import a file',
    remove: (name: string) => `Delete ${name}`,
    confirmTitle: (name: string) => `Delete ${name}?`,
    confirmBody:
      'This removes its visits and routes from this device. Records that another file also contains stay. Names that you gave to places stay.',
    confirm: 'Delete file',
    cancel: 'Keep file',
    counts: (visits: string, activities: string) => `${visits} visits, ${activities} trips`,
  },
  import: {
    reading: (name: string) => `Reading ${name}`,
    saving: 'Saving to this device',
    cancel: 'Cancel import',
    dismiss: 'Close message',
    done: (visits: string, activities: string) =>
      `Imported ${visits} visits and ${activities} trips.`,
    overlap: (known: string) => `${known} records were already here and are counted once.`,
    skipped: (count: string) => `${count} records could not be read and were skipped.`,
    duplicate: 'Already imported. Nothing changed.',
    failed: {
      legacy:
        'This is an older Google Takeout file. Export Timeline from your phone and import that file.',
      'not-timeline':
        'This is not a Timeline file. Choose the JSON file that you exported from your phone.',
      incomplete: 'The file is incomplete. Export or copy it again, then import the new file.',
      empty: 'This file has no Timeline records.',
      storage:
        'The import could not be saved. Your browser may be out of storage. Free some space and try again.',
    } satisfies Record<ImportFailure, string>,
  },
  range: {
    label: 'Date range',
    from: 'From',
    to: 'To',
    presets: [
      { days: 30, label: 'Last 30 days' },
      { days: 365, label: 'Last year' },
      { days: Infinity, label: 'All time' },
    ],
  },
  player: {
    play: 'Play',
    pause: 'Pause',
    restart: 'Restart',
    speed: 'Playback speed',
    position: 'Position in the journey',
    trip: (mode: string, distance: string, time: string) => `${mode} · ${distance} · ${time}`,
    route: (from: string, to: string) => `${from} → ${to}`,
    noData: 'No visits or trips in this date range.',
  },
  camera: {
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    showAll: 'Show the whole journey',
    follow: 'Follow',
  },
  map: {
    label: 'Map style and layer',
    style: 'Map',
    styles: {
      dark: { name: 'Dark', hint: 'Muted land and roads' },
      geo: { name: 'Geo', hint: 'Mountains, forests and deserts' },
      satellite: {
        name: 'Satellite',
        hint: 'NASA and Copernicus Sentinel 2025–2026, loads 25 MB once',
      },
      mono: { name: 'Mono', hint: 'Black and white, so routes stand out' },
    } satisfies Record<MapStyleName, { name: string; hint: string }>,
    layer: 'Show',
    layers: {
      routes: { name: 'Routes', hint: 'Colored by transport' },
      frequency: { name: 'Route frequency', hint: 'Colored by number of trips' },
      heatmap: { name: 'Heatmap', hint: 'Where you spent the most time' },
      exploration: { name: 'Exploration', hint: 'Fog covers where you have not been' },
    } satisfies Record<MapLayerName, { name: string; hint: string }>,
  },
  stats: {
    title: 'Journey summary',
    open: 'Summary',
    distance: 'travelled',
    days: 'Days',
    places: 'Places',
    visits: 'Visits',
    countries: 'Countries',
    transport: 'Transport',
    showMode: (mode: string) => `Show ${mode} routes`,
    topPlaces: 'Most visited',
    recorded: 'Recorded points, joined by straight lines',
    estimated: 'Estimated, no points in the file',
    trips: 'Trips on the same road',
    explored: 'explored',
    exploredHint: 'Ground within 500 m of recorded routes and places. Flights do not count.',
    stay: 'Time spent in one area',
    hours: (hours: string) => `${hours} h`,
  },
  place: {
    close: 'Close place',
    rename: 'Name',
    placeholder: 'Give this place a name',
    save: 'Save name',
    visits: (count: number) => (count === 1 ? '1 visit' : `${count} visits`),
    near: (city: string) => `Near ${city}`,
    kinds: { home: 'Home', work: 'Work', other: null } satisfies Record<PlaceKind, string | null>,
  },
  update: { ready: 'A new version is ready.', reload: 'Reload', later: 'Later' },
  modes: {
    walking: 'Walking',
    running: 'Running',
    cycling: 'Cycling',
    motorcycle: 'Motorcycle',
    car: 'Car',
    bus: 'Bus',
    train: 'Train',
    subway: 'Subway',
    tram: 'Tram',
    ferry: 'Ferry',
    flight: 'Flight',
    other: 'Other',
  } satisfies Record<TransportMode, string>,
};
