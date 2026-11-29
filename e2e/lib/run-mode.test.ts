import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertWriteAllowed, journeyGrepInvert, spikesEnabled, writesEnabled } from './run-mode.ts';
import { GuardError } from './guards.ts';

test('writes and spikes are off unless their flag is exactly 1', () => {
  assert.equal(writesEnabled({}), false);
  assert.equal(writesEnabled({ E2E_WRITES: 'true' }), false);
  assert.equal(writesEnabled({ E2E_WRITES: '1' }), true);
  assert.equal(spikesEnabled({}), false);
  assert.equal(spikesEnabled({ E2E_SPIKES: '1' }), true);
});

test('turning read-only off without E2E_WRITES=1 is refused', () => {
  assert.doesNotThrow(() => assertWriteAllowed(true, {}));
  assert.doesNotThrow(() => assertWriteAllowed(false, { E2E_WRITES: '1' }));
  assert.throws(() => assertWriteAllowed(false, {}), GuardError);
  assert.throws(() => assertWriteAllowed(false, {}), /E2E_WRITES=1/);
});

test('a default run leaves out @write and @rate-limited', () => {
  const re = journeyGrepInvert({})!;
  assert.ok(re.test('picks @write'));
  assert.ok(re.test('refusals @rate-limited'));
  assert.ok(!re.test('pick locks @member'));
});

test('E2E_WRITES=1 lets @write in but still leaves out @rate-limited', () => {
  const re = journeyGrepInvert({ E2E_WRITES: '1' })!;
  assert.ok(!re.test('picks @write'));
  assert.ok(re.test('refusals @write @rate-limited'));
});

test('both opt-ins leave nothing out', () => {
  assert.equal(journeyGrepInvert({ E2E_WRITES: '1', E2E_RATE_LIMITED: '1' }), undefined);
});
