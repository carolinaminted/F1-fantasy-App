const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { claimAddressSlot, claimDailyMail, MAILS_PER_DAY, MINUTE_MS, DAY_MS } = require('../mail-limits');

const Timestamp = { fromMillis: (ms) => ({ ms }) };
const T0 = Date.parse('2027-01-04T12:00:00Z');
const limited = (error) => error.code === 'resource-exhausted' && error.details.reason === 'address_limited';
const reset = (db, now) => claimAddressSlot(db, Timestamp, { kind: 'reset', email: 'a@example.com', now, dailyMax: 5 });

test('a second mail for one address inside a minute is refused, and allowed after it', async () => {
  const db = fakeFirestore();
  await reset(db, T0);
  await assert.rejects(reset(db, T0 + MINUTE_MS - 1), limited);
  await reset(db, T0 + MINUTE_MS);
});

test('the sixth reset in a day is refused, and the next day starts again', async () => {
  const db = fakeFirestore();
  for (let i = 0; i < 5; i += 1) await reset(db, T0 + i * MINUTE_MS);
  await assert.rejects(reset(db, T0 + 6 * MINUTE_MS), limited);
  await reset(db, T0 + DAY_MS);
});

test('codes and resets for one address do not share a budget', async () => {
  const db = fakeFirestore();
  await reset(db, T0);
  await claimAddressSlot(db, Timestamp, { kind: 'code', email: 'a@example.com', now: T0 });
});

test('the counter carries expireAt for the TTL policy', async () => {
  const db = fakeFirestore();
  await reset(db, T0);
  assert.deepEqual(db.docs.get('rate_limits/reset_a@example.com').expireAt, { ms: T0 + DAY_MS });
});

test('the project cap stops at MAILS_PER_DAY and reopens on the next UTC day', async () => {
  const db = fakeFirestore({ 'rate_limits/mail_day_2027-01-04': { count: MAILS_PER_DAY - 1 } });
  assert.equal(await claimDailyMail(db, Timestamp, { now: T0 }), true);
  assert.equal(await claimDailyMail(db, Timestamp, { now: T0 }), false);
  assert.equal(await claimDailyMail(db, Timestamp, { now: T0 + DAY_MS }), true);
});
