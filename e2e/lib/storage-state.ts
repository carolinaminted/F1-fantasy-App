import { readFileSync } from 'node:fs';
import type { BrowserContext } from '@playwright/test';

export type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

// Firebase keeps the session in IndexedDB, which is per origin. Compare serves two checkouts on
// two ports, so a session saved on one port is moved to the other instead of signing in again.
export function rebaseStorageState(state: StorageState, toOrigin: string): StorageState {
  if (state.origins.length === 0) return state;
  const match = state.origins.find((o) => o.origin === toOrigin);
  if (match) return { ...state, origins: [match] };
  if (state.origins.length > 1) throw new Error(`storage state has ${state.origins.length} origins and none is ${toOrigin}`);
  return { ...state, origins: [{ ...state.origins[0], origin: toOrigin }] };
}

export function loadStorageState(file: string, baseURL?: string): StorageState {
  const state = JSON.parse(readFileSync(file, 'utf8')) as StorageState;
  return baseURL ? rebaseStorageState(state, new URL(baseURL).origin) : state;
}

// Firebase's persisted sign-in is one record in firebaseLocalStorageDb; a signed-out state keeps the
// database but empties it.
// storageState({ indexedDB: true }) writes this per origin, but Playwright's type leaves it out.
type SavedIndexedDb = { name: string; stores: { name: string; records: unknown[] }[] };

export function hasFirebaseSession(state: StorageState): boolean {
  return state.origins.some((o) => ((o as { indexedDB?: SavedIndexedDb[] }).indexedDB ?? []).some((db) =>
    db.name === 'firebaseLocalStorageDb' && db.stores.some((s) => s.name === 'firebaseLocalStorage' && s.records.length > 0)));
}
