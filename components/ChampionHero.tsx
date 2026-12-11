import React from 'react';
import { Tile, EmptyState } from './ui/index.ts';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import { CheckeredFlagIcon } from './icons/CheckeredFlagIcon.tsx';
import { SeasonPodium, P22AwardCard, usePodiumConfetti } from './league/SeasonPodium.tsx';
import type { PodiumEntry, P22AwardEntry } from '../services/seasonConfig.ts';

interface ChampionHeroProps {
  label: string;
  finalPodium: PodiumEntry[];
  /** Fixed at conclusion; empty when nobody picked a last-place finisher. */
  p22Award: P22AwardEntry[];
  onViewStandings: () => void;
  /** Present once the season is archived, and so in the Hall of Fame. */
  onOpenHallOfFame?: () => void;
  /** True while the sign-in overlay covers the page: the confetti canvas sits above it. */
  holdConfetti?: boolean;
  /** Claims the confetti a real sign-in is owed; a restored session is owed none. */
  takeCelebration: () => boolean;
}

const ChampionHero: React.FC<ChampionHeroProps> = ({ label, finalPodium, p22Award, onViewStandings, onOpenHallOfFame, holdConfetti = false, takeCelebration }) => {
  const champions = finalPodium.filter((p) => p.finalRank === 1);
  const year = label.match(/^\d{4}/)?.[0];
  const stepRef = usePodiumConfetti({ finalPodium, take: takeCelebration, hold: holdConfetti });

  if (champions.length === 0) {
    return (
      <Tile padding="lg">
        <EmptyState icon={CheckeredFlagIcon} title="Season complete"
          description="No races remain on the calendar. See how the championship finished."
          action={
            <button onClick={onViewStandings}
              className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider bg-primary-red text-pure-white">
              View Standings
            </button>
          } />
      </Tile>
    );
  }

  return (
    <Tile glow lens padding="lg" className="relative overflow-hidden">
      <div className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-col items-center text-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">{label} · Final</span>
        <TrophyIcon className="mt-3 h-10 w-10 text-medal-gold" aria-hidden="true" />
        <h2 className="mt-2 text-lg md:text-xl font-black uppercase italic tracking-wide text-pure-white">
          {champions.length > 1 ? 'Co-champions' : 'Champion'}
        </h2>

        <div className="mt-6 flex w-full flex-col items-center">
          <SeasonPodium finalPodium={finalPodium} stepRef={stepRef} />
        </div>

        <P22AwardCard holders={p22Award} label={label} className="mt-6" />

        {year && (
          <p className="mt-5 text-sm text-highlight-silver">The {Number(year) + 1} season is coming.</p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={onViewStandings}
            className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider bg-primary-red text-pure-white">
            View final standings
          </button>
          {onOpenHallOfFame && (
            <button onClick={onOpenHallOfFame}
              className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver">
              Hall of Fame
            </button>
          )}
        </div>
      </div>
    </Tile>
  );
};

export default ChampionHero;
