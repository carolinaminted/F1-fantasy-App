import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every surface goes through a glass material utility (DESIGN.md, Material). This test finds
 * hand-rolled surface classes in components/ and App.tsx. NOT_YET_SWEPT is the honest to-do
 * list: a listed file must still contain one (so the list only shrinks), and an unlisted file
 * must contain none. It is empty when the redesign is complete.
 */
const ROOT = new URL('..', import.meta.url).pathname;
const SURFACE = /bg-accent-gray\/\d+|bg-carbon-black\/\d+|backdrop-blur|bg-carbon-fiber/;

const NOT_YET_SWEPT = new Set<string>([
  'App.tsx',
  'components/AdminAnnouncementsPage.tsx',
  'components/AdminPage.tsx',
  'components/AdminUserProfileView.tsx',
  'components/AuthScreen.tsx',
  'components/Dashboard.tsx',
  'components/DatabaseManagerPage.tsx',
  'components/DevUiGallery.tsx',
  'components/EasterEgg.tsx',
  'components/ErrorBoundary.tsx',
  'components/ExecutiveDashboardView.tsx',
  'components/LeaderboardPage.tsx',
  'components/ManageSchedulePage.tsx',
  'components/ManageUsersPage.tsx',
  'components/PicksForm.tsx',
  'components/PointsTransparency.tsx',
  'components/ProfilePage.tsx',
  'components/RedFlagScreen.tsx',
  'components/ResultsForm.tsx',
  'components/ResultsManagerPage.tsx',
  'components/SchedulePage.tsx',
  'components/ScoringSettingsPage.tsx',
  'components/SessionWarningModal.tsx',
  'components/Toast.tsx',
  'components/admin/AdminToolShell.tsx',
  'components/league/DuesStatus.tsx',
  'components/league/SeasonPodium.tsx',
  'components/picks/OptionSheet.tsx',
  'components/picks/SlotCard.tsx',
  'components/picks/SlotGroup.tsx',
  'components/profile/AccountMenu.tsx',
  'components/profile/EditProfileForm.tsx',
  'components/profile/HistoryList.tsx',
  'components/showcase/CategoryBreakdown.tsx',
  'components/showcase/GapLadder.tsx',
  'components/standings/ConstructorPodium.tsx',
  'components/standings/EntityPointsView.tsx',
  'components/ui/ThemeSwitch.tsx',
  'components/ui/SegmentedControl.tsx',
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
const offending = files.filter(f => SURFACE.test(stripComments(readFileSync(join(ROOT, f), 'utf8'))));

test('no hand-rolled surface outside the not-yet-swept list', () => {
  const stray = offending.filter(f => !NOT_YET_SWEPT.has(f));
  assert.deepEqual(stray, [], 'Use a glass material utility (see the sweep rules in the plan)');
});

test('the not-yet-swept list only names files that still need sweeping', () => {
  const done = [...NOT_YET_SWEPT].filter(f => !offending.includes(f));
  assert.deepEqual(done, [], 'Remove these from NOT_YET_SWEPT: they are clean now');
});
