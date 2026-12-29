import React, { Suspense, createContext, useContext } from 'react';
import type { GlassLensProps } from './glass-lens';
import type { GlassLayerProps } from './glass-layer';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { orNothing } from '../../utils/lazyOrNothing.ts';

/**
 * Our only door into the vendored engine. Nothing else may import ./engine, ./glass-lens or
 * ./glass-layer directly: the dynamic import here is what keeps the engine out of the entry
 * chunk (scripts/check-glass-chunk.mjs fails the build check otherwise). Without WebGL2, on
 * admin, or before the chunk arrives, the slots render nothing and the flat glass-lens
 * highlight is the whole look.
 */
// The slots sit outside the app's error boundary (tab bar, sign-in, toasts), and a tab left open
// across a release asks for a chunk that is gone. Without the glass, the flat look is the look.
const Lens = React.lazy(orNothing(() => import('./glass-lens')));
const Layer = React.lazy(orNothing(() => import('./glass-layer')));

const GlassEngineContext = createContext(true);
export const GlassEngineProvider = GlassEngineContext.Provider;

const canGlass = typeof window !== 'undefined' && 'WebGL2RenderingContext' in window;

// The provider covers the shell; the path check covers what renders outside App (the Toast
// lives in ToastProvider, in index.tsx), so admin never loads the engine either way.
const onAdmin = () => window.location.pathname.startsWith('/admin');

export function GlassLensSlot(props: GlassLensProps) {
  const enabled = useContext(GlassEngineContext);
  const { theme } = useTheme();
  if (!enabled || !canGlass || onAdmin()) return null;
  // A lens travels in the label ink it measured before the change, so across a theme flip it
  // drew the new selection in the old theme's ink for the second it takes to settle (GLASS-33).
  // A new lens per theme moves with the page instead.
  return <Suspense fallback={null}><Lens key={theme} {...props} /></Suspense>;
}

export function GlassLayerSlot(props: GlassLayerProps) {
  const enabled = useContext(GlassEngineContext);
  if (!enabled || !canGlass || onAdmin()) return null;
  return <Suspense fallback={null}><Layer {...props} /></Suspense>;
}
