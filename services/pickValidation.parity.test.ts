import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateLineup } from './pickValidation.ts';
import { toScoredEventIds } from './seasonConfig.ts';
import { USAGE_LIMITS } from '../constants.ts';

// The same cases functions/test/pick-rules.test.js runs against the server's port. If this file
// fails after a change to pickValidation.ts, the server's copy needs the same change.
const fixture = JSON.parse(readFileSync(new URL('../functions/test/fixtures/pick-rules-parity.json', import.meta.url), 'utf8'));

test("the parity fixture uses the app's class budgets", () => {
  assert.deepEqual(fixture.limits, USAGE_LIMITS);
});

for (const c of fixture.cases) {
  test(`parity: ${c.name}`, () => {
    const issues = validateLineup({
      picks: c.picks,
      eventId: c.eventId,
      seasonPicks: c.seasonPicks,
      scoredEventIds: toScoredEventIds(c.scoredEventIds),
      cancelledEventIds: new Set(c.cancelledEventIds),
      allDrivers: fixture.drivers,
      allConstructors: fixture.constructors,
      existingPicks: c.existingPicks,
    });
    assert.deepEqual(issues, c.expected);
  });
}
