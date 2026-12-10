import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { HEADERS_CONF, compareHashes, inlineScriptHashes, policyScriptHashes } from './csp-hash.mjs';

const conf = (scriptSrc) =>
  `add_header Content-Security-Policy "default-src 'self'; script-src ${scriptSrc}; object-src 'none'" always;\n`;

// echo -n "alert(1)" | openssl dgst -sha256 -binary | base64
const ALERT_HASH = 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=';

test('hashes inline scripts and skips external ones', () => {
  const html = '<script>alert(1)</script><script type="module" src="/index.tsx"></script>';
  assert.deepEqual(inlineScriptHashes(html), [ALERT_HASH]);
});

test('reads only the sha256 sources of script-src', () => {
  assert.deepEqual(
    policyScriptHashes(conf(`'self' '${ALERT_HASH}' https://www.googletagmanager.com`)),
    [ALERT_HASH],
  );
});

test('a matching policy reports nothing', () => {
  const result = compareHashes([{ name: 'a.html', html: '<script>alert(1)</script>' }], conf(`'self' '${ALERT_HASH}'`));
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.stale, []);
});

test('an edited inline script is missing and the old hash is stale', () => {
  const result = compareHashes([{ name: 'a.html', html: '<script>alert(2)</script>' }], conf(`'self' '${ALERT_HASH}'`));
  assert.equal(result.missing.length, 1);
  assert.equal(result.missing[0].name, 'a.html');
  assert.deepEqual(result.stale, [ALERT_HASH]);
});

test('a config without a CSP header is an error, not a pass', () => {
  assert.throws(() => policyScriptHashes('add_header X-Frame-Options "DENY" always;'), /no Content-Security-Policy/);
});

test('the committed header config matches the committed index.html', () => {
  const indexHtml = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
  const result = compareHashes([{ name: 'index.html', html: readFileSync(indexHtml, 'utf8') }], readFileSync(HEADERS_CONF, 'utf8'));
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.stale, []);
});
