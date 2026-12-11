import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import type { GlassStyle } from '../../utils/glassPreference.ts';
import { SegmentedControl, type Segment } from '../ui/SegmentedControl.tsx';
import { SectionHeader } from '../ui/SectionHeader.tsx';
import { Tile } from '../ui/Tile.tsx';
import { SunIcon } from '../icons/SunIcon.tsx';
import { MoonIcon } from '../icons/MoonIcon.tsx';

const THEMES: Segment<'dark' | 'light'>[] = [
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'light', label: 'Light', icon: SunIcon },
];
const GLASSES: Segment<GlassStyle>[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'frosted', label: 'Frosted' },
  { value: 'open', label: 'Open' },
];

export const AppearanceSettings: React.FC = () => {
  const { theme, setMode, glassChoice, glassForced, setGlass } = useTheme();
  return (
    <div>
      <SectionHeader title="Appearance" subtitle="Saved on this device" />
      <Tile padding="md" className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Theme</p>
          <SegmentedControl segments={THEMES} value={theme} onChange={setMode} fullWidth />
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Glass</p>
          <div className={glassForced ? 'pointer-events-none opacity-60' : ''} aria-disabled={glassForced || undefined}>
            <SegmentedControl segments={GLASSES} value={glassForced ? 'frosted' : glassChoice} onChange={setGlass} fullWidth />
          </div>
          <p className="text-xs text-highlight-silver">
            {glassForced
              ? 'Your device asks for reduced transparency, so Frosted is on.'
              : 'Clear lets the light show through. Frosted is calmer to read. Open drops the tiles.'}
          </p>
        </div>
      </Tile>
    </div>
  );
};

export default AppearanceSettings;
