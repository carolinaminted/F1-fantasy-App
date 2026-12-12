import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import type { GlassStyle } from '../../utils/glassPreference.ts';
import { GlassLensSlot } from '../liquid-glass/lazy.tsx';

const OPTIONS: { value: GlassStyle; label: string }[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'frosted', label: 'Frosted' },
  { value: 'open', label: 'Open' },
];

/**
 * Clear/Frosted/Open switch for the desktop rail, under ThemeSwitch and built like it (three radios,
 * the selected one holding the glass lens) so the two read as a pair. When the device asks for reduced transparency, Frosted is forced and the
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
      data-glass-host=""
      title={glassForced ? 'Frosted is on because your device asks for reduced transparency' : undefined}
      className={[
        'relative isolate flex w-full items-center rounded-full p-1 glass-pill',
        glassForced ? 'opacity-60' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      <GlassLensSlot value={value} disabled={glassForced} />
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
            className={`relative flex flex-1 items-center justify-center rounded-full py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors duration-200 [[data-glass-moving]_&]:transition-none disabled:cursor-not-allowed ${
              on ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver' : 'text-highlight-silver hover:text-pure-white'
            }`}
          >
            {on && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
            <span className="relative z-20">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default GlassSwitch;
