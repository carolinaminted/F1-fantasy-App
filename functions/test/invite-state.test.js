const test = require('node:test');
const assert = require('node:assert/strict');
const {
  INVITE_ERROR, isWellFormedCode, isRedeemable, evaluateInvite, isReservedFor,
} = require('../invite-state');

const A = 'a@example.com';
const B = 'b@example.com';

test('the generic message names neither the state nor the owner', () => {
  assert.equal(INVITE_ERROR, 'Invalid or used invitation code.');
});

test('a well-formed code is uppercase letters, digits and hyphens, at most 32 long', () => {
  assert.equal(isWellFormedCode('LOL-AB12-CD34'), true);
  ['', 'lol-ab12-cd34', 'LOL/AB12', '../users/x', 'A'.repeat(33), null, undefined, 42, {}]
    .forEach((code) => assert.equal(isWellFormedCode(code), false, String(code)));
});

test('active and reserved invites are redeemable; used and missing ones are not', () => {
  assert.equal(isRedeemable({ status: 'active' }), true);
  assert.equal(isRedeemable({ status: 'reserved', reservedEmail: A }), true);
  assert.equal(isRedeemable({ status: 'used' }), false);
  assert.equal(isRedeemable(null), false);
});

test('an active invite locks to the asking email, even with an admin label', () => {
  assert.equal(evaluateInvite({ status: 'active' }, A), 'lock');
  assert.equal(evaluateInvite({ status: 'active', reservedFor: 'Sam' }, A), 'lock');
});

test('a reserved invite from before SEC-03 has no email and locks to the first asker', () => {
  assert.equal(evaluateInvite({ status: 'reserved' }, A), 'lock');
});

test('a locked invite allows only its own email', () => {
  const invite = { status: 'reserved', reservedEmail: A };
  assert.equal(evaluateInvite(invite, A), 'allow');
  assert.equal(evaluateInvite(invite, B), 'deny');
});

test('used and missing invites are denied', () => {
  assert.equal(evaluateInvite({ status: 'used', reservedEmail: A }, A), 'deny');
  assert.equal(evaluateInvite(null, A), 'deny');
});

test('isReservedFor needs reserved status and the same email', () => {
  assert.equal(isReservedFor({ status: 'reserved', reservedEmail: A }, A), true);
  assert.equal(isReservedFor({ status: 'reserved', reservedEmail: A }, B), false);
  assert.equal(isReservedFor({ status: 'reserved' }, A), false);
  assert.equal(isReservedFor({ status: 'active' }, A), false);
  assert.equal(isReservedFor({ status: 'used', reservedEmail: A }, A), false);
  assert.equal(isReservedFor(null, A), false);
});
