import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const conf = readFileSync(fileURLToPath(new URL('../nginx.conf', import.meta.url)), 'utf8');
const assets = conf.match(/location \^~ \/assets\/ \{[^}]*\}/)[0];
const cacheControl = assets.split('\n').find((line) => line.includes('Cache-Control'));

test('hashed assets are cached for a year', () => {
  assert.match(cacheControl, /"public, max-age=31536000, immutable"/);
});

// nginx adds a header to error responses only when the directive ends in `always`. With it, the 404
// for a chunk that is missing right now (an open tab from another build) is kept for a year, and
// stays wrong after a rollback brings the file back.
test('a missing asset\'s 404 is not cached with them', () => {
  assert.doesNotMatch(cacheControl, /\balways\s*;/);
});
