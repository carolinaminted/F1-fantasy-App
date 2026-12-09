import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { celebrate, takeOncePerTab, type Confetti } from './championCelebration.ts';

const setup = (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fired: number[] = [];
  let resets = 0;
  const confetti = Object.assign(() => undefined, { reset: () => { resets += 1; } }) as Confetti;
  let finishLoading!: () => void;
  const loaded = new Promise<Confetti>((resolve) => { finishLoading = () => resolve(confetti); });
  const bursts = [0, 450, 900].map((delay) => ({ delay, fire: () => { fired.push(delay); } }));
  // setImmediate is not mocked, so this lets the import's promise chain run.
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return { fired, bursts, load: () => loaded, finishLoading, settle, resets: () => resets };
};

const oncePerSignIn = () => {
  let pending = true;
  return () => { const was = pending; pending = false; return was; };
};

test('a fresh sign-in fires every burst at its delay', async (t) => {
  const { fired, bursts, load, finishLoading, settle } = setup(t);
  celebrate({ load, take: oncePerSignIn(), bursts });
  finishLoading();
  await settle();
  t.mock.timers.tick(0);
  assert.deepEqual(fired, [0]);
  t.mock.timers.tick(900);
  assert.deepEqual(fired, [0, 450, 900]);
});

test('a session that was not a fresh sign-in fires nothing', async (t) => {
  const { fired, bursts, load, finishLoading, settle } = setup(t);
  celebrate({ load, take: () => false, bursts });
  finishLoading();
  await settle();
  t.mock.timers.tick(900);
  assert.deepEqual(fired, []);
});

test('the podium unmounting before confetti has loaded fires nothing', async (t) => {
  const { fired, bursts, load, finishLoading, settle } = setup(t);
  const cancel = celebrate({ load, take: oncePerSignIn(), bursts });
  cancel();
  finishLoading();
  await settle();
  t.mock.timers.tick(900);
  assert.deepEqual(fired, []);
});

test('a celebration cancelled before it starts is still owed to the next mount', async (t) => {
  const { fired, bursts, load, finishLoading, settle } = setup(t);
  const take = oncePerSignIn();
  celebrate({ load, take, bursts })();
  celebrate({ load, take, bursts });
  finishLoading();
  await settle();
  t.mock.timers.tick(900);
  assert.deepEqual(fired, [0, 450, 900]);
});

test('the podium unmounting mid-celebration stops the later bursts and clears the canvas', async (t) => {
  const { fired, bursts, load, finishLoading, settle, resets } = setup(t);
  const cancel = celebrate({ load, take: oncePerSignIn(), bursts });
  finishLoading();
  await settle();
  t.mock.timers.tick(0);
  cancel();
  t.mock.timers.tick(900);
  assert.deepEqual(fired, [0]);
  assert.equal(resets(), 1);
});

test('one sign-in celebrates once, however often the podium remounts', async (t) => {
  const { fired, bursts, load, finishLoading, settle } = setup(t);
  const take = oncePerSignIn();
  celebrate({ load, take, bursts });
  finishLoading();
  await settle();
  t.mock.timers.tick(900);
  celebrate({ load, take, bursts });
  await settle();
  t.mock.timers.tick(900);
  assert.deepEqual(fired, [0, 450, 900]);
});

const stubSessionStorage = (t: TestContext, storage: Pick<Storage, 'getItem' | 'setItem'>) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'sessionStorage', before);
    else delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  });
};

test('once per tab: granted the first time for a key, refused after, and keys are independent', (t) => {
  const store = new Map<string, string>();
  stubSessionStorage(t, {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => { store.set(k, v); },
  });
  assert.equal(takeOncePerTab('hall_2026'), true);
  assert.equal(takeOncePerTab('hall_2026'), false);
  assert.equal(takeOncePerTab('hall_2025'), true);
});

test('once per tab: storage that throws still grants the celebration', (t) => {
  stubSessionStorage(t, {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  });
  assert.equal(takeOncePerTab('hall_2026'), true);
});
