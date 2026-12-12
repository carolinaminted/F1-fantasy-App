import React, { useCallback, useEffect, useRef } from 'react';
import { MEDAL_TEXT, NUMERIC } from '../ui/index.ts';
import { TrashIcon } from '../icons/TrashIcon.tsx';
import type { PodiumEntry, P22AwardEntry } from '../../services/seasonConfig.ts';
import { celebrate } from '../../services/championCelebration.ts';

/** One burst per podium step, champion first; canvas colours, so raw hex is fine here. */
const BURSTS = [
  { place: 1, delay: 0,   particleCount: 140, spread: 100, colors: ['#FACC15', '#DA291C', '#FFFFFF'] },
  { place: 2, delay: 450, particleCount: 80,  spread: 80,  colors: ['#D1D5DB', '#FFFFFF'] },
  { place: 3, delay: 900, particleCount: 70,  spread: 75,  colors: ['#FB923C', '#FFFFFF'] },
] as const;

/**
 * Confetti from the top of each filled podium step. A celebration, not a notification: only when
 * `take` grants it, and never for anyone who has asked for reduced motion. Returns the `stepRef`
 * to hand to `SeasonPodium`; `enabled` false (or `hold`) fires nothing. `take` must be stable.
 */
export const usePodiumConfetti = ({ finalPodium, take, enabled = true, hold = false }: {
  finalPodium: PodiumEntry[];
  /** Claims the celebration: true at most once per whatever the caller counts by. */
  take: () => boolean;
  enabled?: boolean;
  hold?: boolean;
}) => {
  const stepRefs = useRef<Partial<Record<number, HTMLDivElement | null>>>({});
  // A stable key, so a fresh config snapshot mid-celebration cannot cancel the later bursts.
  const filledSteps = [1, 2, 3].filter((place) => finalPodium.some((p) => p.finalRank === place)).join(',');
  const hasChampion = filledSteps.split(',').includes('1');

  useEffect(() => {
    if (!enabled || !hasChampion || hold) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const steps = filledSteps.split(',');
    return celebrate({
      load: () => import('canvas-confetti').then((m) => m.default),
      take,
      // Each burst comes from the top of its own pedestal. An empty step (no P3 in a two-member
      // league, P2 under a tie for first) gets no burst.
      bursts: BURSTS.filter(({ place }) => steps.includes(String(place))).map(({ place, delay, ...burst }) => ({
        delay,
        fire: (confetti) => {
          const rect = stepRefs.current[place]?.getBoundingClientRect();
          const origin = rect
            ? { x: (rect.left + rect.width / 2) / window.innerWidth, y: rect.top / window.innerHeight }
            : { x: 0.5, y: 0.4 };
          confetti({ ...burst, colors: [...burst.colors], origin, zIndex: 10000 });
        },
      })),
    });
  }, [enabled, hasChampion, hold, filledSteps, take]);

  return useCallback((place: number, el: HTMLDivElement | null) => { stepRefs.current[place] = el; }, []);
};

/** Pedestal heights, in real podium order: P2 left, P1 centre and tallest, P3 right. */
const STEPS = [
  { place: 2, height: 'h-16 md:h-20' },
  { place: 1, height: 'h-24 md:h-28' },
  { place: 3, height: 'h-12 md:h-14' },
] as const;

/** One line per season, chosen by the label so it is stable all off-season and changes each year. */
const ROASTS = [
  'Backed the backmarker, weekend after weekend.',
  'Strategy call of the season: follow the car at the back.',
  'The pit wall is still running the numbers.',
  'Somebody had to keep the tail-enders company.',
  'A true connoisseur of the view from the back of the grid.',
  'Team radio, every Sunday: "We are checking."',
  'Proof that every car on the grid needs a fan.',
  'Box, box. No, stay out. Actually, box.',
  'The gravel trap\'s most loyal customer.',
  'Consistency is a skill. Just not this kind.',
  'Picked a lane: the slow one.',
  'When the lights went out, so did the hopes.',
] as const;

const roastFor = (label: string) => ROASTS[[...label].reduce((n, c) => n + c.charCodeAt(0), 0) % ROASTS.length];

/**
 * A season's final podium. Co-champions share the P1 step; an empty step (no P3 in a two-member
 * league, P2 under a tie for first) shows a dash. `stepRef` lets the champion hero aim its confetti.
 */
export const SeasonPodium: React.FC<{
  finalPodium: PodiumEntry[];
  stepRef?: (place: number, el: HTMLDivElement | null) => void;
}> = ({ finalPodium, stepRef }) => (
  <>
    <div className="grid w-full max-w-lg grid-cols-[1fr_1.3fr_1fr] items-end gap-2 md:gap-3" role="list" aria-label="Final podium">
      {STEPS.map(({ place, height }) => {
        const holders = finalPodium.filter((p) => p.finalRank === place);
        return (
          <div key={place} role="listitem" className="flex min-w-0 flex-col items-center">
            <div className="mb-2 w-full space-y-0.5 px-1">
              {holders.length === 0 ? (
                <p className="text-sm font-bold text-highlight-silver" aria-label={`P${place} not awarded`}>—</p>
              ) : holders.map((h) => (
                <div key={h.uid}>
                  <p className={`break-words font-black uppercase italic leading-tight ${place === 1
                    ? 'text-lg md:text-2xl text-medal-gold' : 'text-xs md:text-sm text-pure-white'}`}>
                    {h.displayName}
                  </p>
                  <p className={`text-[11px] md:text-xs font-bold text-highlight-silver ${NUMERIC}`}>{h.totalPoints} pts</p>
                </div>
              ))}
            </div>
            <div ref={stepRef ? (el) => stepRef(place, el) : undefined}
              className={`flex w-full ${height} items-start justify-center glass rounded-t-2xl pt-2`}
              style={{ borderBottomWidth: 0, borderColor: place === 1 ? 'color-mix(in srgb, var(--color-medal-gold) 40%, transparent)' : undefined }}>
              <span className={`text-xl md:text-2xl font-black italic ${MEDAL_TEXT[place]} ${NUMERIC}`}>P{place}</span>
            </div>
          </div>
        );
      })}
    </div>
    <div className="w-full max-w-lg border-t border-pure-white/15" aria-hidden="true" />
  </>
);

/** The P22 Award, a mock trophy for picking the last-place finisher most often. Parody, so no glow and no motion. */
export const P22AwardCard: React.FC<{ holders: P22AwardEntry[]; label: string; className?: string }> = ({ holders, label, className = '' }) => (
  <div className={`w-full max-w-lg glass rounded-3xl p-4 text-left ${className}`}
    style={{ borderStyle: 'dashed', borderColor: 'color-mix(in srgb, var(--color-pure-white) 20%, transparent)' }}>
    <div className="flex items-start gap-3">
      <div className="-rotate-12 flex h-11 w-11 shrink-0 items-center justify-center rounded-full glass-pill" aria-hidden="true">
        <TrashIcon className="h-5 w-5 text-highlight-silver" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">The P22 Award · Wooden spoon</p>
        {holders.length === 0 ? (
          <p className="mt-1 text-sm font-bold text-pure-white">Unclaimed. Nobody backed the backmarker.</p>
        ) : (
          <>
            {holders.map((h) => (
              <p key={h.uid} className="mt-1 break-words text-lg md:text-xl font-black uppercase italic leading-tight text-pure-white">
                {h.displayName}
              </p>
            ))}
            <p className="mt-1 text-xs text-highlight-silver">
              {holders.length > 1 ? 'Each picked' : 'Picked'} the last-place finisher{' '}
              <span className={`font-bold text-ghost-white ${NUMERIC}`}>{holders[0].p22Count}</span>{' '}
              {holders[0].p22Count === 1 ? 'time' : 'times'}.
            </p>
            <p className="mt-2 text-sm italic text-ghost-white">“{roastFor(label)}”</p>
          </>
        )}
      </div>
    </div>
  </div>
);
