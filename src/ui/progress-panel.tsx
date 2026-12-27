import { ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { Progress as ProgressBar } from '@/components/ui/progress';
import { copy } from '@/copy';
import { startPacks, usePackStore } from '@/globe/pack-store';
import { requestProgress, showProgress, useViewStore } from '@/view/store';
import type { CountryProgress } from '@/view/measure-progress';
import { formatCount, formatDate } from './format';
import { PackDownloads } from './pack-status';
import { PagedList } from './paged-list';

const totalOf = ({ visited, missing }: CountryProgress) => visited.length + missing.length;

function Share({ visited, total }: { visited: number; total: number }) {
  return (
    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
      <span className="text-sm font-medium text-foreground">{formatCount(visited)}</span> /{' '}
      {formatCount(total)}
    </span>
  );
}

/** The text next to a bar says the same, so a screen reader can leave the bar out. */
const Bar = ({ visited, total }: { visited: number; total: number }) => (
  <ProgressBar
    aria-hidden
    value={total > 0 ? (visited / total) * 100 : 0}
    className="[&>*]:bg-ring"
  />
);

function World({ countryNames }: { countryNames: ReadonlyMap<string, string> }) {
  const progress = useViewStore((state) => state.progress);
  if (!progress) return null;
  const { continents, countries } = progress;
  const total = continents.reduce((sum, continent) => sum + continent.total, 0);
  return (
    <>
      <section>
        <p className="flex items-baseline gap-x-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatCount(countries.length)}
          </span>
          <span className="text-muted-foreground">
            {copy.progress.ofCountries(formatCount(total))}
          </span>
        </p>
      </section>
      <section>
        <h3 className="mb-1 font-medium">{copy.progress.countries}</h3>
        {countries.length === 0 && (
          <p className="text-muted-foreground">{copy.progress.noCountries}</p>
        )}
        <PagedList items={countries} keyOf={({ code }) => code}>
          {(country) => (
            <button
              type="button"
              className="row-button flex items-center gap-2"
              onClick={() => showProgress(country.code)}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate">{countryNames.get(country.code) ?? country.code}</span>
                  <Share visited={country.visited.length} total={totalOf(country)} />
                </span>
                <Bar visited={country.visited.length} total={totalOf(country)} />
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}
        </PagedList>
      </section>
      <section>
        <h3 className="font-medium">{copy.progress.continents}</h3>
        <ul className="mt-3 flex flex-col gap-2.5">
          {continents.map((continent) => (
            <li key={continent.name} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                {continent.name}
                <Share {...continent} />
              </span>
              <Bar {...continent} />
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">{copy.progress.hint}</p>
    </>
  );
}

function Country({ country }: { country: CountryProgress }) {
  const { visited, missing, kind } = country;
  const total = totalOf(country);
  return (
    <>
      <section>
        <p className="mb-3 flex items-baseline gap-x-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {copy.map.percent(total > 0 ? Math.round((visited.length / total) * 100) : 0)}
          </span>
          <span className="text-muted-foreground">
            {copy.progress.ofRegions[kind](formatCount(visited.length), formatCount(total))}
          </span>
        </p>
        <Bar visited={visited.length} total={total} />
      </section>
      {visited.length > 0 && (
        <section>
          <h3 className="mb-1 font-medium">{copy.progress.visited}</h3>
          <PagedList items={visited} keyOf={({ name }) => name}>
            {({ name, visits, firstDay }) => (
              <div className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate">{name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {copy.records.firstVisit(formatDate(firstDay))}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {copy.place.visits(visits)}
                </span>
              </div>
            )}
          </PagedList>
        </section>
      )}
      {missing.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-medium">
            {copy.progress.missing(formatCount(missing.length))}
          </h3>
          <ul className="flex flex-wrap gap-1 text-xs text-muted-foreground">
            {missing.map((name) => (
              <li key={name} className="rounded-md bg-white/5 px-1.5 py-1">
                {name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Which countries and regions of the world have a visit in the whole timeline. */
export function ProgressPanel({
  country,
  countryNames,
}: {
  /** Shows the regions of one country instead of the world. */
  country: CountryProgress | undefined;
  countryNames: ReadonlyMap<string, string>;
}) {
  const hasProgress = useViewStore((state) => state.progress !== null);
  const attempt = usePackStore((state) => state.attempts.regions);
  const isDownloading = usePackStore((state) => state.downloads.regions !== undefined);
  // The regions come in one file for the whole world. One country alone would tell the web host
  // where the user was.
  useEffect(() => {
    if (!hasProgress) return startPacks('regions', async (pack) => requestProgress(pack));
  }, [hasProgress, attempt]);

  return (
    <div className="flex flex-col gap-5 text-sm">
      <PackDownloads groups={['regions']} itemClassName="rounded-lg bg-white/4" />
      {!hasProgress && !isDownloading && (
        <p role="status" className="text-muted-foreground">
          {copy.loading}
        </p>
      )}
      {country ? <Country country={country} /> : <World countryNames={countryNames} />}
    </div>
  );
}
