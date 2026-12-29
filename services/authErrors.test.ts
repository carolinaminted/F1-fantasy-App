import test from 'node:test';
import assert from 'node:assert/strict';
import * as subject from './authErrors.ts';

test('a wrong email or password, and anything unrecognised, is reported as invalid credentials', () => {
  assert.equal(subject.signInErrorMessage({ code: 'auth/invalid-credential' }), 'Invalid email or password. Please try again.');
  assert.equal(subject.signInErrorMessage({}), 'Invalid email or password. Please try again.');
});

test('a sign-in that never reached the server does not blame the password', () => {
  const message = subject.signInErrorMessage({ code: 'auth/network-request-failed' });
  assert.match(message, /connection/);
  assert.doesNotMatch(message, /password/i);
});

test('a throttled sign-in says to wait', () => {
  assert.match(subject.signInErrorMessage({ code: 'auth/too-many-requests' }), /Too many attempts/);
});

test('a reset request the server limited says to wait; any other failure says it was not sent', () => {
  assert.equal(subject.resetFailureMessage({ code: 'functions/resource-exhausted' }), 'Too many attempts. Please wait a few minutes.');
  const message = subject.resetFailureMessage({ code: 'functions/internal' });
  assert.match(message, /not sent/);
});
