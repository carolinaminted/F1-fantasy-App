import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./investigate-picks.mjs', import.meta.url));

// With no arguments the script stops at its usage message, before any request. Getting that far
// proves its imports resolve: it runs so rarely that a removed export would go unnoticed until a
// dispute, when its evidence has seven days to live.
test('the dispute script loads and reaches its usage message', () => {
  const run = spawnSync(process.execPath, ['--experimental-transform-types', '--no-warnings', SCRIPT], { encoding: 'utf8' });
  assert.match(run.stderr, /^error: --inv must look like INV-002\nusage: /);
  assert.notEqual(run.status, 0);
});
