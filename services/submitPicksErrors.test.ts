import test from 'node:test';
import assert from 'node:assert/strict';
import { submitPicksErrorMessage, isLockedRefusal, OFFLINE_MESSAGE, NOT_SAVED_MESSAGE } from './submitPicksErrors.ts';

// Shaped like the SDK's FunctionsError: code is "functions/<code>", details is the server's.
const refusal = (code: string, reason?: string, message = code) =>
  ({ code: `functions/${code}`, message, details: reason ? { reason } : undefined });

test('each server refusal maps to its member message', () => {
  assert.equal(submitPicksErrorMessage(refusal('resource-exhausted', 'rate_limited'), true), 'Too many attempts — wait a few minutes.');
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'season_closed'), true), 'Picks are closed until the new season opens.');
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'not_scored'), true), "This race isn't open for picks.");
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'locked'), true), 'Picks for this race are locked.');
});

test("an invalid-argument refusal shows the server's message", () => {
  const message = 'Haas F1 Team has no Class B selections left (5 of 5 used).';
  assert.equal(submitPicksErrorMessage(refusal('invalid-argument', 'lineup', message), true), message);
  assert.equal(submitPicksErrorMessage(refusal('invalid-argument', 'bad_shape', ''), true), NOT_SAVED_MESSAGE);
});

test('no answer from the server says the picks were not saved', () => {
  assert.equal(submitPicksErrorMessage(refusal('internal'), false), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('deadline-exceeded'), true), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('unavailable'), true), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('internal'), true), NOT_SAVED_MESSAGE);
});

test('anything unrecognised is still "not saved"', () => {
  assert.equal(submitPicksErrorMessage(new Error('boom'), true), NOT_SAVED_MESSAGE);
  assert.equal(submitPicksErrorMessage(null, true), NOT_SAVED_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'constructor'), true), NOT_SAVED_MESSAGE);
});

test('only a locked refusal flips the form to its locked view', () => {
  assert.equal(isLockedRefusal(refusal('failed-precondition', 'locked')), true);
  assert.equal(isLockedRefusal(refusal('failed-precondition', 'season_closed')), false);
  assert.equal(isLockedRefusal(refusal('invalid-argument', 'locked')), false);
  assert.equal(isLockedRefusal(new Error('locked')), false);
});

test('an unauthenticated refusal covers both of its causes: a dead session and a failed App Check', () => {
  // The server answers unauthenticated for a missing App Check token as well as a missing sign-in,
  // and the SDK passes no reason. Signing in again fixes only the first.
  const message = submitPicksErrorMessage(refusal('unauthenticated'), true);
  assert.match(message, /NOT saved/);
  assert.match(message, /sign in again/);
  assert.match(message, /content blocker/);
});
