const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// checkRateLimit reads the caller's IP from request.rawRequest. Handed anything else, the IP resolves
// to 'unknown' and every caller shares one bucket: Season Control ran on a single season_ops_unknown
// budget of 5 calls for all admins and steps until 5c26bf7 ([ROLL-21]).
const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const calls = [...source.matchAll(/checkRateLimit\(([^,]*),/g)].map((m) => m[1].trim());

test('every checkRateLimit call passes the callable request itself', () => {
  assert.ok(calls.length >= 10, `found only ${calls.length} checkRateLimit calls; did the scan break?`);
  assert.deepEqual(calls.filter((arg) => arg !== 'request'), []);
});
