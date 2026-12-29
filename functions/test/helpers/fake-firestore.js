/**
 * A minimal in-memory Firestore for season-ops, submitPicks and registration tests. Documents live
 * in a Map keyed by full path. Supports only what those use: doc(path), collection(path), get() on
 * both, collection(path).where(field, '==', value).get(), doc set (with merge or top-level mergeFields), create, update and delete, bulkWriter()
 * set/delete/close, and runTransaction() get/set/update/delete.
 */
const clone = (v) => (v === undefined ? v : structuredClone(v));

/** Stands in for FieldValue.delete(): an update that carries it removes the field. */
const DELETE = Symbol('FieldValue.delete');
const applyUpdate = (existing, data) => {
  const next = { ...existing };
  Object.entries(data).forEach(([k, v]) => { if (v === DELETE) delete next[k]; else next[k] = clone(v); });
  return next;
};

const fakeFirestore = (seed = {}) => {
  const docs = new Map(Object.entries(seed).map(([p, d]) => [p, clone(d)]));

  const docRef = (path) => ({
    path,
    id: path.split('/').pop(),
    get: async () => snap(path),
    set: async (data, opts) => {
      const existing = docs.get(path) || {};
      if (opts?.mergeFields) {
        const next = { ...existing };
        opts.mergeFields.forEach((field) => { next[field] = clone(data[field]); });
        docs.set(path, next);
        return;
      }
      docs.set(path, opts?.merge ? { ...existing, ...clone(data) } : clone(data));
    },
    create: async (data) => {
      if (docs.has(path)) throw Object.assign(new Error(`create of existing doc ${path}`), { code: 6 });
      docs.set(path, clone(data));
    },
    update: async (data) => {
      if (!docs.has(path)) throw new Error(`update of missing doc ${path}`);
      docs.set(path, applyUpdate(docs.get(path), data));
    },
    delete: async () => { docs.delete(path); },
  });

  const snap = (path) => ({
    id: path.split('/').pop(),
    ref: docRef(path),
    exists: docs.has(path),
    data: () => clone(docs.get(path)),
  });

  const childPaths = (path) => {
    const depth = path.split('/').length + 1;
    return [...docs.keys()].filter((p) => p.startsWith(`${path}/`) && p.split('/').length === depth);
  };
  const collectionRef = (path) => ({
    path,
    get: async () => {
      const hits = childPaths(path);
      return { docs: hits.map(snap), size: hits.length };
    },
    where: (field, op, value) => {
      if (op !== '==') throw new Error(`fake where supports only ==, got ${op}`);
      return {
        get: async () => {
          const hits = childPaths(path).filter((p) => docs.get(p)[field] === value);
          return { docs: hits.map(snap), size: hits.length, empty: hits.length === 0 };
        },
      };
    },
  });

  return {
    docs,
    doc: docRef,
    collection: collectionRef,
    // As the real BulkWriter: each write has its own promise, which settles once close() sends it.
    bulkWriter: () => {
      const ops = [];
      const queue = (apply) => new Promise((resolve) => { ops.push(() => { apply(); resolve(); }); });
      return {
        set: (ref, data) => queue(() => docs.set(ref.path, clone(data))),
        delete: (ref) => queue(() => docs.delete(ref.path)),
        close: async () => { ops.forEach((op) => op()); },
      };
    },
    // Reads go straight through; writes are buffered and applied only once the callback resolves,
    // so a refusal thrown inside it leaves the store untouched, as a real transaction would.
    runTransaction: async (fn) => {
      const writes = [];
      const result = await fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => { writes.push(() => ref.set(data, opts)); },
        update: (ref, data) => {
          writes.push(() => {
            if (!docs.has(ref.path)) throw new Error(`update of missing doc ${ref.path}`);
            docs.set(ref.path, applyUpdate(docs.get(ref.path), data));
          });
        },
        delete: (ref) => { writes.push(() => docs.delete(ref.path)); },
      });
      for (const write of writes) await write();
      return result;
    },
  };
};

/**
 * Makes every BulkWriter write to `path` fail the way the real one does: the write's own promise
 * rejects, the document is left as it was, and close() still resolves. A write promise nobody
 * awaits is not an unhandled rejection there either.
 */
const failBulkWritesTo = (db, path) => {
  const realBulk = db.bulkWriter;
  db.bulkWriter = () => {
    const writer = realBulk();
    const orFail = (op) => (ref, data) => {
      if (ref.path !== path) return op(ref, data);
      const failed = Promise.reject(new Error(`write to ${path} failed`));
      failed.catch(() => {});
      return failed;
    };
    return { ...writer, set: orFail(writer.set), delete: orFail(writer.delete) };
  };
};

module.exports = { fakeFirestore, failBulkWritesTo, DELETE };
