import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const WARNING = 'components/SessionWarningModal.tsx';

const sources = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
  const path = `${dir}/${entry.name}`;
  if (entry.isDirectory()) return sources(path);
  return path.endsWith('.tsx') ? [path] : [];
});

// Every full-screen scrim in the app, as [file:line, z-index].
const scrims = ['App.tsx', ...sources('components')].flatMap((path) =>
  readFileSync(join(root, path), 'utf8').split('\n').flatMap((line, i) => {
    const z = line.includes('glass-scrim') && line.includes('fixed inset-0') && line.match(/\bz-\[(\d+)\]/);
    return z ? [{ path, where: `${path}:${i + 1}`, z: Number(z[1]) }] : [];
  }));

// The idle warning ignores activity while it shows, so its button is the only way to stay signed
// in. Under another scrim the button cannot be tapped, and the member is signed out unwarned.
test('the session warning sits above every other scrim overlay', () => {
  const warning = scrims.find((s) => s.path === WARNING);
  assert.ok(warning, 'the session warning scrim was not found');
  const others = scrims.filter((s) => s.path !== WARNING);
  assert.ok(others.length > 5, 'the overlay scan found too few scrims to mean anything');
  const above = others.filter((s) => s.z >= warning.z).map((s) => `${s.where} (z-${s.z})`);
  assert.deepEqual(above, [], `at or above the warning (z-${warning.z})`);
});
