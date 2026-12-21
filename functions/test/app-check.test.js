const test = require('node:test');
const assert = require('node:assert/strict');
const { HttpsError } = require('firebase-functions/v2/https');
const { APP_CHECK_BY_PROJECT, resolveAppCheck, refuseConsumedToken } = require('../app-check');

test('staging enforces App Check and consumes the mail callables\' tokens', () => {
  assert.deepEqual(resolveAppCheck({ GCLOUD_PROJECT: 'formula-fantasy-staging' }), { enforce: true, consumeMailTokens: true });
});

test('production projects are unchanged', () => {
  for (const projectId of ['lights-out-league-prod', 'formula-fantasy-1']) {
    assert.deepEqual(resolveAppCheck({ GCLOUD_PROJECT: projectId }), { enforce: false, consumeMailTokens: false }, projectId);
  }
});

test('the portal, which gcloud gives no GCLOUD_PROJECT, resolves through its data target', () => {
  assert.deepEqual(resolveAppCheck({ APP_ENV: 'production', FIREBASE_PROJECT_ID: 'formula-fantasy-1' }), { enforce: false, consumeMailTokens: false });
});

test('an unlisted project fails at load', () => {
  assert.throws(() => resolveAppCheck({ GCLOUD_PROJECT: 'some-other-project' }), /some-other-project/);
  assert.throws(() => resolveAppCheck({}), /No App Check settings/);
});

test('every project consumes mail tokens only where it enforces', () => {
  for (const [projectId, settings] of APP_CHECK_BY_PROJECT) {
    assert.ok(!settings.consumeMailTokens || settings.enforce, projectId);
  }
});

test('a token already consumed is refused as unauthenticated', () => {
  assert.throws(
    () => refuseConsumedToken({ app: { alreadyConsumed: true } }),
    (error) => error instanceof HttpsError && error.code === 'unauthenticated',
  );
});

test('a fresh token, or a callable that does not consume, passes', () => {
  refuseConsumedToken({ app: { alreadyConsumed: false } });
  refuseConsumedToken({ app: { appId: 'x' } });
  refuseConsumedToken({});
});
