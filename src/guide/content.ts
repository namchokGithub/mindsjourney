/** The texts of the feature guide. FEATURE_GUIDE.md has the same content in Thai. */

/** `image` is a file name in docs/images/feature-guide/, without its ending. */
export type Picture = { image: string; alt: string; title?: string; text?: string };

/** Blocks show in this order: text, features, pictures. */
export type Topic = {
  title?: string;
  text?: string;
  features?: { name: string; text: string }[];
  /** Said after the features. */
  note?: string;
  pictures?: Picture[];
};

export type Section = { id: string; title: string; topics: Topic[] };

export const page = {
  title: 'Feature guide',
  intro:
    'MindsJourney replays the travels in your Google Maps Timeline on a 3D globe. This page shows what the app can do.',
  about: 'All pictures show the app in a desktop window with made-up sample data.',
  open: 'Open MindsJourney',
  sections: 'Sections',
  enlarge: (alt: string) => `Enlarge the picture: ${alt}`,
  close: 'Close the picture',
  cover: {
    image: 'overview',
    alt: 'The main screen with the globe, the summary, and the player',
  } satisfies Picture,
};

export const sections: Section[] = [
  {
    id: 'import',
    title: 'Import your data',
    topics: [
      {
        features: [
          {
            name: 'Timeline import',
            text: 'Reads the file that Google Maps exports on Android and iPhone, also a very large one. Older Google Takeout files do not work.',
          },
          {
            name: 'Try sample data',
            text: 'Shows the app without a file of your own. Choose 6 months, with Bangkok, drives through Thailand, and 4 other countries, or 5 years, with every region of Thailand and 8 countries on 6 continents. Two of the five years have only one month of data.',
          },
          {
            name: 'Files',
            text: 'Imports several files at once, keeps up to 5, and deletes them one by one. Look at one file alone, or at all of them together. A record that is in two files counts once, so your numbers stay right.',
          },
          {
            name: 'Import result',
            text: 'Shows what each file brought: new and updated journeys, duplicates, new places, and conflicts to review.',
          },
          {
            name: 'Files for the same time',
            text: 'Tells you when a new file says something else about the same days. You choose which file to use, which ones to remove, or to replace them all. With all files together, you can change this later in Files, also for some days only.',
          },
          {
            name: 'How to export your Timeline',
            text: 'Instructions in the app, for Android and for iPhone.',
          },
        ],
        pictures: [
          { image: 'welcome', alt: 'The first screen, where you choose a file' },
          { image: 'files', alt: 'The list of imported files', title: 'Files' },
          {
            image: 'export-guide',
            alt: 'The instructions for the export',
            title: 'How to export your Timeline',
          },
        ],
      },
    ],
  },
  {
    id: 'replay',
    title: 'Replay your journey',
    topics: [
      {
        features: [
          {
            name: 'In the order it happened',
            text: 'Routes appear as you travelled them, and long stays pass quickly. There are five speeds, from 1x to 16x.',
          },
          {
            name: 'A camera that follows',
            text: 'It moves and zooms to fit each trip, from a single city to the whole globe.',
          },
          {
            name: 'Recorded and estimated routes',
            text: 'A solid line comes from points in your file. A dashed line fills a stretch without points, such as a flight.',
          },
        ],
        pictures: [{ image: 'playback', alt: 'A runner moves along a route during playback' }],
      },
      {
        title: 'Timeline',
        text: 'The track shows every part of the journey in the color of its transport, and you can jump to any of them.',
        features: [
          {
            name: 'Preview card',
            text: 'Shows the distance, transport, time, start, and end of the part you point at, and marks it on the map.',
          },
          {
            name: 'Distance by date',
            text: 'A chart of the distance for each year, month, or day.',
          },
        ],
        pictures: [
          {
            image: 'scrubber-preview',
            alt: 'The preview card of a ferry trip',
            title: 'Preview card',
          },
          {
            image: 'distance-by-date',
            alt: 'A bar for the distance of each day',
            title: 'Distance by date',
          },
        ],
      },
      {
        title: 'Follow',
        text: 'When you move the map and the vehicle leaves the view, the Follow button glows and an arrow at the edge points to the vehicle. Both bring the camera back.',
        pictures: [{ image: 'follow-arrow', alt: 'An arrow points to the vehicle out of view' }],
      },
      {
        title: 'Vehicle style',
        text: 'Choose what moves along the route: a 3D Model, a Minimal Dot, or a 2D Icon. There is a model for every kind of transport, and it turns with the route.',
        pictures: [{ image: 'vehicle-style', alt: 'The vehicle styles and all 3D models' }],
      },
    ],
  },
  {
    id: 'dates',
    title: 'Choose your dates',
    topics: [
      {
        features: [
          {
            name: 'Date range',
            text: 'Any first and last day, or the last 30 days, the last 12 months, a single year, or all time. The map, the numbers, and the playback change with it.',
          },
          {
            name: 'Journey calendar',
            text: 'One square for every day of your data, colored by distance, places, or new places, with totals for each year. It opens a day, several days, a month, or a year.',
          },
        ],
        pictures: [
          { image: 'journey-calendar', alt: 'The journey calendar with a square for each day' },
        ],
      },
    ],
  },
  {
    id: 'map',
    title: 'The map',
    topics: [
      {
        text: 'Map settings holds the map style, the roads and places in Thailand, and the visualization. The app remembers your choices.',
        pictures: [{ image: 'map-settings', alt: 'The map settings' }],
      },
      {
        title: 'Map style',
        features: [
          { name: 'Dark', text: 'Muted blue land. This is the default.' },
          { name: 'Geo', text: 'Mountains, plains, and lakes.' },
          { name: 'Satellite', text: 'Satellite pictures, sharpest in Thailand.' },
          { name: 'Mono', text: 'Black and white, so that your routes stand out most.' },
        ],
        pictures: [
          { image: 'style-geo', alt: 'Routes on the Geo map', title: 'Geo' },
          { image: 'style-satellite', alt: 'Routes on the Satellite map', title: 'Satellite' },
          { image: 'style-mono', alt: 'Flights on the Mono globe', title: 'Mono' },
        ],
      },
      {
        title: 'Roads and places in Thailand',
        features: [
          {
            name: 'Roads',
            text: 'Main roads only, or every street and soi, with their names. You can also turn them off.',
          },
          {
            name: 'Places of interest',
            text: 'Icons and names of places such as stations, temples, hospitals, malls, and restaurants.',
          },
        ],
        note: 'Both cover Thailand only. Other countries have coarse main roads.',
        pictures: [
          { image: 'streets-places', alt: 'Small streets and places in a part of Bangkok' },
        ],
      },
    ],
  },
  {
    id: 'visualization',
    title: 'See your data in other ways',
    topics: [
      {
        text: 'The visualization changes how the map draws your travels, and works with every map style. It starts with Routes, colored by transport. There are four more.',
        pictures: [
          {
            image: 'layer-frequency',
            alt: 'Routes colored by the number of trips',
            title: 'Frequency',
            text: 'The roads you use most.',
          },
          {
            image: 'layer-heatmap',
            alt: 'Glowing areas at the places with the most time',
            title: 'Heatmap',
            text: 'Where you spent the most time.',
          },
          {
            image: 'layer-exploration',
            alt: 'A dark map that is clear along the routes',
            title: 'Exploration',
            text: 'Bright where you have been and dark where you have not, with the explored area in square kilometers.',
          },
          {
            image: 'layer-flow',
            alt: 'Curves between pairs of places',
            title: 'Flow map',
            text: 'The places you travel between most.',
          },
        ],
      },
    ],
  },
  {
    id: 'details',
    title: 'Details and statistics',
    topics: [
      {
        title: 'Journey summary',
        text: 'The totals of the chosen dates: distance, days, places, visits, countries, and the places you visit most. It lists the distance and time of each kind of transport, and can hide or show the routes of each one.',
      },
      {
        title: 'Places and trips',
        features: [
          {
            name: 'Place details',
            text: 'How often you were there, the first and last visit, the average stay, and every visit in the chosen dates. You can give a place your own name.',
          },
          {
            name: 'Trip details',
            text: 'The time, distance, and transport of each part, and other trips between the same two places. You can play from that trip or make a recap of it alone.',
          },
          {
            name: 'Copy coordinates',
            text: 'Right-click the map, or press and hold on a phone, to copy the latitude and longitude of that point for a search in Google Maps.',
          },
          {
            name: 'Grouped dots',
            text: 'Places close together become one dot with a number, and come apart as you zoom in.',
          },
        ],
        pictures: [
          { image: 'place-details', alt: 'The visits at one place', title: 'Place details' },
          { image: 'trip-details', alt: 'The details of a drive', title: 'Trip details' },
        ],
      },
      {
        title: 'Compare',
        text: 'Puts two years, two months, or any two periods next to each other. For a year that is not over, it can count only the dates that both years share. Cards show each change in percent, bars show each kind of transport on one scale, and a line chart shows when the difference came about. The chart can fill the window.',
        pictures: [{ image: 'compare', alt: 'Two periods side by side' }],
      },
      {
        title: 'Trips',
        text: 'How many trips you made on the chosen dates, and what they were: from where to where, when, how far, and by what. Newest or longest first, for all transport types or one. Each one opens on the map.',
        pictures: [{ image: 'trips', alt: 'A list of trips by day' }],
      },
      {
        title: 'Personal Records',
        text: 'Your longest trip, the day with the most trips, and your newest place, out of all your data. Each one opens on the map.',
        pictures: [{ image: 'personal-records', alt: 'Three personal records' }],
      },
      {
        title: 'Exploration Progress',
        text: 'How many countries you have visited, and how much of each continent and country, with the provinces or states you have been to and those still missing. Only stops count, not places you pass through.',
        pictures: [{ image: 'exploration-progress', alt: 'Visited countries and continents' }],
      },
    ],
  },
  {
    id: 'recap',
    title: 'Journey Recap',
    topics: [
      {
        text: 'A picture of your travels to share. It shows all chosen dates, only the area you visit most, or a single trip.',
        features: [
          {
            name: 'Four ready styles',
            text: 'Minimal route, Neon journey, Journey stats, and Chronological.',
          },
          {
            name: 'Your own look',
            text: 'Change the color and width of the route, the glow, the background, the map outline, the stops, and up to four numbers.',
          },
          { name: 'Four sizes', text: '1:1, 4:5, 9:16, and 16:9.' },
          {
            name: 'Ways to share',
            text: 'Send the picture to another app, save it as PNG or SVG, or make a link.',
          },
          {
            name: 'Link',
            text: 'Opens the recap in any browser, without an account. The link itself holds the recap, so you cannot take it back once it is sent.',
          },
          {
            name: 'Hide home and work',
            text: 'Pictures follow the same switch as the map. Links always hide home and work, at the distance you chose.',
          },
        ],
        pictures: [
          { image: 'journey-recap', alt: 'The Journey Recap editor' },
          { image: 'recap-share', alt: 'The ways to share a recap', title: 'Ways to share' },
          { image: 'shared-link', alt: 'The page behind a link', title: 'What a link opens' },
        ],
      },
    ],
  },
  {
    id: 'comfort',
    title: 'Help and comfort',
    topics: [
      {
        features: [
          {
            name: 'Tour',
            text: 'Introduces the main controls in five steps with your first journey. The logo at the bottom right shows it again.',
          },
          { name: 'Focus mode', text: 'Hides every panel except the globe and the player.' },
          {
            name: 'Every screen size',
            text: 'Works on desktops, tablets, and phones, upright and sideways.',
          },
          {
            name: 'Keyboard and reduced motion',
            text: 'You can use the app with a keyboard. It moves less when your device asks for reduced motion.',
          },
          {
            name: 'Offline',
            text: 'Keeps working without internet after the first visit, with the maps you have already downloaded.',
          },
        ],
        pictures: [
          { image: 'tour', alt: 'The first step of the tour', title: 'Tour' },
          { image: 'focus-mode', alt: 'Only the globe and the player', title: 'Focus mode' },
        ],
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy',
    topics: [
      {
        features: [
          {
            name: 'Your file stays with you',
            text: 'Your Timeline is kept only in the browser on your device. The app never uploads it.',
          },
          {
            name: 'Hide home and work',
            text: 'The map and the Journey Recap leave out the area around them. The map marks it as a private area with a lock. Choose 500 m, 1 km, 2 km, 4 km, or 8 km. It starts at 2 km. You can change the distance or turn it off in Map settings. Your statistics stay complete. It needs a file that marks your home or work.',
          },
          {
            name: 'Nobody watches',
            text: 'There is no account, no server that stores data, and no tracking.',
          },
          {
            name: 'Maps come with the app',
            text: 'No outside map service learns where you look.',
          },
          {
            name: 'You decide what to share',
            text: 'Data leaves your device only when you share a picture or a link of a Journey Recap yourself.',
          },
        ],
      },
    ],
  },
];
