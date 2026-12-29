import test from 'node:test';
import assert from 'node:assert/strict';
import * as subject from './signupErrors.ts';

// Shaped like the SDK's FunctionsError: code is "functions/<code>".
const refusal = (code: string, message = code) => ({ code: `functions/${code}`, message });

test('an invitation the server refuses for this address says what the invitee can do about it', () => {
  // sendAuthCode answers not-found with "Invalid or used invitation code." The code was accepted one
  // step earlier, so here it means the invitation is locked to another address.
  assert.equal(
    subject.sendCodeErrorMessage(refusal('not-found', 'Invalid or used invitation code.')),
    subject.INVITE_TIED_MESSAGE,
  );
  assert.match(subject.INVITE_TIED_MESSAGE, /league admin/);
});

test("a rate limit shows the server's wait, and asks the invitee to wait when it gives none", () => {
  assert.equal(
    subject.sendCodeErrorMessage(refusal('resource-exhausted', 'Too many attempts. Please try again in 9 minutes.')),
    'Too many attempts. Please try again in 9 minutes.',
  );
  assert.equal(
    subject.sendCodeErrorMessage({ code: 'functions/resource-exhausted' }),
    'Too many requests. Please wait a moment before trying again.',
  );
});

test("any other refusal shows the server's message, and a silent failure points at the connection", () => {
  assert.equal(subject.sendCodeErrorMessage(refusal('failed-precondition', 'Email service not configured.')), 'Email service not configured.');
  assert.equal(subject.sendCodeErrorMessage({}), 'Failed to process request. Please check your connection.');
});

test('only an expired verification can mean an earlier registration went through', () => {
  // registerMember deletes the verification record when it commits, so a second call after a
  // first whose reply was lost is refused as failed-precondition.
  assert.equal(subject.mayAlreadyBeRegistered(refusal('failed-precondition')), true);
  for (const code of ['invalid-argument', 'not-found', 'already-exists', 'resource-exhausted', 'internal']) {
    assert.equal(subject.mayAlreadyBeRegistered(refusal(code)), false, code);
  }
  assert.equal(subject.mayAlreadyBeRegistered(undefined), false);
});
