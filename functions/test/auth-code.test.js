const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_FAILED_ATTEMPTS, REGISTRATION_WINDOW_MS, evaluateCodeAttempt, isVerifiedForRegistration,
  newVerificationToken, hashToken,
} = require('../auth-code');

const NOW = 1_000_000;
const record = (overrides = {}) => ({ code: '123456', expiresAt: NOW + 60_000, ...overrides });

test('reports a missing code without touching anything', () => {
  assert.deepEqual(evaluateCodeAttempt(null, '123456', NOW), {
    valid: false, message: 'Code not found', action: 'none',
  });
});

test('accepts the right code and asks the caller to mark it verified', () => {
  assert.deepEqual(evaluateCodeAttempt(record(), '123456', NOW), { valid: true, action: 'verify' });
});

test('rejects and deletes an expired code, even when correct', () => {
  const result = evaluateCodeAttempt(record({ expiresAt: NOW - 1 }), '123456', NOW);
  assert.equal(result.valid, false);
  assert.equal(result.action, 'delete');
});

test('counts a wrong guess against a record written before the counter existed', () => {
  assert.deepEqual(evaluateCodeAttempt(record(), '000000', NOW), {
    valid: false, message: 'Invalid code', action: 'increment', failedAttempts: 1,
  });
});

test('deletes the code on the fifth wrong guess', () => {
  const result = evaluateCodeAttempt(
    record({ failedAttempts: MAX_FAILED_ATTEMPTS - 1 }), '000000', NOW);
  assert.equal(MAX_FAILED_ATTEMPTS, 5);
  assert.equal(result.valid, false);
  assert.equal(result.action, 'delete');
  assert.match(result.message, /request a new code/);
});

test('still accepts the right code after four misses', () => {
  const result = evaluateCodeAttempt(
    record({ failedAttempts: MAX_FAILED_ATTEMPTS - 1 }), '123456', NOW);
  assert.equal(result.valid, true);
});

test('does not coerce a numeric guess into a match', () => {
  assert.equal(evaluateCodeAttempt(record(), 123456, NOW).valid, false);
});

test('the registration window is thirty minutes', () => {
  assert.equal(REGISTRATION_WINDOW_MS, 30 * 60 * 1000);
});

test('a repeat check of a verified record reissues the token without reopening the window', () => {
  assert.deepEqual(evaluateCodeAttempt(record({ verified: true }), '123456', NOW), { valid: true, action: 'reissue' });
});

// Each correct code mints a fresh token, so wrong guesses after verification must stay capped.
test('a wrong code against a verified record counts a miss', () => {
  assert.deepEqual(evaluateCodeAttempt(record({ verified: true }), '000000', NOW),
    { valid: false, message: 'Invalid code', action: 'increment', failedAttempts: 1 });
  assert.equal(evaluateCodeAttempt(
    record({ verified: true, failedAttempts: MAX_FAILED_ATTEMPTS - 1 }), '000000', NOW).action, 'delete');
});

test('an expired verified record is deleted', () => {
  assert.equal(evaluateCodeAttempt(record({ verified: true, expiresAt: NOW - 1 }), '123456', NOW).action, 'delete');
});

test('a new token is 128 random bits and only its hash is stored', () => {
  const { token, tokenHash } = newVerificationToken();
  assert.match(token, /^[0-9a-f]{32}$/);
  assert.equal(tokenHash, hashToken(token));
  assert.notEqual(tokenHash, token);
  assert.notEqual(newVerificationToken().token, token);
});

test('isVerifiedForRegistration needs verified true, an open window and the matching token', () => {
  const { token, tokenHash } = newVerificationToken();
  const verified = (overrides = {}) => record({ verified: true, tokenHash, ...overrides });
  assert.equal(isVerifiedForRegistration(verified(), token, NOW), true);
  assert.equal(isVerifiedForRegistration(verified({ expiresAt: NOW - 1 }), token, NOW), false);
  assert.equal(isVerifiedForRegistration(verified({ verified: undefined }), token, NOW), false);
  assert.equal(isVerifiedForRegistration(verified({ verified: 'true' }), token, NOW), false);
  assert.equal(isVerifiedForRegistration(null, token, NOW), false);
});

test('isVerifiedForRegistration refuses a missing, wrong or malformed token', () => {
  const { token, tokenHash } = newVerificationToken();
  const verified = record({ verified: true, tokenHash });
  for (const candidate of [undefined, null, '', 123, ['x'], newVerificationToken().token, token.toUpperCase(), tokenHash]) {
    assert.equal(isVerifiedForRegistration(verified, candidate, NOW), false, String(candidate));
  }
  // A record verified before tokens existed has no hash and cannot be used.
  assert.equal(isVerifiedForRegistration(record({ verified: true }), token, NOW), false);
  assert.equal(isVerifiedForRegistration(record({ verified: true, tokenHash: 'abc' }), token, NOW), false);
});
