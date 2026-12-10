#!/usr/bin/env node
// Checks firestore.rules against scripts/rules-cases.mjs with the Firebase Rules API test method.
// Evaluation only: nothing is deployed and no Firestore data is read or written.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PROJECT, buildRequestBody, compareResults, validateCases } from './rules-test-lib.mjs';
import cases from './rules-cases.mjs';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const account = flag('--account');
if (!account) {
  console.error('usage: node scripts/rules-test.mjs --account <gcloud account> [--rules firestore.rules] [--only <substring>]');
  process.exit(2);
}
const only = flag('--only');
const selected = only ? cases.filter((row) => row[0].includes(only)) : cases;
validateCases(selected);

const token = execFileSync('gcloud', ['auth', 'print-access-token', '--account', account], { encoding: 'utf8' }).trim();
const source = readFileSync(flag('--rules') || 'firestore.rules', 'utf8');

const BATCH = 50;
let failures = 0;
let evalErrors = 0;
for (let i = 0; i < selected.length; i += BATCH) {
  const batch = selected.slice(i, i + BATCH);
  const res = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'x-goog-user-project': PROJECT },
    body: JSON.stringify(buildRequestBody(source, batch)),
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`Rules API ${res.status}:`, JSON.stringify(body.error ?? body, null, 2));
    process.exit(1);
  }
  const errors = (body.issues || []).filter((issue) => issue.severity === 'ERROR');
  (body.issues || []).forEach((issue) => console.error(`${issue.severity}: ${issue.description} (line ${issue.sourcePosition?.line})`));
  if (errors.length) process.exit(1);
  for (const row of compareResults(batch, body)) {
    if (!row.ok) failures += 1;
    if (row.error) evalErrors += 1;
    console.log(`${row.ok ? 'pass' : row.error ? 'ERROR' : 'FAIL'}  ${row.expect.padEnd(5)}  ${row.name}${!row.ok && row.detail ? `  — ${row.detail}` : ''}`);
  }
}
console.log(`\n${selected.length - failures}/${selected.length} cases as expected${evalErrors ? ` (${evalErrors} with an evaluation error)` : ''}`);
process.exit(failures ? 1 : 0);
