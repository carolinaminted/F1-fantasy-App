import React, { useEffect, useRef } from 'react';
import { Tile, EmptyState } from './ui/index.ts';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import { CheckeredFlagIcon } from './icons/CheckeredFlagIcon.tsx';
import { SeasonPodium, P22AwardCard } from './league/SeasonPodium.tsx';
import type { PodiumEntry, P22AwardEntry } from '../services/seasonConfig.ts';

/** One burst per podium step, champion first; canvas colours, so raw hex is fine here. */
const BURSTS = [
  { place: 1, delay: 0,   particleCount: 140, spread: 100, colors: ['#FACC15', '#DA291C', '#FFFFFF'] },
  { place: 2, delay: 450, particleCount: 80,  spread: 80,  colors: ['#D1D5DB', '#FFFFFF'] },
  { place: 3, delay: 900, particleCount: 70,  spread: 75,  colors: ['#FB923C', '#FFFFFF'] },
] as const;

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
}

const ChampionHero: React.FC<ChampionHeroProps> = ({ label, finalPodium, p22Award, onViewStandings, onOpenHallOfFame, holdConfetti = false }) => {
  const champions = finalPodium.filter((p) => p.finalRank === 1);
  const stepRefs = useRef<Partial<Record<number, HTMLDivElement | null>>>({});
  // A stable key, so a fresh config snapshot mid-celebration cannot cancel the later bursts.
  const filledSteps = [1, 2, 3].filter((place) => finalPodium.some((p) => p.finalRank === place)).join(',');
  const year = label.match(/^\d{4}/)?.[0];

  // A celebration, not a notification: once per browser session per season, and never for
  // anyone who has asked for reduced motion.
  useEffect(() => {
    if (champions.length === 0 || holdConfetti) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const key = `lol_champion_confetti_${label}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* storage unavailable: celebrate anyway */ }
    const timers: number[] = [];
    import('canvas-confetti').then(({ default: confetti }) => {
      // Each burst comes from the top of its own pedestal. An empty step (no P3 in a two-member
      // league, P2 under a tie for first) gets no burst.
      for (const { place, delay, ...burst } of BURSTS) {
        if (!filledSteps.split(',').includes(String(place))) continue;
        timers.push(window.setTimeout(() => {
          const rect = stepRefs.current[place]?.getBoundingClientRect();
          const origin = rect
            ? { x: (rect.left + rect.width / 2) / window.innerWidth, y: rect.top / window.innerHeight }
            : { x: 0.5, y: 0.4 };
          confetti({ ...burst, colors: [...burst.colors], origin, zIndex: 10000 });
        }, delay));
      }
    }).catch(() => { /* confetti is a nicety, not a requirement */ });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [label, champions.length, holdConfetti, filledSteps]);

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
    <Tile glow padding="lg" className="relative overflow-hidden">
      <div className="absolute inset-0 bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-col items-center text-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">{label} · Final</span>
        <TrophyIcon className="mt-3 h-10 w-10 text-medal-gold" aria-hidden="true" />
        <h2 className="mt-2 text-lg md:text-xl font-black uppercase italic tracking-wide text-pure-white">
          {champions.length > 1 ? 'Co-champions' : 'Champion'}
        </h2>

        <div className="mt-6 flex w-full flex-col items-center">
          <SeasonPodium finalPodium={finalPodium} stepRef={(place, el) => { stepRefs.current[place] = el; }} />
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
