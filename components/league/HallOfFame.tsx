import React, { useCallback, useEffect, useState } from 'react';
import { Tile, EmptyState, SectionHeader } from '../ui/index.ts';
import { ListSkeleton } from '../LoadingSkeleton.tsx';
import { TrophyIcon } from '../icons/TrophyIcon.tsx';
import { BackIcon } from '../icons/BackIcon.tsx';
import { RaceChart } from '../standings/RaceChart.tsx';
import { SeasonPodium, P22AwardCard, usePodiumConfetti } from './SeasonPodium.tsx';
import { getSeasonArchives, getArchivedStandings, type SeasonArchiveSummary } from '../../services/firestoreService.ts';
import { deriveP22Award, type P22AwardEntry } from '../../services/seasonConfig.ts';
import { takeOncePerTab } from '../../services/championCelebration.ts';
import type { User } from '../../types.ts';

const SECONDARY_BUTTON =
  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white';

const LoadError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <Tile padding="lg">
    <EmptyState icon={TrophyIcon} title="Couldn't load the Hall of Fame"
      description="Check your connection and try again."
      action={<button onClick={onRetry} className={SECONDARY_BUTTON}>Retry</button>} />
  </Tile>
);

/** Fetch with loading, failure and retry, the same shape for every read on this page. */
const useLoad = <T,>(fetcher: () => Promise<T>, tag: string) => {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    setData(null);
    fetcher().then(setData).catch((error) => {
      console.error(`[HallOfFame] ${tag}`, error);
      setFailed(true);
    });
  }, [fetcher, tag]);
  useEffect(load, [load]);
  return { data, failed, retry: load };
};

/**
 * The season's P22 Award. Archives written before the root carried `p22Award` derive it from the
 * standings copies; `standings` is passed when the caller already has them.
 */
const useP22Award = (season: SeasonArchiveSummary, standings?: User[] | null): P22AwardEntry[] | null => {
  const [derived, setDerived] = useState<P22AwardEntry[] | null>(null);
  const needsDerive = season.p22Award === null && standings === undefined;
  useEffect(() => {
    if (!needsDerive) return;
    let live = true;
    getArchivedStandings(season.seasonId)
      .then((rows) => { if (live) setDerived(deriveP22Award(rows)); })
      .catch((error) => console.error('[HallOfFame] p22 fallback', error));
    return () => { live = false; };
  }, [needsDerive, season.seasonId]);
  if (season.p22Award !== null) return season.p22Award;
  if (standings) return deriveP22Award(standings);
  return derived;
};

const P22Placeholder: React.FC = () => (
  <div className="mt-6 h-28 w-full max-w-lg animate-pulse rounded-xl border border-dashed border-pure-white/10" aria-hidden="true" />
);

/** Podium above the P22 Award, as in the champion hero. `celebrate` fires the podium confetti. */
const SeasonHonours: React.FC<{ season: SeasonArchiveSummary; standings?: User[] | null; celebrate?: boolean }> = ({ season, standings, celebrate = false }) => {
  const p22Award = useP22Award(season, standings);
  // Its own key, so the hero's celebration on Home does not use up the Hall's.
  const takeCelebration = useCallback(() => takeOncePerTab(`lol_hall_confetti_${season.seasonId}`), [season.seasonId]);
  const stepRef = usePodiumConfetti({ finalPodium: season.finalPodium, take: takeCelebration, enabled: celebrate });
  return (
    <div className="flex flex-col items-center text-center">
      <SeasonPodium finalPodium={season.finalPodium} stepRef={stepRef} />
      {p22Award ? <P22AwardCard holders={p22Award} label={season.label} className="mt-6" /> : <P22Placeholder />}
    </div>
  );
};

const SeasonList: React.FC<{ seasons: SeasonArchiveSummary[]; onSelectSeason: (id: string) => void }> = ({ seasons, onSelectSeason }) => {
  if (seasons.length === 0) {
    return (
      <Tile padding="lg">
        <EmptyState icon={TrophyIcon} title="No seasons archived yet"
          description="The first champion is crowned when the 2026 season closes." />
      </Tile>
    );
  }
  return (
    <ul className="space-y-6">
      {seasons.map((s, i) => (
        <li key={s.seasonId}>
          <SectionHeader title={s.label} icon={TrophyIcon}
            action={<button onClick={() => onSelectSeason(s.seasonId)} className={SECONDARY_BUTTON}>Final standings</button>} />
          <Tile padding="lg" className="relative overflow-hidden">
            <div className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
            <div className="relative"><SeasonHonours season={s} celebrate={i === 0} /></div>
          </Tile>
        </li>
      ))}
    </ul>
  );
};

const SeasonDetail: React.FC<{ season: SeasonArchiveSummary; onBack: () => void }> = ({ season, onBack }) => {
  const fetchStandings = useCallback(() => getArchivedStandings(season.seasonId), [season.seasonId]);
  const { data: standings, failed, retry } = useLoad(fetchStandings, 'standings');
  return (
    <div>
      <button onClick={onBack} className={`mb-4 ${SECONDARY_BUTTON}`}>
        <BackIcon className="h-4 w-4" aria-hidden="true" />
        All seasons
      </button>
      <SectionHeader title={season.label} icon={TrophyIcon} />
      <Tile padding="lg" className="relative overflow-hidden">
        <div className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
        <div className="relative"><SeasonHonours season={season} standings={standings} celebrate /></div>
      </Tile>
      <h3 className="mt-8 text-lg md:text-xl font-black uppercase italic tracking-wide text-pure-white">Final standings</h3>
      {failed && <div className="mt-3"><LoadError onRetry={retry} /></div>}
      {!failed && !standings && <div className="mt-3"><ListSkeleton rows={6} height="h-10" /></div>}
      {standings && standings.length === 0 && (
        <Tile padding="lg" className="mt-3"><EmptyState icon={TrophyIcon} title="No standings in this archive" /></Tile>
      )}
      {/* Read-only: no profile modal from archived rows, which would show live data. */}
      {standings && standings.length > 0 && (
        <RaceChart users={standings} currentUser={null} hasMore={false} onFetchMore={() => {}} isPaging={false} />
      )}
    </div>
  );
};

/** Every archived season's podium and P22 Award, newest first; `seasonId` opens one season's detail. */
export const HallOfFame: React.FC<{ seasonId: string | null; onSelectSeason: (id: string | null) => void }> = ({ seasonId, onSelectSeason }) => {
  const { data: seasons, failed, retry } = useLoad(getSeasonArchives, 'season list');
  if (failed) return <LoadError onRetry={retry} />;
  if (!seasons) return <ListSkeleton rows={2} height="h-64" />;
  const selected = seasonId ? seasons.find((s) => s.seasonId === seasonId) : undefined;
  if (seasonId && !selected) {
    return (
      <Tile padding="lg">
        <EmptyState icon={TrophyIcon} title="Season not found" description={`No archived season ${seasonId}.`}
          action={<button onClick={() => onSelectSeason(null)} className={SECONDARY_BUTTON}>All seasons</button>} />
      </Tile>
    );
  }
  return selected
    ? <SeasonDetail season={selected} onBack={() => onSelectSeason(null)} />
    : <SeasonList seasons={seasons} onSelectSeason={onSelectSeason} />;
};
