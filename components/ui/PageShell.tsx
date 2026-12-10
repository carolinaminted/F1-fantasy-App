import React, { createContext, useContext } from 'react';

// Read by the lens gate, Banner and Skeleton, so a converted page says it is v2 in one place.
const GlassV2Context = createContext(false);
export const useGlassV2 = (): boolean => useContext(GlassV2Context);

interface PageShellProps {
  children: React.ReactNode;
  /**
   * `locked` reproduces the old `isLockedLayout` behaviour from App.tsx: the page fills the
   * viewport and scrolling happens inside child containers (DataTable) rather than on the page.
   */
  locked?: boolean;
  /** The page is converted to glass v2 (docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md). */
  glassV2?: boolean;
  className?: string;
}

export const PageShell: React.FC<PageShellProps> = ({ children, locked, glassV2, className = '' }) => (
  <div
    data-glass-v2={glassV2 ? '' : undefined}
    className={[
      'w-full max-w-7xl mx-auto px-4 md:px-6',
      locked ? 'flex flex-col h-full min-h-0 overflow-hidden' : 'pb-24',
      className,
    ].filter(Boolean).join(' ')}
  >
    {/* Only a v2 page provides the context, so a plain PageShell nested in one inherits it, as the CSS scope does. */}
    {glassV2 ? <GlassV2Context.Provider value>{children}</GlassV2Context.Provider> : children}
  </div>
);
