import React, { useEffect, useState } from 'react';
import { Tile } from '../ui/index.ts';
import { TrophyIcon } from '../icons/TrophyIcon.tsx';
import { getSeasonArchives } from '../../services/firestoreService.ts';

const FALLBACK = "Every season's podium and P22 Award.";

/** The League page's way into the Hall of Fame, naming the reigning champion once there is one. */
export const HallOfFameTile: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getSeasonArchives()
      .then(([newest]) => {
        if (!live) return;
        const champions = newest?.finalPodium.filter((p) => p.finalRank === 1) ?? [];
        setLine(champions.length === 0
          ? 'The first champion is crowned when the 2026 season closes.'
          : `${newest.label} ${champions.length > 1 ? 'co-champions' : 'champion'}: ${champions.map((c) => c.displayName).join(' & ')}`);
      })
      .catch((error) => {
        console.error('[HallOfFame] tile', error);
        if (live) setLine(FALLBACK);
      });
    return () => { live = false; };
  }, []);

  return (
    <Tile padding="md" className="mb-6 relative overflow-hidden">
      <div className="absolute inset-0 bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
        <TrophyIcon className="h-10 w-10 shrink-0 text-medal-gold" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-black uppercase italic tracking-wide text-pure-white">Hall of Fame</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-highlight-silver min-h-[1.25rem]">{line ?? ''}</p>
        </div>
        <button onClick={onOpen}
          className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver shrink-0">
          Open
        </button>
      </div>
    </Tile>
  );
};
