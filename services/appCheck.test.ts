import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITED_USE_CALLABLES, resolveAppCheckSettings, withAppCheckOptions } from './appCheck.ts';

test('no site key means no App Check (production builds)', () => {
  assert.equal(resolveAppCheckSettings({ siteKey: undefined, debugToken: undefined }), null);
  assert.equal(resolveAppCheckSettings({ siteKey: '  ', debugToken: 'ignored' }), null);
});

test('a site key turns App Check on, with or without a debug token', () => {
  assert.deepEqual(resolveAppCheckSettings({ siteKey: 'key', debugToken: undefined }), { siteKey: 'key', debugToken: null });
  assert.deepEqual(resolveAppCheckSettings({ siteKey: ' key ', debugToken: ' dbg ' }), { siteKey: 'key', debugToken: 'dbg' });
});

test('only the two mail callables ask for limited-use tokens', () => {
  assert.deepEqual([...LIMITED_USE_CALLABLES].sort(), ['sendAuthCode', 'sendPasswordResetLink']);
  assert.deepEqual(withAppCheckOptions('sendAuthCode'), { limitedUseAppCheckTokens: true });
  assert.deepEqual(withAppCheckOptions('sendPasswordResetLink', { timeout: 5 }), { timeout: 5, limitedUseAppCheckTokens: true });
  assert.equal(withAppCheckOptions('submitPicks'), undefined);
  const options = { timeout: 30_000 };
  assert.equal(withAppCheckOptions('submitPicks', options), options);
});
