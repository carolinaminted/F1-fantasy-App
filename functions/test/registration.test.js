const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const {
  claimInviteForEmail, registerMember, EXPIRED_MESSAGE, ALREADY_REGISTERED_MESSAGE,
} = require('../registration');
const { newVerificationToken } = require('../auth-code');

const NOW = 1_000_000;
const { token: TOKEN, tokenHash: TOKEN_HASH } = newVerificationToken();
const EMAIL = 'max@example.com';
const CODE = 'LOL-AB12-CD34';
const FieldValue = { serverTimestamp: () => 'TS' };
const hasCode = (code) => (error) => error.code === code;

const fakeLogger = () => {
  const lines = [];
  return {
    lines,
    info: (message, fields) => lines.push({ level: 'info', message, fields }),
    error: (message, fields) => lines.push({ level: 'error', message, fields }),
  };
};

const fakeAuth = ({ existing = [], onCreate, failDelete = false } = {}) => {
  const calls = { created: [], deleted: [] };
  return {
    calls,
    createUser: async (props) => {
      if (existing.includes(props.email)) throw Object.assign(new Error('exists'), { code: 'auth/email-already-exists' });
      calls.created.push(props);
      if (onCreate) await onCreate();
      return { uid: 'u1' };
    },
    deleteUser: async (uid) => {
      if (failDelete) throw new Error('auth down');
      calls.deleted.push(uid);
    },
  };
};

const seeded = (overrides = {}) => fakeFirestore({
  [`email_verifications/${EMAIL}`]: { code: '123456', email: EMAIL, verified: true, expiresAt: NOW + 60_000, tokenHash: TOKEN_HASH },
  [`invitation_codes/${CODE}`]: { code: CODE, status: 'reserved', reservedEmail: EMAIL },
  ...overrides,
});

const form = (overrides = {}) => ({
  email: EMAIL, invitationCode: CODE, password: 'secret12',
  firstName: ' Max ', lastName: 'Verstappen', displayName: 'Lights_Out', verificationToken: TOKEN, ...overrides,
});

// --- claimInviteForEmail ---

test('claim locks an active invite to the email', async () => {
  const db = fakeFirestore({ [`invitation_codes/${CODE}`]: { code: CODE, status: 'active' } });
  await claimInviteForEmail(db, FieldValue, CODE, EMAIL);
  assert.deepEqual(db.docs.get(`invitation_codes/${CODE}`),
    { code: CODE, status: 'reserved', reservedEmail: EMAIL, reservedAt: 'TS' });
});

test('claim allows the same email again without rewriting the lock', async () => {
  const db = fakeFirestore({ [`invitation_codes/${CODE}`]: { code: CODE, status: 'reserved', reservedEmail: EMAIL, reservedAt: 'OLD' } });
  await claimInviteForEmail(db, FieldValue, CODE, EMAIL);
  assert.equal(db.docs.get(`invitation_codes/${CODE}`).reservedAt, 'OLD');
});

test('claim refuses another email, a used code, a missing code and a malformed one alike', async () => {
  const db = fakeFirestore({
    [`invitation_codes/${CODE}`]: { status: 'reserved', reservedEmail: 'other@example.com' },
    'invitation_codes/LOL-USED-0000': { status: 'used' },
  });
  for (const code of [CODE, 'LOL-USED-0000', 'LOL-NONE-0000', '../users/u1']) {
    await assert.rejects(claimInviteForEmail(db, FieldValue, code, EMAIL),
      (error) => error.code === 'not-found' && error.message === 'Invalid or used invitation code.', code);
  }
});

// --- registerMember ---

test('creates the member, writes both profiles, uses the invite and clears the verification', async () => {
  const db = seeded();
  const auth = fakeAuth();
  const logger = fakeLogger();
  assert.deepEqual(await registerMember({ db, auth, FieldValue, logger }, form(), NOW), { ok: true });

  assert.deepEqual(auth.calls.created, [{ email: EMAIL, password: 'secret12', displayName: 'Lights_Out', emailVerified: true }]);
  assert.deepEqual(db.docs.get('users/u1'), {
    displayName: 'Lights_Out', email: EMAIL, firstName: 'Max', lastName: 'Verstappen',
    duesPaidStatus: 'Unpaid', createdAt: 'TS',
  });
  assert.deepEqual(db.docs.get('public_users/u1'), {
    displayName: 'Lights_Out', totalPoints: 0, rank: 999,
    breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 },
  });
  assert.deepEqual(db.docs.get(`invitation_codes/${CODE}`), {
    code: CODE, status: 'used', reservedEmail: EMAIL, usedBy: 'u1', usedByEmail: EMAIL, usedAt: 'TS',
  });
  assert.equal(db.docs.has(`email_verifications/${EMAIL}`), false);
  assert.deepEqual(logger.lines, [{ level: 'info', message: 'member_registered', fields: { event: 'member_registered', uid: 'u1' } }]);
});

test('refuses an invalid field before touching Auth', async () => {
  const auth = fakeAuth();
  await assert.rejects(registerMember({ db: seeded(), auth, FieldValue, logger: fakeLogger() }, form({ displayName: 'ab' }), NOW),
    (error) => error.code === 'invalid-argument' && /at least 3/.test(error.message));
  assert.equal(auth.calls.created.length, 0);
});

test('refuses an unverified or expired email', async () => {
  const unverified = seeded({ [`email_verifications/${EMAIL}`]: { code: '123456', expiresAt: NOW + 60_000 } });
  const expired = seeded({ [`email_verifications/${EMAIL}`]: { code: '123456', verified: true, expiresAt: NOW - 1 } });
  for (const db of [unverified, expired, fakeFirestore({ [`invitation_codes/${CODE}`]: { status: 'reserved', reservedEmail: EMAIL } })]) {
    const auth = fakeAuth();
    await assert.rejects(registerMember({ db, auth, FieldValue, logger: fakeLogger() }, form(), NOW),
      (error) => error.code === 'failed-precondition' && error.message === EXPIRED_MESSAGE);
    assert.equal(auth.calls.created.length, 0);
  }
});

test('refuses a verified email without the token from the verifying browser', async () => {
  for (const verificationToken of [undefined, '', newVerificationToken().token]) {
    const db = seeded();
    const auth = fakeAuth();
    await assert.rejects(registerMember({ db, auth, FieldValue, logger: fakeLogger() }, form({ verificationToken }), NOW),
      (error) => error.code === 'failed-precondition' && error.message === EXPIRED_MESSAGE);
    assert.equal(auth.calls.created.length, 0);
    assert.equal(db.docs.get(`invitation_codes/${CODE}`).status, 'reserved');
  }
});

test('refuses an invite that is not reserved for this email', async () => {
  for (const invite of [{ status: 'active' }, { status: 'reserved', reservedEmail: 'other@example.com' }, { status: 'used', reservedEmail: EMAIL }]) {
    const auth = fakeAuth();
    await assert.rejects(registerMember({ db: seeded({ [`invitation_codes/${CODE}`]: invite }), auth, FieldValue, logger: fakeLogger() }, form(), NOW),
      hasCode('not-found'));
    assert.equal(auth.calls.created.length, 0);
  }
});

test('reports an existing account and leaves the invite and verification alone', async () => {
  const db = seeded();
  await assert.rejects(registerMember({ db, auth: fakeAuth({ existing: [EMAIL] }), FieldValue, logger: fakeLogger() }, form(), NOW),
    (error) => error.code === 'already-exists' && error.message === ALREADY_REGISTERED_MESSAGE);
  assert.equal(db.docs.get(`invitation_codes/${CODE}`).status, 'reserved');
  assert.equal(db.docs.has(`email_verifications/${EMAIL}`), true);
  assert.equal(db.docs.has('users/u1'), false);
});

test('deletes the new Auth user when the invite changed before the commit', async () => {
  const db = seeded();
  const auth = fakeAuth({ onCreate: async () => { db.docs.set(`invitation_codes/${CODE}`, { status: 'used' }); } });
  await assert.rejects(registerMember({ db, auth, FieldValue, logger: fakeLogger() }, form(), NOW), hasCode('not-found'));
  assert.deepEqual(auth.calls.deleted, ['u1']);
  assert.equal(db.docs.has('users/u1'), false);
  assert.equal(db.docs.has('public_users/u1'), false);
});

test('treats a retried commit that already landed as success', async () => {
  const db = seeded();
  const logger = fakeLogger();
  const auth = fakeAuth({ onCreate: async () => {
    db.docs.set(`invitation_codes/${CODE}`, {
      code: CODE, status: 'used', reservedEmail: EMAIL, usedBy: 'u1', usedByEmail: EMAIL, usedAt: 'TS',
    });
  } });
  assert.deepEqual(await registerMember({ db, auth, FieldValue, logger }, form(), NOW), { ok: true });
  assert.deepEqual(auth.calls.deleted, []);
  assert.ok(logger.lines.some((line) => line.message === 'member_registered'));
});

test('logs an orphan when the rollback delete also fails', async () => {
  const db = seeded();
  const logger = fakeLogger();
  const auth = fakeAuth({ failDelete: true, onCreate: async () => { db.docs.delete(`invitation_codes/${CODE}`); } });
  await assert.rejects(registerMember({ db, auth, FieldValue, logger }, form(), NOW), hasCode('internal'));
  assert.deepEqual(logger.lines.find((line) => line.message === 'registration_orphan'),
    { level: 'error', message: 'registration_orphan', fields: { event: 'registration_orphan', uid: 'u1' } });
});

test('returns internal, deletes the Auth user and writes nothing when the commit fails after queuing its writes', async () => {
  const db = seeded();
  const realRunTransaction = db.runTransaction;
  let queued = 0;
  db.runTransaction = (fn) => realRunTransaction(async (t) => {
    await fn({ ...t, set: (ref, data) => { queued += 1; return t.set(ref, data); } });
    throw new Error('boom');
  });
  const auth = fakeAuth();
  const logger = fakeLogger();
  await assert.rejects(registerMember({ db, auth, FieldValue, logger }, form(), NOW), hasCode('internal'));
  assert.equal(queued, 2);
  assert.deepEqual(auth.calls.deleted, ['u1']);
  assert.deepEqual(logger.lines.filter((line) => line.message === 'registration_failed'),
    [{ level: 'error', message: 'registration_failed', fields: { event: 'registration_failed', uid: 'u1', error: 'boom' } }]);
  assert.equal(db.docs.has('users/u1'), false);
  assert.equal(db.docs.has('public_users/u1'), false);
  assert.equal(db.docs.get(`invitation_codes/${CODE}`).status, 'reserved');
});
