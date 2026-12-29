import type { ComponentType } from 'react';

/**
 * A loader for React.lazy whose failure renders nothing. A rejected import is rethrown by React
 * during render, and outside an error boundary that empties the whole page. Only for components
 * the screen works without: a missing chunk here is silent.
 */
export const orNothing = <P>(load: () => Promise<{ default: ComponentType<P> }>) =>
  (): Promise<{ default: ComponentType<P> }> => load().catch(() => ({ default: () => null }));
