const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { requestPasswordReset, RESPONSE_FLOOR_MS } = require('../password-reset');
const { MAILS_PER_DAY } = require('../mail-limits');

const Timestamp = { fromMillis: (ms) => ({ ms }) };
const T0 = Date.parse('2027-01-04T12:00:00Z');

/** A clock that moves only when something sleeps or when a step says it took `ms`. */
const harness = ({ seed, linkMs = 0, sendMs = 0, linkError, sendError } = {}) => {
  let clock = T0;
  const sent = [];
  const logged = [];
  const log = (message, fields) => logged.push({ message, ...fields });
  return {
    sent, logged, elapsed: () => clock - T0,
    deps: {
      db: fakeFirestore(seed), Timestamp, logger: { warn: log, error: log },
      now: () => clock, sleep: async (ms) => { clock += ms; },
      generateLink: async () => { clock += linkMs; if (linkError) throw linkError; return 'https://link'; },
      sendMail: async (link) => { clock += sendMs; if (sendError) throw sendError; sent.push(link); },
    },
  };
};
const noSuchUser = Object.assign(new Error('no user'), { code: 'auth/user-not-found' });

test('known, unknown and failed sends answer the same after the same time', async () => {
  const cases = [harness({ linkMs: 200, sendMs: 1500 }), harness({ linkMs: 90, linkError: noSuchUser }), harness({ sendMs: 700, sendError: new Error('smtp') })];
  for (const h of cases) {
    assert.deepEqual(await requestPasswordReset(h.deps, { email: 'a@example.com' }), { success: true });
    assert.equal(h.elapsed(), RESPONSE_FLOOR_MS);
  }
  assert.deepEqual(cases.map((h) => h.sent.length), [1, 0, 0]);
  assert.deepEqual(cases.map((h) => h.logged[0]?.stage), [undefined, 'link', 'send']);
});

test('a repeat inside a minute is refused before the account lookup', async () => {
  const h = harness();
  await requestPasswordReset(h.deps, { email: 'a@example.com' });
  h.deps.generateLink = async () => assert.fail('looked the account up');
  await assert.rejects(requestPasswordReset(h.deps, { email: 'a@example.com' }), (e) => e.code === 'resource-exhausted');
});

test('an address with no account does not use up the project cap', async () => {
  const h = harness({ linkError: noSuchUser });
  await requestPasswordReset(h.deps, { email: 'a@example.com' });
  assert.equal(h.deps.db.docs.has('rate_limits/mail_day_2027-01-04'), false);
});

test('at the project cap nothing is sent, the reply is unchanged and it is logged', async () => {
  const h = harness({ seed: { 'rate_limits/mail_day_2027-01-04': { count: MAILS_PER_DAY } } });
  assert.deepEqual(await requestPasswordReset(h.deps, { email: 'a@example.com' }), { success: true });
  assert.equal(h.sent.length, 0);
  assert.equal(h.logged[0].event, 'mail_daily_cap');
});
