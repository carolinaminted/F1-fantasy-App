import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import type { GlassStyle } from '../../utils/glassPreference.ts';

const OPTIONS: { value: GlassStyle; label: string }[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'frosted', label: 'Frosted' },
];

/**
 * Clear/Frosted switch for the desktop rail, under ThemeSwitch and laid out like it so the two
 * read as a pair. When the device asks for reduced transparency, Frosted is forced and the
 * switch shows that without letting it be changed (Profile → Appearance explains why).
 */
export const GlassSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { glassChoice, glassForced, setGlass } = useTheme();
  const value = glassForced ? 'frosted' : glassChoice;

  return (
    <div
      role="radiogroup"
      aria-label="Glass"
      aria-disabled={glassForced || undefined}
      title={glassForced ? 'Frosted is on because your device asks for reduced transparency' : undefined}
      className={[
        'relative flex w-full items-center rounded-full p-1 glass-pill',
        glassForced ? 'opacity-60' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      <span
        aria-hidden="true"
        className={[
          'pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full glass-lens',
          'transition-transform duration-300 ease-out will-change-transform',
          value === 'frosted' ? 'translate-x-full' : 'translate-x-0',
        ].join(' ')}
      />
      {OPTIONS.map(option => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={glassForced}
            onClick={() => setGlass(option.value)}
            className={`relative z-10 flex flex-1 items-center justify-center py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors duration-200 disabled:cursor-not-allowed ${
              on ? 'text-pure-white' : 'text-highlight-silver hover:text-pure-white'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};

export default GlassSwitch;
