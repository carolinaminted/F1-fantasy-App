const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// firebase-admin 14 removed the namespaced API. A call like admin.firestore() inside a handler passes
// the load check and every other test, and fails only when the function runs.
const root = path.join(__dirname, '..');

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'test' ? [] : sourceFiles(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });

const files = sourceFiles(root);

const offences = (pattern) =>
  files.flatMap((file) =>
    fs.readFileSync(file, 'utf8').split('\n').flatMap((line, index) =>
      pattern.test(line) ? [`${path.relative(root, file)}:${index + 1}: ${line.trim()}`] : []));

test('the scan covers the entry point, the sibling modules, season-ops and scripts', () => {
  const relative = files.map((file) => path.relative(root, file));
  for (const expected of ['index.js', 'admin-role.js', 'season-ops/archive.js', 'scripts/seed-season.js']) {
    assert.ok(relative.includes(expected), `${expected} was not scanned`);
  }
  assert.equal(relative.filter((file) => file.startsWith('node_modules/') || file.startsWith('test/')).length, 0);
});

test('no runtime file requires the bare firebase-admin package', () => {
  assert.deepEqual(offences(/\brequire\(\s*(["'])firebase-admin\1\s*\)/), []);
});

test('no runtime file calls the namespaced Admin API', () => {
  assert.deepEqual(
    offences(/(?<![\w$.])admin\s*\.\s*(firestore|auth|initializeApp|app|credential|database|storage|messaging)\b/),
    [],
  );
});
