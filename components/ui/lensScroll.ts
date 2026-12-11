// Kept apart from Tile.tsx so node --test can drive it with a fake document and fake timers.

export const LENS_SCROLL_IDLE_MS = 150;

interface ScrollFlagDeps<T> {
  doc: {
    documentElement: { setAttribute(name: string, value: string): void; removeAttribute(name: string): void };
    addEventListener(type: 'scroll', fn: () => void, options: { capture: boolean; passive: boolean }): void;
    removeEventListener(type: 'scroll', fn: () => void, options: { capture: boolean }): void;
  };
  setTimeout(fn: () => void, ms: number): T;
  clearTimeout(id: T): void;
  idleMs: number;
}

const ATTR = 'data-glass-scrolling';

// Capture phase, because scroll does not bubble: Home scrolls an inner overflow box, not the window.
export const createScrollFlag = <T>({ doc, setTimeout, clearTimeout, idleMs }: ScrollFlagDeps<T>) => {
  let holders = 0;
  let timer: T | undefined;

  const settle = () => {
    timer = undefined;
    doc.documentElement.removeAttribute(ATTR);
  };
  const onScroll = () => {
    if (timer === undefined) doc.documentElement.setAttribute(ATTR, '');
    else clearTimeout(timer);
    timer = setTimeout(settle, idleMs);
  };

  return {
    acquire(): () => void {
      if (holders++ === 0) doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
      return () => {
        if (--holders > 0) return;
        doc.removeEventListener('scroll', onScroll, { capture: true });
        if (timer !== undefined) clearTimeout(timer);
        settle();
      };
    },
  };
};

const shared = typeof document === 'undefined'
  ? undefined
  : createScrollFlag({
    doc: document,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id),
    idleMs: LENS_SCROLL_IDLE_MS,
  });

export const acquireScrollFlag = (): (() => void) => shared?.acquire() ?? (() => {});
