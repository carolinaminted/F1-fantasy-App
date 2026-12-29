const test = require('node:test');
const assert = require('node:assert/strict');
// firebase-functions' own dependency: onCall hands its `cors` option to this middleware.
const cors = require('cors');
const { CORS_ORIGINS_BY_PROJECT, resolveCorsOrigins } = require('../cors-origins');

// What the browser would be told: the preflight onCall answers, with the options it passes.
const preflight = (origins, origin) => {
  const headers = {};
  const req = { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } };
  const res = {
    setHeader: (name, value) => { headers[name.toLowerCase()] = value; },
    getHeader: (name) => headers[name.toLowerCase()],
    end: () => {},
  };
  cors({ origin: origins, methods: 'POST' })(req, res, () => {});
  return headers['access-control-allow-origin'];
};

test('staging answers its own site and local dev', () => {
  const origins = resolveCorsOrigins({ GCLOUD_PROJECT: 'formula-fantasy-staging' });
  assert.equal(preflight(origins, 'https://f1.staging.carolinaminted.net'), 'https://f1.staging.carolinaminted.net');
  assert.equal(preflight(origins, 'http://localhost:3000'), 'http://localhost:3000');
  assert.equal(preflight(origins, 'https://f1.carolinaminted.net'), undefined);
});

test('a foreign origin gets no grant anywhere (probe P-10)', () => {
  for (const projectId of CORS_ORIGINS_BY_PROJECT.keys()) {
    const origins = resolveCorsOrigins({ GCLOUD_PROJECT: projectId });
    assert.equal(preflight(origins, 'https://probe-evil.example'), undefined, projectId);
  }
});

test('the portal, which gcloud gives no GCLOUD_PROJECT, resolves through its data target', () => {
  const origins = resolveCorsOrigins({ APP_ENV: 'production', FIREBASE_PROJECT_ID: 'formula-fantasy-1' });
  assert.equal(preflight(origins, 'https://f1.carolinaminted.net'), 'https://f1.carolinaminted.net');
  assert.equal(preflight(origins, 'http://localhost:3000'), undefined);
});

test('production answers a tagged candidate and nothing that merely resembles one', () => {
  const origins = resolveCorsOrigins({ GCLOUD_PROJECT: 'lights-out-league-prod' });
  const candidate = 'https://p5234ba9---lights-out-league-web-lhnygdejra-uw.a.run.app';
  assert.equal(preflight(origins, candidate), candidate);
  for (const lookalike of [
    'https://p5234ba9---lights-out-league-web-lhnygdejra-uw.a.run.app.evil.example',
    'https://evil---lights-out-league-web-lhnygdejra-uw.a.run.app',
    'http://p5234ba9---lights-out-league-web-lhnygdejra-uw.a.run.app',
  ]) {
    assert.equal(preflight(origins, lookalike), undefined, lookalike);
  }
});

test('production answers a candidate whatever length git gives the short commit id', () => {
  const origins = resolveCorsOrigins({ GCLOUD_PROJECT: 'lights-out-league-prod' });
  const tagged = (sha) => `https://p${sha}---lights-out-league-web-lhnygdejra-uw.a.run.app`;
  // git lengthens --short as a repository grows: 8 characters from 16,384 objects.
  for (const sha of ['0cb4639', '0cb46390', '0cb4639012ab', '0cb4639'.padEnd(40, 'a')]) {
    assert.equal(preflight(origins, tagged(sha)), tagged(sha), sha);
  }
  for (const sha of ['0cb463', '0cb4639'.padEnd(41, 'a'), '0cb4639g']) {
    assert.equal(preflight(origins, tagged(sha)), undefined, sha);
  }
});

test('an unlisted project fails at load instead of quietly turning CORS off', () => {
  assert.throws(() => resolveCorsOrigins({ GCLOUD_PROJECT: 'some-other-project' }), /some-other-project/);
  assert.throws(() => resolveCorsOrigins({}), /No CORS origins/);
});

test('callers cannot mutate the shared lists', () => {
  resolveCorsOrigins({ GCLOUD_PROJECT: 'formula-fantasy-staging' }).push('https://evil.example');
  assert.equal(resolveCorsOrigins({ GCLOUD_PROJECT: 'formula-fantasy-staging' }).length, 2);
});
