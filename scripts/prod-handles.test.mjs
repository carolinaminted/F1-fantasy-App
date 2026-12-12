import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHandles } from './prod-handles.mjs';

const records = [
  { kind: 'promoted', at: '2026-12-07T01:00:00Z', sha: 'f2f4d44aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
  { kind: 'promoted', at: '2026-12-09T03:33:23Z', sha: '5234ba9bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', from: 'lights-out-league-web-00019-qik' },
  { kind: 'portal-deployed', at: '2026-12-09T03:24:35Z', sha: '5234ba9bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
  { kind: 'data-plane-deployed', at: '2026-11-12T00:00:00Z', sha: '1c32b0acccccccccccccccccccccccccccccccc' },
  { kind: 'data-plane-deployed', at: '2026-12-09T03:26:52Z', sha: '5234ba9bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
  { kind: 'rules-deployed', at: '2026-11-12T23:30:00Z', sha: '1c32b0acccccccccccccccccccccccccccccccc', backup: '.backups/firestore-rules-formula-fantasy-1-2026-11-12T23-22-41Z.rules' },
];
// The 2026-12-09 rules file is a later dry-run's snapshot, not the ruleset before the last deploy.
const backups = ['portal-revisions-2026-12-09T03-13-31Z.txt', 'portal-revisions-2026-12-09T03-16-09Z.txt', 'portal-revisions-2026-12-10T00-00-00Z.txt','firestore-rules-formula-fantasy-1-2026-11-12T23-22-41Z.rules', 'firestore-rules-formula-fantasy-1-2026-12-09T03-13-53Z.rules', 'other.json'];
const now = new Date('2026-12-12T04:00:00Z');

test('the first line names the newest deploy note, which the owed gate compares', () => {
  const md = renderHandles({ records, web: { traffic: [] }, backups, now });
  assert.equal(md.split('\n')[0], '<!-- generated-from: 2026-12-09T03:33:23Z -->');
});

test('each surface shows what it serves and how to roll it back', () => {
  const md = renderHandles({ records, web: { traffic: [{ revisionName: 'lights-out-league-web-00021-cit', percent: 100 }] }, backups, now });
  assert.match(md, /\*\*Web\*\*.*`5234ba9` since 2026-12-09T03:33:23Z/);
  assert.match(md, /`lights-out-league-web-00021-cit` 100%/);
  assert.match(md, /previous promotion `f2f4d44`/);
  assert.match(md, /revision `lights-out-league-web-00019-qik`/);
  assert.match(md, /`\.backups\/portal-revisions-2026-12-09T03-16-09Z\.txt`/);
  assert.match(md, /\.\/deploy-data-plane\.sh --rollback-to 1c32b0a/);
  assert.match(md, /`\.backups\/firestore-rules-formula-fantasy-1-2026-11-12T23-22-41Z\.rules`/);
});

test('a failed gcloud read is shown, not fatal; a surface with no record says so', () => {
  const md = renderHandles({ records: records.filter((r) => r.kind !== 'rules-deployed'), web: { error: 'auth expired' }, backups: [], now });
  assert.match(md, /traffic unavailable \(auth expired\)/);
  assert.match(md, /\*\*Rules\*\*: no deploy note/);
});
