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

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');

// The SDK reads enforceAppCheck when onCall is called, i.e. at definition, so the global must
// already be set. It is not exposed on __endpoint, so the order is pinned in the source.
test('setGlobalOptions runs before the first onCall', () => {
  const globals = indexSource.indexOf('setGlobalOptions({');
  const firstOnCall = indexSource.search(/\bonCall\(/);
  assert.ok(globals > 0, 'setGlobalOptions({ not found');
  assert.ok(globals < firstOnCall, 'setGlobalOptions must come before the first onCall(');
});

test('loading index.js on staging sets enforceAppCheck globally', () => {
  const r = spawnSync(process.execPath, ['-e',
    "require('./index.js'); console.log(JSON.stringify(require('firebase-functions/v2/options').getGlobalOptions()))"], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, GCLOUD_PROJECT: 'formula-fantasy-staging' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const options = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(options.enforceAppCheck, true);
  assert.equal(options.serviceAccount, 'lol-functions-runtime@formula-fantasy-staging.iam.gserviceaccount.com');
});

test('exactly the two mail callables consume their token and refuse a reused one first', () => {
  const pattern = /exports\.(\w+) = onCall\(\{[^}]*consumeAppCheckToken: appCheck\.consumeMailTokens[^}]*\}, async \(request\) => \{\s*refuseConsumedToken\(request\);/g;
  const consuming = [...indexSource.matchAll(pattern)].map((m) => m[1]).sort();
  assert.deepEqual(consuming, ['sendAuthCode', 'sendPasswordResetLink']);
  assert.equal(indexSource.match(/consumeAppCheckToken/g).length, 2);
});
