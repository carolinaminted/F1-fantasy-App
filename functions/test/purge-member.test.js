const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore, DELETE } = require('./helpers/fake-firestore');
const { purgeMember } = require('../purge-member');

const FieldValue = { delete: () => DELETE };
const hasCode = (code) => (error) => error.code === code;

const fakeAuth = (users) => ({
  users,
  deleted: [],
  getUser: async (uid) => {
    if (!users[uid]) throw Object.assign(new Error('missing'), { code: 'auth/user-not-found' });
    return { uid, customClaims: users[uid].customClaims };
  },
  deleteUser: async function (uid) { this.deleted.push(uid); delete users[uid]; },
});

const league = () => fakeFirestore({
  'users/m': { displayName: 'Mo', email: 'mo@x' },
  'public_users/m': { displayName: 'Mo', totalPoints: 40 },
  'userPicks/m': { aus_26: {} },
  'career_stats/m': { seasons: 1 },
  'dues_payments/d1': { uid: 'm', amount: 20 },
  'dues_payments/d2': { uid: 'other', amount: 20 },
  'invitation_codes/AB12-CD34': {
    code: 'AB12-CD34', status: 'used', usedBy: 'm', usedByEmail: 'mo@x', usedAt: 1, reservedEmail: 'mo@x', reservedAt: 1,
  },
  'season_archives/2026/standings/m': { finalRank: 7 },
  'users/admin1': { displayName: 'Ada', isAdmin: true },
});

test('removes the sign-in account and every live record, reopens the invite, keeps the archive', async () => {
  const db = league();
  const auth = fakeAuth({ m: {}, admin1: { customClaims: { admin: true } } });
  const result = await purgeMember({ auth, db, FieldValue }, { actorUid: 'admin1', uid: 'm' });

  assert.deepEqual(auth.deleted, ['m']);
  for (const path of ['users/m', 'public_users/m', 'userPicks/m', 'career_stats/m', 'dues_payments/d1']) {
    assert.equal(db.docs.has(path), false, path);
  }
  assert.equal(db.docs.has('dues_payments/d2'), true, "another member's dues stay");
  assert.deepEqual(db.docs.get('invitation_codes/AB12-CD34'), { code: 'AB12-CD34', status: 'active' });
  assert.equal(db.docs.has('season_archives/2026/standings/m'), true, 'past standings keep everyone who took part');
  assert.deepEqual(result, { uid: 'm', accountDeleted: true, duesDeleted: 1, invitesReopened: 1 });
});

test('a re-run after the account is already gone finishes the data removal', async () => {
  const db = league();
  const auth = fakeAuth({ admin1: { customClaims: { admin: true } } });
  const result = await purgeMember({ auth, db, FieldValue }, { actorUid: 'admin1', uid: 'm' });
  assert.deepEqual(auth.deleted, []);
  assert.equal(db.docs.has('users/m'), false);
  assert.equal(result.accountDeleted, false);
});

test('refuses an admin, yourself, an unknown member and a bad uid, and changes nothing', async () => {
  const db = league();
  const auth = fakeAuth({ m: {}, admin1: { customClaims: { admin: true } }, a2: { customClaims: { admin: true } } });
  const before = new Map(db.docs);
  const run = (actorUid, uid) => purgeMember({ auth, db, FieldValue }, { actorUid, uid });

  await assert.rejects(run('a2', 'admin1'), hasCode('failed-precondition'), 'an admin');
  await assert.rejects(run('admin1', 'admin1'), hasCode('failed-precondition'), 'yourself');
  await assert.rejects(run('admin1', 'nobody'), hasCode('not-found'), 'unknown');
  for (const uid of [undefined, '', 7, 'x'.repeat(129)]) {
    await assert.rejects(run('admin1', uid), hasCode('invalid-argument'), String(uid));
  }
  assert.deepEqual(auth.deleted, []);
  assert.deepEqual(db.docs, before);
});

test('an admin is refused by the users mirror too, when the claim is already gone', async () => {
  const db = league();
  db.docs.set('users/m', { displayName: 'Mo', isAdmin: true });
  const auth = fakeAuth({ m: {}, admin1: { customClaims: { admin: true } } });
  await assert.rejects(purgeMember({ auth, db, FieldValue }, { actorUid: 'admin1', uid: 'm' }), hasCode('failed-precondition'));
  assert.deepEqual(auth.deleted, []);
});
