import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docAccess } from './databaseManagerAccess.ts';

test('core scoring data in app_state is read-only here', () => {
  for (const id of ['race_results', 'scoring_config', 'entities', 'event_schedules', 'season_calendar', 'cancelled_events', 'pick_trends']) {
    const a = docAccess('app_state', id);
    assert.equal(a.canSave, false, id);
    assert.equal(a.canDelete, false, id);
    assert.ok(a.note, id);
  }
});

test('other app_state documents stay editable for emergency fixes', () => {
  for (const id of ['maintenance', 'form_locks', 'general_announcement', 'results_announcement', 'league_config']) {
    assert.deepEqual(docAccess('app_state', id), { canSave: true, canDelete: true }, id);
  }
});

test('standings rows are the scorer\'s: read-only, with Delete member as the way to remove one', () => {
  const a = docAccess('public_users', 'u1');
  assert.equal(a.canSave, false);
  assert.equal(a.canDelete, false);
  assert.match(a.note ?? '', /Delete member/);
});

test('admin_logs is read-only and the server-written collections are delete-only, as the rules allow', () => {
  assert.deepEqual({ ...docAccess('admin_logs', 'x'), note: undefined }, { canSave: false, canDelete: false, note: undefined });
  for (const c of ['email_verifications', 'rate_limits_ip']) {
    const a = docAccess(c, 'x');
    assert.equal(a.canSave, false, c);
    assert.equal(a.canDelete, true, c);
  }
});

test('members, picks, invites and dues stay fully editable', () => {
  for (const c of ['users', 'userPicks', 'invitation_codes', 'dues_payments']) {
    assert.deepEqual(docAccess(c, 'x'), { canSave: true, canDelete: true }, c);
  }
});
