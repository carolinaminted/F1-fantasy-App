const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { MAX_BATCH, generateInvitationCode, createInvitationCodes } = require('../invitation-codes');

const FieldValue = { serverTimestamp: () => 'TS' };
// Replays a fixed sequence of indexes into the 36-character alphabet.
const sequence = (values) => { let i = 0; return () => values[i++ % values.length]; };
const hasCode = (code) => (error) => error.code === code;

test('a code is LOL- and two blocks of four from A-Z and 0-9', () => {
  for (let i = 0; i < 200; i++) assert.match(generateInvitationCode(), /^LOL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(generateInvitationCode(sequence([0, 25, 26, 35])), 'LOL-AZ09-AZ09');
});

test('writes each code as active with its creator', async () => {
  const db = fakeFirestore();
  const codes = await createInvitationCodes(db, FieldValue, { count: 3, createdBy: 'admin1' });
  assert.equal(codes.length, 3);
  assert.equal(new Set(codes).size, 3);
  codes.forEach((code) => {
    assert.deepEqual(db.docs.get(`invitation_codes/${code}`), {
      code, status: 'active', createdAt: 'TS', createdBy: 'admin1',
    });
  });
});

test('retries a code that already exists instead of overwriting it', async () => {
  const db = fakeFirestore({ 'invitation_codes/LOL-AAAA-AAAA': { code: 'LOL-AAAA-AAAA', status: 'used' } });
  // First eight draws spell the taken code; the next eight spell LOL-BBBB-BBBB.
  const codes = await createInvitationCodes(db, FieldValue, { count: 1, createdBy: 'admin1' },
    sequence([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]));
  assert.deepEqual(codes, ['LOL-BBBB-BBBB']);
  assert.equal(db.docs.get('invitation_codes/LOL-AAAA-AAAA').status, 'used');
});

test('gives up after five collisions', async () => {
  const db = fakeFirestore({ 'invitation_codes/LOL-AAAA-AAAA': { status: 'used' } });
  await assert.rejects(
    createInvitationCodes(db, FieldValue, { count: 1, createdBy: 'admin1' }, () => 0),
    hasCode(6));
});

test('refuses a count outside 1 to 50', async () => {
  const db = fakeFirestore();
  assert.equal(MAX_BATCH, 50);
  for (const count of [0, 51, 1.5, '3', undefined]) {
    await assert.rejects(createInvitationCodes(db, FieldValue, { count, createdBy: 'a' }), hasCode('invalid-argument'), String(count));
  }
  assert.equal(db.docs.size, 0);
});
