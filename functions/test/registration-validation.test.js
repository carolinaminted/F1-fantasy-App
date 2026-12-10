const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRegistration, displayNameError, realNameError } = require('../registration-validation');

const valid = (overrides = {}) => ({
  email: '  Max@Example.com ',
  invitationCode: 'LOL-AB12-CD34',
  password: 'secret1',
  firstName: ' Max ',
  lastName: "O'Connor",
  displayName: ' Lights_Out ',
  ...overrides,
});

test('accepts a valid registration and returns trimmed, normalised values', () => {
  assert.deepEqual(validateRegistration(valid()), {
    ok: true,
    values: {
      email: 'max@example.com',
      invitationCode: 'LOL-AB12-CD34',
      password: 'secret1',
      firstName: 'Max',
      lastName: "O'Connor",
      displayName: 'Lights_Out',
    },
  });
});

test('refuses a missing or malformed email', () => {
  assert.deepEqual(validateRegistration(valid({ email: 'not-an-email' })),
    { ok: false, field: 'email', message: 'A valid email address is required.' });
});

test('refuses a malformed invitation code with the generic message', () => {
  assert.deepEqual(validateRegistration(valid({ invitationCode: 'lol/../x' })),
    { ok: false, field: 'invitationCode', message: 'Invalid or used invitation code.' });
});

test('refuses each bad name field by name', () => {
  assert.equal(validateRegistration(valid({ firstName: '' })).message, 'First Name cannot be empty.');
  assert.equal(validateRegistration(valid({ lastName: 'Smith2' })).message, 'Last Name contains invalid characters.');
  assert.equal(validateRegistration(valid({ displayName: 'ab' })).message, 'Display name must be at least 3 characters.');
  assert.equal(validateRegistration(valid({ displayName: 'BigDickRacing' })).field, 'displayName');
});

test('refuses a password shorter than six characters or not a string', () => {
  assert.equal(validateRegistration(valid({ password: '12345' })).field, 'password');
  assert.equal(validateRegistration(valid({ password: 123456 })).field, 'password');
});

test('treats a non-object payload as invalid rather than throwing', () => {
  assert.equal(validateRegistration(null).ok, false);
  assert.equal(validateRegistration('x').ok, false);
});

test('display-name rules match the client, including whole-word blocking', () => {
  assert.equal(displayNameError('Modena'), null);
  assert.equal(displayNameError('Hancock'), null);
  assert.equal(displayNameError('Team Admin'), 'Display name contains restricted words.');
  assert.equal(displayNameError('a'.repeat(21)), 'Display name must be 20 characters or less.');
});

test('real-name rules accept accented letters, apostrophes and hyphens', () => {
  assert.equal(realNameError('José', 'First Name'), null);
  assert.equal(realNameError('Jean-Luc', 'First Name'), null);
  assert.equal(realNameError('x'.repeat(51), 'Last Name'), 'Last Name must be 50 characters or less.');
});
