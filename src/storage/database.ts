import Dexie, { type EntityTable } from 'dexie';
import type { Activity, Dataset, PathBlock, Visit } from '@/domain/types';

export type PlaceLabel = { placeKey: string; label: string };

export class JourneyDatabase extends Dexie {
  datasets!: EntityTable<Dataset, 'id'>;
  visits!: EntityTable<Visit, 'id'>;
  activities!: EntityTable<Activity, 'id'>;
  pathBlocks!: EntityTable<PathBlock, 'id'>;
  placeLabels!: EntityTable<PlaceLabel, 'placeKey'>;

  constructor(name = 'mindsjourney') {
    super(name);
    this.version(1).stores({
      datasets: 'id, importedAt',
      visits: 'id, start, placeKey, *datasetIds',
      activities: 'id, start, *datasetIds',
      pathBlocks: 'id, start, *datasetIds',
      placeLabels: 'placeKey',
    });
  }
}

export const database = new JourneyDatabase();
