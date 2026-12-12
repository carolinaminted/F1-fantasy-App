import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { GlassLensSlot } from '../liquid-glass/lazy.tsx';
import { SunIcon } from '../icons/SunIcon.tsx';
import { MoonIcon } from '../icons/MoonIcon.tsx';

/**
 * Persistent light/dark switch for the desktop rail. Two radios on a glass track; the selected
 * side holds the glass lens, which swells and travels when you switch (GlassLens contract).
 */
export const ThemeSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, setMode } = useTheme();
  const options = [
    { value: 'light' as const, label: 'Light mode', Icon: SunIcon },
    { value: 'dark' as const, label: 'Dark mode', Icon: MoonIcon },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      data-glass-host=""
      className={`relative isolate flex w-full items-center rounded-full p-1 glass-pill ${className}`}
    >
      <GlassLensSlot value={theme} />
      {options.map(({ value, label, Icon }) => {
        const on = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            onClick={() => setMode(value)}
            className={`relative flex flex-1 items-center justify-center rounded-full py-1.5 transition-colors duration-200 [[data-glass-moving]_&]:transition-none ${
              on ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver' : 'text-highlight-silver hover:text-pure-white'
            }`}
          >
            {on && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
            <Icon className="relative z-20 h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
};

export default ThemeSwitch;
