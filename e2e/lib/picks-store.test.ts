import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './paths.ts';
import { B_TEAM_LIMIT, withoutTime } from './picks-store.ts';

test('the Class B team budget mirrors constants.ts USAGE_LIMITS', () => {
  const src = readFileSync(join(REPO_ROOT, 'constants.ts'), 'utf8');
  assert.match(src, new RegExp(`\\[EntityClass\\.B\\]: \\{ teams: ${B_TEAM_LIMIT},`));
});

test('withoutTime ignores the time and the key order, and nothing else', () => {
  assert.equal(withoutTime({ bTeam: 'x', aTeams: ['a', 'b'], submittedAt: 1 }), withoutTime({ aTeams: ['a', 'b'], submittedAt: 2, bTeam: 'x' }));
  assert.notEqual(withoutTime({ bTeam: 'x' }), withoutTime({ bTeam: 'y' }));
});
