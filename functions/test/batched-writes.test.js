const test = require('node:test');
const assert = require('node:assert/strict');
const { commitInBatches, MAX_BATCH_WRITES } = require('../batched-writes');

const recordingDb = ({ failOnCommit } = {}) => {
  const commits = [];
  return {
    commits,
    batch: () => {
      const sets = [];
      return {
        set: (ref, data, options) => { sets.push({ ref, data, options }); },
        commit: async () => {
          if (failOnCommit === commits.length + 1) throw new Error('commit failed');
          commits.push(sets);
        },
      };
    },
  };
};
const writes = (n) => Array.from({ length: n }, (_, i) => ({ ref: `public_users/u${i}`, data: { rank: i + 1 }, options: { merge: true } }));

test('a WriteBatch holds at most 500 writes', () => {
  assert.equal(MAX_BATCH_WRITES, 500);
});

test('up to 500 writes commit as one batch, so a league that size still updates atomically', async () => {
  const db = recordingDb();
  await commitInBatches(db, writes(500));
  assert.deepEqual(db.commits.map((c) => c.length), [500]);
});

test('more than 500 writes split into batches of at most 500, in order', async () => {
  const db = recordingDb();
  await commitInBatches(db, writes(1201));
  assert.deepEqual(db.commits.map((c) => c.length), [500, 500, 201]);
  assert.equal(db.commits[2].at(-1).ref, 'public_users/u1200');
});

test('each write keeps its options, and a write without options is a plain set', async () => {
  const db = recordingDb();
  await commitInBatches(db, [{ ref: 'a', data: { x: 1 }, options: { merge: true } }, { ref: 'b', data: { y: 2 } }]);
  assert.deepEqual(db.commits[0], [{ ref: 'a', data: { x: 1 }, options: { merge: true } }, { ref: 'b', data: { y: 2 }, options: undefined }]);
});

test('a failed commit rejects and no later batch is attempted', async () => {
  const db = recordingDb({ failOnCommit: 2 });
  await assert.rejects(commitInBatches(db, writes(1201)), /commit failed/);
  assert.equal(db.commits.length, 1);
});

test('no writes, no commit', async () => {
  const db = recordingDb();
  await commitInBatches(db, []);
  assert.equal(db.commits.length, 0);
});
