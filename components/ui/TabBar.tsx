import React from 'react';
import type { Page } from '../../App.tsx';

export interface TabItem {
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  page: Page;
}

interface TabBarProps {
  items: TabItem[];
  activePage: Page;
  onNavigate: (page: Page) => void;
  /** The WebGL lens (Task 8). It must be the host's first child. */
  lens?: React.ReactNode;
}

/**
 * The floating mobile tab bar. A glass capsule inset from the edges and lifted above the home
 * indicator. The selected tab carries the flat glass-lens highlight; the WebGL lens, when it
 * loads, swells out of that highlight and travels between tabs (the GlassLens contract:
 * data-glass-host, role="tab", a data-glass-highlight span in the selected tab).
 */
export const TabBar: React.FC<TabBarProps> = ({ items, activePage, onNavigate, lens }) => (
  <nav
    role="tablist"
    aria-label="Main"
    data-glass-host=""
    className="absolute inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 isolate grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden"
  >
    {lens}
    {items.map(({ icon: Icon, label, page }) => {
      const active = activePage === page;
      return (
        <button
          key={page}
          type="button"
          role="tab"
          aria-selected={active}
          aria-current={active ? 'page' : undefined}
          onClick={() => onNavigate(page)}
          className={`relative flex h-full flex-col items-center justify-center rounded-full transition-colors duration-200 [[data-glass-moving]_&]:transition-none ${
            active ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver' : 'text-highlight-silver hover:text-pure-white'
          }`}
        >
          {active && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
          <Icon className={`relative z-20 mb-0.5 h-5 w-5 ${active ? 'text-primary-red drop-shadow-[0_0_6px_rgba(218,41,28,0.7)]' : ''}`} />
          <span className="relative z-20 text-[9px] font-bold uppercase tracking-wider">{label}</span>
        </button>
      );
    })}
  </nav>
);

export default TabBar;
