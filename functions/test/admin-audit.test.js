const test = require('node:test');
const assert = require('node:assert/strict');
const { auditAdminAction, logAdminActionServer } = require('../auth-guards');

const FieldValue = { serverTimestamp: () => 'NOW' };
const recordingLogger = () => {
  const lines = [];
  return {
    lines,
    info: (message, fields) => lines.push({ level: 'info', message, fields }),
    error: (message, fields) => lines.push({ level: 'error', message, fields }),
  };
};
const fakeDb = ({ fail } = {}) => {
  const rows = [];
  return {
    rows,
    collection: (name) => ({
      add: async (data) => {
        if (fail) throw new Error(fail);
        rows.push({ collection: name, data });
      },
    }),
  };
};
const actor = { uid: 'a', token: { name: 'Alice', email: 'a@example.com', admin: true } };

test('auditAdminAction writes an admin_logs row and an admin_action event', async () => {
  const db = fakeDb();
  const logger = recordingLogger();
  await auditAdminAction({ db, FieldValue, logger }, actor, {
    action: 'manual_leaderboard_sync', changes: 'Recalculated the leaderboard for 40 members', usersProcessed: 40,
  });
  assert.deepEqual(db.rows, [{
    collection: 'admin_logs',
    data: {
      usersProcessed: 40,
      adminId: 'a',
      adminName: 'Alice',
      action: 'manual_leaderboard_sync',
      changes: 'Recalculated the leaderboard for 40 members',
      source: 'server',
      timestamp: 'NOW',
    },
  }]);
  assert.deepEqual(logger.lines, [{
    level: 'info',
    message: 'admin_action',
    fields: { usersProcessed: 40, event: 'admin_action', action: 'manual_leaderboard_sync', uid: 'a' },
  }]);
});

test('auditAdminAction survives a failed audit write and logs why', async () => {
  const logger = recordingLogger();
  await auditAdminAction({ db: fakeDb({ fail: 'quota exceeded' }), FieldValue, logger }, actor, {
    action: 'season_conclude', changes: 'Season 2026: succeeded', seasonId: '2026', ok: true,
  });
  assert.deepEqual(logger.lines.map((l) => l.message), ['admin_action', 'admin_audit_write_failed']);
  assert.deepEqual(logger.lines[1].fields, {
    event: 'admin_audit_write_failed', action: 'season_conclude', uid: 'a', error: 'quota exceeded',
  });
});

test('caller fields cannot overwrite the actor, the action or the timestamp', async () => {
  const db = fakeDb();
  const logger = recordingLogger();
  await auditAdminAction({ db, FieldValue, logger }, actor, {
    action: 'set_admin_role', changes: 'Granted admin for m', uid: 'forged', adminId: 'forged', adminName: 'forged', event: 'forged', timestamp: 'then',
  });
  const row = db.rows[0].data;
  assert.equal(row.adminId, 'a');
  assert.equal(row.adminName, 'Alice');
  assert.equal(row.timestamp, 'NOW');
  assert.equal(row.source, 'server');
  assert.equal(logger.lines[0].fields.uid, 'a');
  assert.equal(logger.lines[0].fields.event, 'admin_action');
});

test('logAdminActionServer falls back from the display name to the email to the uid', async () => {
  const names = [];
  for (const token of [{ name: 'Alice', email: 'a@example.com' }, { email: 'a@example.com' }, {}]) {
    const db = fakeDb();
    await logAdminActionServer(db, FieldValue, { uid: 'a', token }, { action: 'x', changes: 'y' });
    names.push(db.rows[0].data.adminName);
  }
  assert.deepEqual(names, ['Alice', 'a@example.com', 'a']);
});
