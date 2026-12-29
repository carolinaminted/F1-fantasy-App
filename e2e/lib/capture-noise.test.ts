import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropBlockedWriteNoise, dropRecaptchaNoise, stripQuery } from './capture-noise.ts';

const ABORT = 'console.error: Failed to load resource: net::ERR_BLOCKED_BY_CLIENT.Inspector';
const WRITE = 'WRITE POST https://firestore.googleapis.com/google.firestore.v1.Firestore/Write/channel?VER=8&gsessionid=x';

test('drops aborted-request lines when a write was blocked', () => {
  assert.deepEqual(dropBlockedWriteNoise([ABORT, ABORT], [WRITE]), { remaining: [], dropped: 2 });
});

test('keeps everything when no write was blocked', () => {
  assert.deepEqual(dropBlockedWriteNoise([ABORT], ['FORBIDDEN https://x/formula-fantasy-1']), { remaining: [ABORT], dropped: 0 });
});

test('never drops an unrelated error', () => {
  const other = 'pageerror: boom';
  assert.deepEqual(dropBlockedWriteNoise([other, ABORT], [WRITE]), { remaining: [other], dropped: 1 });
});

test('stripQuery removes the query string from a blocked entry', () => {
  assert.equal(stripQuery(WRITE), 'WRITE POST https://firestore.googleapis.com/google.firestore.v1.Firestore/Write/channel');
});

test('drops only the two lines Google\'s reCAPTCHA frame logs', () => {
  const storage = 'console.error: requestStorageAccess: Permission denied.';
  const framing = `console.error: Framing 'https://www.google.com/' violates the following report-only Content Security Policy directive: "frame-ancestors 'self'". The violation has been logged, but no further action has been taken.\n`;
  const ours = `console.error: Framing 'https://f1.staging.carolinaminted.net/' violates the following Content Security Policy directive: "frame-ancestors 'none'".`;
  assert.deepEqual(dropRecaptchaNoise([storage, framing, ours, 'pageerror: boom']), [ours, 'pageerror: boom']);
});
