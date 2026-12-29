import test from 'node:test';
import assert from 'node:assert/strict';
import { stepProgress } from './seasonOps.ts';

const ts = (ms: number) => ({ toMillis: () => ms });

test('nothing run yet: neither step is complete', () => {
  assert.deepEqual(stepProgress(undefined), { archiveVerified: false, backupCurrent: false });
});

test('a verified archive is complete; a backup taken after it is current', () => {
  assert.deepEqual(stepProgress({
    archive: { state: 'verified', finishedAt: ts(1000) },
    backup: { state: 'done', at: ts(2000) },
  }), { archiveVerified: true, backupCurrent: true });
});

test('a backup older than the archive is not current, as reset.js refuses it', () => {
  assert.deepEqual(stepProgress({
    archive: { state: 'verified', finishedAt: ts(3000) },
    backup: { state: 'done', at: ts(2000) },
  }), { archiveVerified: true, backupCurrent: false });
});

test('a failed archive check is not complete', () => {
  assert.equal(stepProgress({ archive: { state: 'failed', finishedAt: ts(1000) } }).archiveVerified, false);
});

test('the browser waits as long as the server allows for every long-running season step', async () => {
  const { createRequire } = await import('node:module');
  const { LONG_RUNNING } = createRequire(import.meta.url)('../functions/deploy-targets.js');
  const seasonOps = await import('./seasonOps.ts') as { LONG_RUNNING_TIMEOUT_MS?: Record<string, number> };
  const expected = Object.fromEntries(
    Object.entries(LONG_RUNNING as Record<string, { timeoutSeconds: number }>).map(([name, { timeoutSeconds }]) => [name, timeoutSeconds * 1000]),
  );
  assert.deepEqual(seasonOps.LONG_RUNNING_TIMEOUT_MS, expected);
});
