import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScrollFlag, LENS_SCROLL_IDLE_MS } from '../components/ui/lensScroll.ts';

type Listener = () => void;

const fakes = () => {
  const attrs = new Set<string>();
  const listeners: { type: string; fn: Listener; options: unknown }[] = [];
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const doc = {
    documentElement: {
      setAttribute: (name: string) => { attrs.add(name); },
      removeAttribute: (name: string) => { attrs.delete(name); },
    },
    addEventListener: (type: string, fn: Listener, options: unknown) => { listeners.push({ type, fn, options }); },
    removeEventListener: (type: string, fn: Listener) => {
      const i = listeners.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  const flag = createScrollFlag({
    doc,
    setTimeout: (fn: () => void, ms: number) => { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: (id: number) => { timers.delete(id); },
    idleMs: LENS_SCROLL_IDLE_MS,
  });
  return {
    flag,
    listeners,
    timers,
    scrolling: () => attrs.has('data-glass-scrolling'),
    scroll: () => { for (const l of [...listeners]) if (l.type === 'scroll') l.fn(); },
    advance: (ms: number) => {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); }
    },
  };
};

test('the idle period is 150 ms', () => {
  assert.equal(LENS_SCROLL_IDLE_MS, 150);
});

test('a scroll sets the flag on the root element', () => {
  const f = fakes();
  f.flag.acquire();
  assert.equal(f.scrolling(), false);
  f.scroll();
  assert.equal(f.scrolling(), true);
});

test('the flag clears only after the idle period passes with no scroll', () => {
  const f = fakes();
  f.flag.acquire();
  f.scroll();
  f.advance(149);
  assert.equal(f.scrolling(), true);
  f.advance(1);
  assert.equal(f.scrolling(), false);
});

test('a scroll inside the idle period extends it', () => {
  const f = fakes();
  f.flag.acquire();
  f.scroll();
  f.advance(100);
  f.scroll();
  f.advance(100);
  assert.equal(f.scrolling(), true);
  f.advance(50);
  assert.equal(f.scrolling(), false);
});

test('the listener is capture-phase and passive, so it sees inner scrollers without blocking them', () => {
  const f = fakes();
  f.flag.acquire();
  assert.deepEqual(f.listeners.map((l) => [l.type, l.options]), [['scroll', { capture: true, passive: true }]]);
});

test('two acquires install one listener, removed only after both release', () => {
  const f = fakes();
  const a = f.flag.acquire();
  const b = f.flag.acquire();
  assert.equal(f.listeners.length, 1);
  a();
  assert.equal(f.listeners.length, 1);
  b();
  assert.equal(f.listeners.length, 0);
});

test('the last release clears a pending timer and the flag', () => {
  const f = fakes();
  const release = f.flag.acquire();
  f.scroll();
  assert.equal(f.timers.size, 1);
  release();
  assert.equal(f.timers.size, 0);
  assert.equal(f.scrolling(), false);
});

test('acquiring again after a full release starts afresh', () => {
  const f = fakes();
  f.flag.acquire()();
  f.flag.acquire();
  assert.equal(f.listeners.length, 1);
  f.scroll();
  assert.equal(f.scrolling(), true);
});
