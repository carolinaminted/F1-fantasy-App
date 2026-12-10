import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every surface goes through a glass material utility (DESIGN.md, Material). This test finds
 * hand-rolled surface classes in components/ and App.tsx, translucent or solid. NOT_YET_SWEPT is the honest to-do
 * list: a listed file must still contain one (so the list only shrinks), and an unlisted file
 * must contain none. It is empty when the redesign is complete.
 */
const ROOT = new URL('..', import.meta.url).pathname;
const SURFACE = /bg-accent-gray\/\d+|bg-carbon-black\/\d+|backdrop-blur|bg-carbon-fiber/;
// A solid surface token hides the light field as surely as a translucent one. A line keeps one
// only with a `glass:solid` note on it or the line above (the canvas itself, an opaque
// transition), or on a native <option>, whose popup the OS paints.
const SOLID = /(?<![\w-])bg-(?:carbon-black|accent-gray)(?![\w/-])/;

const NOT_YET_SWEPT = new Set<string>([
  'components/AdminAnnouncementsPage.tsx',
  'components/AdminInvitationPage.tsx',
  'components/AdminPage.tsx',
  'components/AdminUserProfileView.tsx',
  'components/AuthScreen.tsx',
  'components/DatabaseManagerPage.tsx',
  'components/DevUiGallery.tsx',
  'components/EasterEgg.tsx',
  'components/ErrorBoundary.tsx',
  'components/LoadingSkeleton.tsx',
  'components/ManageEntitiesPage.tsx',
  'components/ManageSchedulePage.tsx',
  'components/ManageUsersPage.tsx',
  'components/RedFlagScreen.tsx',
  'components/ResultsForm.tsx',
  'components/ResultsManagerPage.tsx',
  'components/ScoringSettingsPage.tsx',
  'components/SessionWarningModal.tsx',
  'components/admin/AdminToolShell.tsx',
  'components/admin/ConfirmModal.tsx',
  'components/admin/Toggle.tsx',
]);

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'liquid-glass' ? [] : walk(p);
    return /\.(tsx?|jsx?)$/.test(name) ? [p] : [];
  });

const files = [...walk(join(ROOT, 'components')), join(ROOT, 'App.tsx')].map(p => relative(ROOT, p));
const hasSolid = (src: string) => {
  const lines = src.split('\n');
  return lines.some((line, i) =>
    SOLID.test(stripComments(line)) && !line.includes('<option') && !`${lines[i - 1] ?? ''}${line}`.includes('glass:solid'));
};

const offending = files.filter(f => {
  const src = readFileSync(join(ROOT, f), 'utf8');
  return SURFACE.test(stripComments(src)) || hasSolid(src);
});

test('no hand-rolled surface outside the not-yet-swept list', () => {
  const stray = offending.filter(f => !NOT_YET_SWEPT.has(f));
  assert.deepEqual(stray, [], 'Use a glass material utility (see the sweep rules in the plan)');
});

test('the not-yet-swept list only names files that still need sweeping', () => {
  const done = [...NOT_YET_SWEPT].filter(f => !offending.includes(f));
  assert.deepEqual(done, [], 'Remove these from NOT_YET_SWEPT: they are clean now');
});
