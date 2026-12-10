const test = require('node:test');
const assert = require('node:assert/strict');
const { USAGE_LIMITS, validateLineup } = require('../pick-rules');
const fixture = require('./fixtures/pick-rules-parity.json');

test('the server budgets match the parity fixture (constants.ts USAGE_LIMITS)', () => {
  assert.deepEqual(USAGE_LIMITS, fixture.limits);
});

fixture.cases.forEach((c) => {
  test(`parity: ${c.name}`, () => {
    const issues = validateLineup({
      picks: c.picks,
      eventId: c.eventId,
      seasonPicks: c.seasonPicks,
      scoredEventIds: new Set(c.scoredEventIds),
      cancelledEventIds: new Set(c.cancelledEventIds),
      allDrivers: fixture.drivers,
      allConstructors: fixture.constructors,
      existingPicks: c.existingPicks,
    });
    assert.deepEqual(issues, c.expected);
  });
});

test('the fixture covers every refusal [C-1] names, and a valid lineup', () => {
  const codes = new Set(fixture.cases.flatMap((c) => c.expected.map((issue) => issue.code)));
  assert.deepEqual([...codes].sort(), ['duplicate', 'inactive', 'over-limit', 'wrong-class']);
  assert.ok(fixture.cases.some((c) => c.expected.length === 0));
});
