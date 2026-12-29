// Five years of another made-up person in Bangkok: 2023 to 2025 without a gap, and only one month in
// 2021 and in 2022. It ends before the sample of half a year starts, so both files go together.
const START = '2021-11-01';
const [CAR, FLY, WALK, BUS] = ['IN_PASSENGER_VEHICLE', 'FLYING', 'WALKING', 'IN_BUS'];
const [TRAIN, SUBWAY, FERRY] = ['IN_TRAIN', 'IN_SUBWAY', 'IN_FERRY'];
const [BIKE, MOTORCYCLE, RUN] = ['CYCLING', 'MOTORCYCLING', 'RUNNING'];

const dayOf = (date) => Math.round((Date.parse(date) - Date.parse(START)) / 86_400_000);

/** Trips away from Bangkok by their first day: day of the trip, hour, place, mode. */
const JOURNEYS = {
  '2021-11-20': [
    [0, 8, 'pattaya', CAR],
    [1, 15, 'condo', CAR],
  ],
  '2022-07-14': [
    [0, 9, 'huaHin', CAR],
    [2, 14, 'condo', CAR],
  ],

  '2023-02-18': [
    [0, 8, 'ayutthaya', CAR],
    [0, 17, 'condo', CAR],
  ],
  '2023-03-25': [
    [0, 19, 'bkk', CAR],
    [0, 23, 'nrt', FLY],
    [1, 9, 'shibuya', TRAIN],
    [2, 10, 'asakusa', SUBWAY],
    [2, 15, 'shibuya', SUBWAY],
    [3, 9, 'hakone', BUS],
    [4, 11, 'odawara', BUS],
    [4, 12, 'kyoto', TRAIN],
    [6, 9, 'nara', TRAIN],
    [6, 16, 'kyoto', TRAIN],
    [8, 8, 'kix', BUS],
    [8, 11, 'bkk', FLY],
    [8, 18, 'condo', CAR],
  ],
  '2023-04-13': [
    [0, 7, 'dmk', CAR],
    [0, 10, 'cnx', FLY],
    [0, 12, 'chiangMai', CAR],
    [1, 9, 'doiSuthep', MOTORCYCLE],
    [1, 14, 'chiangMai', MOTORCYCLE],
    [2, 7, 'doiInthanon', CAR],
    [2, 14, 'chiangMai', CAR],
    [3, 9, 'chiangRai', BUS],
    [4, 9, 'chiangSaen', CAR],
    [4, 13, 'chiangRai', CAR],
    [5, 10, 'cei', CAR],
    [5, 13, 'dmk', FLY],
    [5, 16, 'condo', CAR],
  ],
  '2023-05-20': [
    [0, 8, 'pattaya', CAR],
    [1, 8, 'baliHai', WALK],
    [1, 9, 'kohLarn', FERRY],
    [1, 15, 'baliHai', FERRY],
    [1, 17, 'pattaya', WALK],
    [1, 18, 'condo', CAR],
  ],
  '2023-07-28': [
    [0, 8, 'korat', CAR],
    [1, 9, 'ubon', CAR],
    [2, 9, 'khonKaen', CAR],
    [3, 10, 'udonThani', BUS],
    [4, 12, 'uth', CAR],
    [4, 15, 'dmk', FLY],
    [4, 18, 'condo', CAR],
  ],
  '2023-09-09': [
    [0, 8, 'huaHin', CAR],
    [1, 15, 'condo', CAR],
  ],
  '2023-10-13': [
    [0, 20, 'bkk', CAR],
    [1, 0, 'cdg', FLY],
    [1, 9, 'paris', CAR],
    [2, 9, 'louvre', WALK],
    [2, 13, 'eiffel', WALK],
    [2, 18, 'paris', BUS],
    [3, 9, 'versailles', BUS],
    [3, 16, 'paris', BUS],
    [4, 10, 'montmartre', WALK],
    [4, 15, 'paris', WALK],
    [5, 8, 'cdg', CAR],
    [5, 11, 'fco', FLY],
    [5, 14, 'rome', CAR],
    [6, 9, 'colosseum', WALK],
    [6, 14, 'vatican', WALK],
    [6, 18, 'rome', WALK],
    [7, 8, 'florence', BUS],
    [8, 16, 'rome', BUS],
    [9, 10, 'fco', CAR],
    [9, 13, 'bkk', FLY],
    [10, 9, 'condo', CAR],
  ],
  '2023-12-02': [
    [0, 8, 'kanchanaburi', CAR],
    [1, 8, 'erawan', CAR],
    [1, 15, 'kanchanaburi', CAR],
    [2, 13, 'condo', CAR],
  ],

  '2024-02-10': [
    [0, 21, 'bkk', CAR],
    [1, 0, 'cai', FLY],
    [1, 8, 'cairo', CAR],
    [2, 8, 'giza', CAR],
    [2, 14, 'cairo', CAR],
    [3, 10, 'khanElKhalili', WALK],
    [3, 15, 'cairo', WALK],
    [4, 8, 'alexandria', BUS],
    [6, 10, 'cairo', BUS],
    [7, 9, 'cai', CAR],
    [7, 13, 'bkk', FLY],
    [8, 6, 'condo', CAR],
  ],
  '2024-04-12': [
    [0, 7, 'dmk', CAR],
    [0, 10, 'hdy', FLY],
    [0, 12, 'hatYai', CAR],
    [1, 9, 'songkhla', MOTORCYCLE],
    [2, 16, 'hatYai', MOTORCYCLE],
    [4, 10, 'hdy', CAR],
    [4, 13, 'dmk', FLY],
    [4, 16, 'condo', CAR],
  ],
  '2024-06-01': [
    [0, 7, 'dmk', CAR],
    [0, 9, 'urt', FLY],
    [0, 11, 'suratThani', CAR],
    [1, 8, 'donSak', BUS],
    [1, 10, 'samui', FERRY],
    [4, 9, 'donSak', FERRY],
    [4, 11, 'suratThani', BUS],
    [4, 14, 'urt', CAR],
    [4, 17, 'dmk', FLY],
    [4, 20, 'condo', CAR],
  ],
  '2024-07-20': [
    [0, 8, 'korat', CAR],
    [1, 9, 'khaoYai', CAR],
    [2, 14, 'condo', CAR],
  ],
  '2024-08-10': [
    [0, 21, 'bkk', CAR],
    [1, 1, 'cpt', FLY],
    [1, 12, 'capeTown', CAR],
    [2, 9, 'tableMountain', CAR],
    [2, 14, 'capeTown', CAR],
    [3, 9, 'capePoint', CAR],
    [3, 16, 'capeTown', CAR],
    [4, 10, 'waterfront', WALK],
    [4, 16, 'capeTown', WALK],
    [5, 10, 'stellenbosch', CAR],
    [6, 15, 'capeTown', CAR],
    [7, 9, 'cpt', CAR],
    [7, 12, 'bkk', FLY],
    [8, 9, 'condo', CAR],
  ],
  '2024-10-19': [
    [0, 17, 'bangSue', CAR],
    [0, 18, 'chiangMaiStation', TRAIN],
    [1, 8, 'chiangMai', CAR],
    [2, 8, 'doiInthanon', MOTORCYCLE],
    [2, 15, 'chiangMai', MOTORCYCLE],
    [4, 16, 'chiangMaiStation', CAR],
    [4, 18, 'bangSue', TRAIN],
    [5, 8, 'condo', CAR],
  ],
  '2024-11-16': [
    [0, 8, 'bangSue', CAR],
    [0, 9, 'ayutthayaStation', TRAIN],
    [0, 11, 'ayutthaya', BIKE],
    [0, 16, 'ayutthayaStation', BIKE],
    [0, 17, 'bangSue', TRAIN],
    [0, 19, 'condo', CAR],
  ],

  '2025-01-25': [
    [0, 18, 'bkk', CAR],
    [0, 21, 'syd', FLY],
    [1, 11, 'sydney', CAR],
    [2, 10, 'operaHouse', WALK],
    [2, 12, 'circularQuay', WALK],
    [2, 13, 'manly', FERRY],
    [2, 17, 'circularQuay', FERRY],
    [2, 18, 'sydney', WALK],
    [3, 10, 'bondi', BUS],
    [3, 16, 'sydney', BUS],
    [4, 9, 'katoomba', CAR],
    [5, 14, 'sydney', CAR],
    [7, 7, 'syd', CAR],
    [7, 10, 'bkk', FLY],
    [7, 18, 'condo', CAR],
  ],
  '2025-04-11': [
    [0, 8, 'korat', CAR],
    [1, 9, 'ubon', CAR],
    [3, 9, 'korat', CAR],
    [4, 10, 'condo', CAR],
  ],
  '2025-05-17': [
    [0, 20, 'bkk', CAR],
    [1, 0, 'jfk', FLY],
    [1, 12, 'newYork', CAR],
    [2, 10, 'centralPark', WALK],
    [2, 14, 'newYork', WALK],
    [3, 11, 'brooklynBridge', CAR],
    [3, 16, 'newYork', CAR],
    [4, 9, 'washington', BUS],
    [5, 10, 'lincoln', WALK],
    [5, 15, 'washington', WALK],
    [6, 13, 'newYork', BUS],
    [8, 9, 'jfk', CAR],
    [8, 13, 'bkk', FLY],
    [9, 20, 'condo', CAR],
  ],
  '2025-07-10': [
    [0, 8, 'kanchanaburi', CAR],
    [1, 9, 'erawan', CAR],
    [1, 15, 'kanchanaburi', CAR],
    [3, 13, 'condo', CAR],
  ],
  '2025-08-30': [
    [0, 20, 'bkk', CAR],
    [1, 0, 'gig', FLY],
    [1, 13, 'rio', CAR],
    [2, 9, 'christ', CAR],
    [2, 13, 'rio', CAR],
    [3, 15, 'sugarloaf', BUS],
    [3, 19, 'rio', BUS],
    [5, 8, 'saoPaulo', CAR],
    [7, 10, 'gru', CAR],
    [7, 14, 'bkk', FLY],
    [9, 1, 'condo', CAR],
  ],
  // The app opens the last 30 days of a file, so December holds the most.
  '2025-12-04': [
    [0, 7, 'dmk', CAR],
    [0, 10, 'hkt', FLY],
    [0, 13, 'phuket', CAR],
    [1, 8, 'rassada', BUS],
    [1, 9, 'phiPhi', FERRY],
    [2, 14, 'rassada', FERRY],
    [2, 16, 'phuket', BUS],
    [3, 16, 'phromthep', MOTORCYCLE],
    [3, 19, 'phuket', MOTORCYCLE],
    [4, 9, 'krabi', CAR],
    [6, 11, 'kbv', CAR],
    [6, 14, 'dmk', FLY],
    [6, 17, 'condo', CAR],
  ],
  '2025-12-19': [
    [0, 17, 'bangSue', CAR],
    [0, 18, 'chiangMaiStation', TRAIN],
    [1, 8, 'chiangMai', CAR],
    [1, 14, 'doiSuthep', MOTORCYCLE],
    [1, 18, 'chiangMai', MOTORCYCLE],
    [2, 9, 'chiangRai', CAR],
    [3, 9, 'chiangSaen', CAR],
    [3, 14, 'chiangRai', CAR],
    [4, 10, 'cei', CAR],
    [4, 13, 'dmk', FLY],
    [4, 16, 'condo', CAR],
  ],
  '2025-12-27': [
    [0, 8, 'pattaya', CAR],
    [1, 8, 'baliHai', WALK],
    [1, 9, 'kohLarn', FERRY],
    [1, 15, 'baliHai', FERRY],
    [1, 17, 'pattaya', WALK],
    [2, 11, 'condo', CAR],
  ],
};

/** Days off in Bangkok, which together reach all sides of the city. */
const OUTINGS = [
  [
    ['chatuchak', MOTORCYCLE],
    ['lakSi', BUS],
  ],
  [
    ['ramIntra', CAR],
    ['minBuri', CAR],
  ],
  [
    ['khaoSan', BUS],
    ['chinatown', WALK],
  ],
  [
    ['bangKapi', MOTORCYCLE],
    ['suanLuang', MOTORCYCLE],
  ],
  [
    ['pinklao', CAR],
    ['talingChan', CAR],
  ],
  [
    ['onNut', BUS],
    ['bangNa', BUS],
  ],
  [['lumphini', BIKE]],
  [
    ['nongChok', CAR],
    ['latKrabang', CAR],
  ],
  [
    ['wongwianYai', MOTORCYCLE],
    ['ramaThree', MOTORCYCLE],
  ],
  [
    ['huaiKhwang', MOTORCYCLE],
    ['siam', BUS],
  ],
  [
    ['bangKhae', CAR],
    ['bangKhunThian', CAR],
  ],
];

/** The months with records. The days in `off` have none. */
const PERIODS = [
  { from: '2021-11-01', to: '2021-11-30', off: [3, 4, 5, 9, 10, 15, 16, 17, 23, 24, 27] },
  { from: '2022-07-04', to: '2022-07-31', off: [2, 3, 7, 8, 14, 15, 16, 20, 24] },
  { from: '2023-01-01', to: '2025-12-31', off: [] },
];
const END = dayOf('2026-01-01');

function record({ stayUntil, go, skipUntil, random }) {
  const journeys = new Map(Object.entries(JOURNEYS).map(([date, trip]) => [dayOf(date), trip]));
  const weekday = (day) => new Date(Date.parse(START) + day * 86_400_000).getUTCDay();
  const pick = (list) => list[Math.floor(random() * list.length)];
  let outing = 0;

  const workday = (day) => {
    // At home all day.
    if (random() < 0.15) return;
    const mode = pick([CAR, CAR, BUS, MOTORCYCLE]);
    stayUntil(day, 8, 10);
    go('office', mode);
    stayUntil(day, 18, 0);
    const evening = random();
    if (evening < 0.12) {
      go('lumphini', RUN);
      stayUntil(day, 19, 30);
    } else if (evening < 0.24) {
      go('siam', mode);
      stayUntil(day, 21, 0);
    } else if (evening < 0.3) {
      go('iconSiam', mode);
      stayUntil(day, 21, 0);
    }
    go('condo', mode);
  };
  const dayOff = (day) => {
    if (random() < 0.3) return;
    const stops = OUTINGS[outing++ % OUTINGS.length];
    stayUntil(day, 9, 30);
    stops.forEach(([place, mode], i) => {
      go(place, mode);
      stayUntil(day, 13 + i * 4, 0);
    });
    go('condo', stops.at(-1)[1]);
  };

  for (const { from, to, off } of PERIODS) {
    const [first, last] = [dayOf(from), dayOf(to)];
    skipUntil(first, 0);
    for (let day = first; day <= last; day++) {
      if (off.includes(day - first)) {
        if (!off.includes(day - first - 1)) stayUntil(day, 0);
        skipUntil(day + 1, 0);
        continue;
      }
      const journey = journeys.get(day);
      if (journey) {
        for (const [on, hour, place, mode] of journey) {
          stayUntil(day + on, hour);
          go(place, mode);
        }
        day += journey.at(-1)[0];
      } else if ([0, 6].includes(weekday(day))) dayOff(day);
      else workday(day);
    }
    // Not past midnight, so that no record falls into the next year.
    stayUntil(last, 23, 45);
  }
}

export const years = {
  out: 'public/sample/Timeline-5-years.json',
  start: `${START}T00:00:00+07:00`,
  days: END,
  home: 'condo',
  // Fewer points keep the download small.
  stayMinutes: 24 * 60,
  record,
};
