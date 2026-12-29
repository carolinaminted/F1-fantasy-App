// Firestore refuses a WriteBatch of more than 500 writes. Up to that size this is one atomic commit,
// as before [C-3]; beyond it, earlier batches stay written if a later one fails, and the next
// recalculation rewrites every row anyway.
const MAX_BATCH_WRITES = 500;

const commitInBatches = async (db, writes, size = MAX_BATCH_WRITES) => {
  for (let i = 0; i < writes.length; i += size) {
    const batch = db.batch();
    writes.slice(i, i + size).forEach(({ ref, data, options }) => batch.set(ref, data, options));
    await batch.commit();
  }
};

/**
 * Closes a BulkWriter and throws if any of its writes failed. close() resolves either way: a
 * failed write only rejects the promise that write returned, so each one has to be looked at.
 */
const closeBulkWriter = async (writer, writes) => {
  const [results] = await Promise.all([Promise.allSettled(writes), writer.close()]);
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) {
    const first = failed[0].reason;
    throw new Error(`${failed.length} of ${writes.length} writes failed; the first: ${first?.message ?? first}`);
  }
};

module.exports = { commitInBatches, closeBulkWriter, MAX_BATCH_WRITES };
