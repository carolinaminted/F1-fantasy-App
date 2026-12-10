import React from 'react';
import { F1CarIcon } from './icons/F1CarIcon.tsx';
import { GarageIcon } from './icons/GarageIcon.tsx';
import { TrackIcon } from './icons/TrackIcon.tsx';
import { LightField } from './ui/LightField.tsx';
import { CATEGORY_THEME, type Category } from './ui/tokens.ts';

export type TransitionVariant = 1 | 2 | 3;

const VARIANTS: Record<TransitionVariant, {
  category: Category;
  Icon: React.FC<React.SVGProps<SVGSVGElement>>;
  title: string;
  caption: string;
}> = {
  1: { category: 'gp', Icon: F1CarIcon, title: 'Initiating Race Comms...', caption: 'Syncing telemetry data with league server' },
  2: { category: 'sprint', Icon: GarageIcon, title: 'Box. Box. Box.', caption: 'Fitting Soft Tyres for the final stint' },
  3: { category: 'fl', Icon: TrackIcon, title: 'Push. Push. P1 in sight...', caption: 'Overtake mode engaged. Time to hunt them down!' },
};

/** The full-page cover a fresh sign-in plays for 2.2 seconds before Home. */
export const LoginTransition: React.FC<{ variant: TransitionVariant }> = ({ variant }) => {
  const { category, Icon, title, caption } = VARIANTS[variant];
  const color = CATEGORY_THEME[category].css;
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 animate-fade-in">
      {/* Its own field, not the app's: the cover has to hide Home until the intro is due, and
          while it fades in the card's backdrop-filter only sees what is inside this element. */}
      <LightField />
      <div className="relative flex w-full max-w-md flex-col items-center rounded-3xl glass px-6 py-10 text-center md:px-10 md:py-12">
        <div
          className="mb-8 rounded-full glass-pill p-8 md:p-10"
          style={{ boxShadow: `inset 0 1px 0 var(--g-spec), 0 0 90px color-mix(in srgb, ${color} 35%, transparent)` }}
        >
          <Icon aria-hidden="true" className="h-24 w-24 animate-pulse md:h-28 md:w-28" style={{ color }} />
        </div>
        <h2 className="mb-5 text-3xl font-black uppercase italic tracking-tighter text-pure-white animate-peek-up md:text-4xl">
          {title}
        </h2>
        <div className="h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-pure-white/10">
          <div className="h-full rounded-full animate-progress-fill" style={{ backgroundColor: color }} />
        </div>
        <p className="mt-6 font-mono text-xs uppercase tracking-[0.3em] text-highlight-silver">{caption}</p>
      </div>
    </div>
  );
};

export default LoginTransition;
