import { localDay } from '@/domain/time';
import type { Visit } from '@/domain/types';
import type { RegionKind, RegionMap } from '@/places/region-lookup';

export type RegionProgress = { name: string; visits: number; firstDay: number };

export type CountryProgress = {
  code: string;
  kind: RegionKind;
  visits: number;
  firstDay: number;
  /** Regions with a visit, in the order of the first one. */
  visited: RegionProgress[];
  /** The names of the others, in alphabetical order. */
  missing: string[];
};

/** How much of the world has a visit in the whole timeline. */
export type Progress = {
  /** Continents with the most visited countries first. */
  continents: { name: string; visited: number; total: number }[];
  /** Countries with a visit, those with the most visited regions first. */
  countries: CountryProgress[];
};

/** Only visits count. Nobody has seen a province just because a train went through it. */
export function measureProgress(allVisits: Visit[], map: RegionMap): Progress {
  type Draft = { visits: number; firstDay: number; regions: Map<number, RegionProgress> };
  const drafts = new Map<string, Draft>();
  const namesOf = new Map(map.countries.map(({ code, regionNames }) => [code, regionNames]));
  /** Many visits are at the same places. */
  const regionOf = new Map<string, number | null>();
  const visits = allVisits.filter(({ level }) => level === 0).sort((a, b) => a.start - b.start);
  for (const { countryCode, placeKey, at, start, utcOffsetMinutes } of visits) {
    if (!countryCode) continue;
    const day = localDay(start, utcOffsetMinutes);
    const draft = drafts.get(countryCode) ?? { visits: 0, firstDay: day, regions: new Map() };
    drafts.set(countryCode, draft);
    draft.visits++;
    if (!regionOf.has(placeKey)) regionOf.set(placeKey, map.regionAt(countryCode, at));
    const index = regionOf.get(placeKey)!;
    if (index === null) continue;
    const name = namesOf.get(countryCode)![index];
    const region = draft.regions.get(index) ?? { name, visits: 0, firstDay: day };
    region.visits++;
    draft.regions.set(index, region);
  }

  const continents = new Map<string, { name: string; visited: number; total: number }>();
  const countries: CountryProgress[] = [];
  for (const { code, continent, kind, regionNames } of map.countries) {
    const total = continents.get(continent) ?? { name: continent, visited: 0, total: 0 };
    continents.set(continent, total);
    total.total++;
    const draft = drafts.get(code);
    if (!draft) continue;
    total.visited++;
    countries.push({
      code,
      kind,
      visits: draft.visits,
      firstDay: draft.firstDay,
      visited: [...draft.regions.values()],
      missing: regionNames
        .filter((_, i) => !draft.regions.has(i))
        .sort((a, b) => a.localeCompare(b, 'en')),
    });
  }
  return {
    continents: [...continents.values()].sort(
      (a, b) => b.visited - a.visited || a.name.localeCompare(b.name, 'en'),
    ),
    countries: countries.sort((a, b) => b.visited.length - a.visited.length || b.visits - a.visits),
  };
}
