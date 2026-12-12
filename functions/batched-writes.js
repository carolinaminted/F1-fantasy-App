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

module.exports = { commitInBatches, MAX_BATCH_WRITES };
