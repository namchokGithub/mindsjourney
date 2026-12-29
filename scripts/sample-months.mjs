// Half a year of a made-up person in Bangkok, whose everyday trips draw the face of a bear.
const DAYS = 182;

/** Trips away from home by their first day, a Monday being day 0: day, hour, minute, place, mode. */
const JOURNEYS = {
  24: [
    [24, 19, 30, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [24, 23, 10, 'icn', 'FLYING'],
    [25, 8, 0, 'seoulStation', 'IN_TRAIN'],
    [25, 9, 30, 'seoul', 'WALKING'],
    [25, 14, 0, 'bukchon', 'WALKING'],
    [25, 17, 0, 'seoul', 'WALKING'],
    [26, 11, 0, 'gangnam', 'IN_SUBWAY'],
    [26, 20, 0, 'seoul', 'IN_SUBWAY'],
    [27, 9, 0, 'seoulStation', 'WALKING'],
    [27, 10, 0, 'busan', 'IN_TRAIN'],
    [27, 13, 30, 'haeundae', 'IN_BUS'],
    [29, 9, 0, 'pus', 'IN_PASSENGER_VEHICLE'],
    [29, 12, 0, 'bkk', 'FLYING'],
    [29, 18, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  78: [
    [78, 19, 30, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [78, 23, 0, 'nrt', 'FLYING'],
    [79, 9, 0, 'shibuya', 'IN_TRAIN'],
    [80, 10, 0, 'asakusa', 'IN_SUBWAY'],
    [80, 15, 0, 'shibuya', 'IN_SUBWAY'],
    [81, 9, 0, 'hakone', 'IN_BUS'],
    [82, 11, 0, 'odawara', 'IN_BUS'],
    [82, 12, 0, 'kyoto', 'IN_TRAIN'],
    [84, 9, 0, 'nara', 'IN_TRAIN'],
    [84, 16, 0, 'kyoto', 'IN_TRAIN'],
    [86, 8, 0, 'kix', 'IN_BUS'],
    [86, 11, 30, 'bkk', 'FLYING'],
    [86, 18, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  113: [
    [113, 21, 0, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [114, 0, 30, 'lhr', 'FLYING'],
    [114, 9, 0, 'london', 'IN_SUBWAY'],
    [115, 9, 30, 'westminster', 'WALKING'],
    [115, 12, 0, 'towerBridge', 'WALKING'],
    [115, 16, 0, 'london', 'IN_BUS'],
    [116, 9, 0, 'oxford', 'IN_BUS'],
    [116, 17, 0, 'london', 'IN_BUS'],
    [117, 9, 30, 'kingsCross', 'WALKING'],
    [117, 10, 30, 'edinburgh', 'IN_TRAIN'],
    [118, 10, 0, 'edinburghCastle', 'WALKING'],
    [118, 14, 0, 'edinburgh', 'WALKING'],
    [120, 8, 0, 'edi', 'IN_TRAM'],
    [120, 11, 0, 'lhr', 'FLYING'],
    [120, 16, 0, 'bkk', 'FLYING'],
    [121, 12, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  136: [
    [136, 7, 0, 'bkk', 'IN_PASSENGER_VEHICLE'],
    [136, 10, 0, 'icn', 'FLYING'],
    [136, 20, 0, 'sfo', 'FLYING'],
    [136, 16, 0, 'sanFrancisco', 'IN_PASSENGER_VEHICLE'],
    [137, 9, 30, 'sausalito', 'CYCLING'],
    [137, 14, 0, 'sfFerry', 'IN_FERRY'],
    [137, 16, 0, 'sanFrancisco', 'WALKING'],
    [138, 9, 0, 'monterey', 'IN_PASSENGER_VEHICLE'],
    [139, 8, 0, 'losAngeles', 'IN_PASSENGER_VEHICLE'],
    [140, 14, 0, 'santaMonica', 'IN_PASSENGER_VEHICLE'],
    [140, 20, 0, 'losAngeles', 'IN_PASSENGER_VEHICLE'],
    [141, 9, 0, 'lasVegas', 'IN_PASSENGER_VEHICLE'],
    [142, 8, 0, 'grandCanyon', 'IN_PASSENGER_VEHICLE'],
    [143, 11, 0, 'lasVegas', 'IN_PASSENGER_VEHICLE'],
    [144, 8, 0, 'las', 'IN_PASSENGER_VEHICLE'],
    [144, 10, 30, 'jfk', 'FLYING'],
    [144, 19, 30, 'newYork', 'IN_PASSENGER_VEHICLE'],
    [145, 10, 0, 'centralPark', 'WALKING'],
    [145, 14, 0, 'newYork', 'WALKING'],
    [146, 11, 0, 'brooklynBridge', 'IN_PASSENGER_VEHICLE'],
    [146, 16, 0, 'newYork', 'IN_PASSENGER_VEHICLE'],
    [148, 9, 0, 'jfk', 'IN_PASSENGER_VEHICLE'],
    [148, 13, 0, 'icn', 'FLYING'],
    [149, 19, 0, 'bkk', 'FLYING'],
    [150, 0, 30, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  159: [
    [159, 8, 0, 'rayong', 'IN_PASSENGER_VEHICLE'],
    [159, 13, 0, 'maePhim', 'IN_PASSENGER_VEHICLE'],
    [160, 11, 0, 'rayong', 'IN_PASSENGER_VEHICLE'],
    [160, 13, 30, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  163: [
    [163, 7, 0, 'nakhonSawan', 'IN_PASSENGER_VEHICLE'],
    [163, 11, 30, 'chiangMai', 'IN_PASSENGER_VEHICLE'],
    [164, 9, 0, 'doiSuthep', 'MOTORCYCLING'],
    [164, 13, 0, 'chiangMai', 'MOTORCYCLING'],
    [166, 9, 0, 'phitsanulok', 'IN_PASSENGER_VEHICLE'],
    [167, 10, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
  170: [
    [170, 8, 0, 'chumphon', 'IN_PASSENGER_VEHICLE'],
    [171, 9, 0, 'phuket', 'IN_PASSENGER_VEHICLE'],
    [172, 7, 30, 'rassada', 'IN_BUS'],
    [172, 8, 30, 'phiPhi', 'IN_FERRY'],
    [173, 14, 0, 'rassada', 'IN_FERRY'],
    [173, 16, 0, 'phuket', 'IN_BUS'],
    [173, 17, 0, 'phromthep', 'MOTORCYCLING'],
    [173, 19, 30, 'phuket', 'MOTORCYCLING'],
    [174, 9, 0, 'chumphon', 'IN_PASSENGER_VEHICLE'],
    [175, 9, 0, 'home', 'IN_PASSENGER_VEHICLE'],
  ],
};

function record({ stayUntil, go, appear, random }) {
  /** The eyes, the nose, and the mouth of the bear. A recorded way there would cross the face. */
  const draw = (part, type, end = part) => {
    appear(part);
    go(end, type, part);
    appear('home');
  };

  // These four run along the outline of the bear.
  const modes = ['MOTORCYCLING', 'IN_BUS', 'IN_PASSENGER_VEHICLE', 'CYCLING'];
  const workday = (day) => {
    const mode = modes[Math.floor(random() * modes.length)];
    stayUntil(day, 8, 0);
    go('work', mode);
    stayUntil(day, 12, 10);
    go('lunch', 'WALKING');
    stayUntil(day, 13, 0);
    go('work', 'WALKING');
    stayUntil(day, 18, 10);
    if (random() < 0.4) {
      go('gym', mode);
      stayUntil(day, 20, 0);
    }
    go('home', mode);
  };
  /** One of six days off, each a part of the bear or a trip that stays out of it. */
  const dayOff = [
    (day) => {
      stayUntil(day, 6, 30);
      go('home', 'CYCLING', 'outline');
    },
    (day) => {
      stayUntil(day, 6, 30);
      draw('leftEye', 'RUNNING');
      stayUntil(day, 16, 30);
      draw('rightEye', 'RUNNING');
    },
    (day) => {
      stayUntil(day, 9, 0);
      go('cafe', 'CYCLING');
      stayUntil(day, 13, 0);
      go('home', 'CYCLING');
    },
    (day) => {
      stayUntil(day, 6, 30);
      draw('nose', 'RUNNING');
      stayUntil(day, 16, 30);
      draw('mouth', 'WALKING', 'mouthEnd');
    },
    (day) => {
      stayUntil(day, 9, 0);
      go('mrt', 'MOTORCYCLING');
      go('watPho', 'IN_SUBWAY');
      stayUntil(day, 13, 0);
      go('sathorn', 'IN_FERRY');
      stayUntil(day, 17, 0);
      go('home', 'IN_BUS');
    },
    () => {},
  ];

  for (let day = 0; day < DAYS; day++) {
    if (JOURNEYS[day]) {
      for (const [on, hour, minute, to, type] of JOURNEYS[day]) {
        stayUntil(on, hour, minute);
        go(to, type);
        day = on;
      }
    } else if (day % 7 >= 5) {
      dayOff[(Math.floor(day / 7) % 3) * 2 + (day % 7) - 5](day);
    } else {
      workday(day);
    }
  }
  stayUntil(DAYS, 0);
}

export const months = {
  out: 'public/sample/Timeline.json',
  start: '2026-01-05T00:00:00+07:00',
  days: DAYS,
  home: 'home',
  stayMinutes: 60,
  record,
};
