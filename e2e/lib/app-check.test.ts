import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appCheckToken, setDebugToken, APP_HOSTS } from './app-check.ts';

const onHost = (hostname: string): string | undefined => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { self: g.self, location: g.location };
  const fake: Record<string, string> = {};
  Object.defineProperty(g, 'self', { value: fake, configurable: true, writable: true });
  Object.defineProperty(g, 'location', { value: { hostname }, configurable: true, writable: true });
  try { setDebugToken(['t', APP_HOSTS]); } finally {
    Object.defineProperty(g, 'self', { value: saved.self, configurable: true, writable: true });
    Object.defineProperty(g, 'location', { value: saved.location, configurable: true, writable: true });
  }
  return fake.FIREBASE_APPCHECK_DEBUG_TOKEN;
};

test('the environment wins over the Keychain', () => {
  assert.equal(appCheckToken({ E2E_APPCHECK_TOKEN: 'env' }, () => 'keychain'), 'env');
});

test('the token is set on the app and never on another host', () => {
  assert.equal(onHost('f1.staging.carolinaminted.net'), 't');
  assert.equal(onHost('127.0.0.1'), 't');
  assert.equal(onHost('www.google.com'), undefined);
  assert.equal(onHost('formula-fantasy-staging.firebaseapp.com'), undefined);
});
