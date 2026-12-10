import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments, sweptFiles, exemptLine, WIDE, PERMANENT_LINES, wideHits } from './glassSweep.ts';

/**
 * Every surface goes through a glass material utility (DESIGN.md, Material). This test finds
 * hand-rolled surface classes in components/ and App.tsx, translucent or solid. An unlisted file
 * must contain none; a file in NOT_YET_SWEPT must still contain one, so the list can only shrink.
 */
const ROOT = new URL('..', import.meta.url).pathname;
const SURFACE = /bg-accent-gray\/\d+|bg-carbon-black\/\d+|backdrop-blur|bg-carbon-fiber/;
// A solid surface token hides the light field as surely as a translucent one. A line keeps one
// only with a `glass:solid` note on it or the line above (the canvas itself, an opaque
// transition), or on a native <option>, whose popup the OS paints.
const SOLID = /(?<![\w-])bg-(?:carbon-black|accent-gray)(?![\w/-])/;

// Empty: every surface is a material. A new entry here is a regression.
const NOT_YET_SWEPT = new Set<string>([]);

const files = sweptFiles(ROOT);
const hasSolid = (src: string) => {
  const lines = src.split('\n');
  return lines.some((line, i) => SOLID.test(stripComments(line)) && !exemptLine(lines, i));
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

// ── The wide sweep (v2 rollout spec, section 2, Guard) ──
test('the wide sweep catches the fills the rollout names, and only those', () => {
  for (const cls of ['bg-black/20', 'bg-white/5', 'bg-pure-white/[0.07]', 'bg-elev-1', 'bg-[#008CFF]',
    'bg-red-900/30', 'bg-amber-900/30', 'bg-indigo-900/90', 'hover:bg-pure-white/10']) {
    assert.ok(WIDE.test(`className="${cls}"`), cls);
  }
  for (const cls of ['bg-primary-red/10', 'bg-green-500/10', 'text-white/50', 'border-pure-white/10',
    'bg-pure-white', 'from-black/20', 'glass-dense']) {
    assert.ok(!WIDE.test(`className="${cls}"`), cls);
  }
});

// Shrinks batch by batch: converting a page deletes that page's entries. Keyed by the start of the
// trimmed line rather than a line number, which drifts with every edit above it.
const ALLOWLIST: [file: string, substring: string][] = [
  ["components/AdminAnnouncementsPage.tsx","className=\"mt-2 rounded-lg border border-pure-white/15 px-4 py-2 text-[11px] font-bold uppercase tra"],
  ["components/AdminAnnouncementsPage.tsx","<div className=\"bg-green-900/20 border border-green-500/30 rounded-xl p-6 mb-6 text-center md:text-l"],
  ["components/AdminInvitationPage.tsx","className=\"w-full rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2.5 text-xs font-bo"],
  ["components/AdminUserProfileView.tsx","<div className=\"rounded-xl border border-pure-white/10 bg-pure-white/5 p-4\">"],
  ["components/AdminUserProfileView.tsx","<div className=\"p-4 bg-pure-white/5 rounded-xl border border-pure-white/5 space-y-3\">"],
  ["components/AuthScreen.tsx","<div className=\"bg-red-900/30 border border-primary-red/50 rounded-lg p-4 text-center animate-pulse\""],
  ["components/Dashboard.tsx","<div className=\"h-4 w-40 rounded bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","<div className=\"h-10 w-64 max-w-full rounded bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","<div className=\"h-4 w-48 rounded bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","<div className=\"h-16 rounded-xl bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","<div className=\"h-12 rounded-xl bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","isYou ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : ''"],
  ["components/Dashboard.tsx","<div className=\"w-6 h-4 rounded bg-pure-white/10\" />"],
  ["components/Dashboard.tsx","<div className=\"h-4 flex-1 rounded bg-pure-white/10\" style={{ maxWidth: `${70 - i * 6}%` }} />"],
  ["components/Dashboard.tsx","<div className=\"w-12 h-4 rounded bg-pure-white/10\" />"],
  ["components/DatabaseManagerPage.tsx","let colorClasses = \"bg-pure-white/10 text-highlight-silver border-pure-white/20\";"],
  ["components/DatabaseManagerPage.tsx","colorClasses = \"bg-pure-white/15 text-pure-white border-pure-white/40\";"],
  ["components/DatabaseManagerPage.tsx","<span className=\"font-mono font-bold px-2 py-0.5 rounded bg-pure-white/5 border border-pure-white/10"],
  ["components/DatabaseManagerPage.tsx","className=\"p-2 hover:bg-pure-white/10 rounded-full transition-colors text-highlight-silver hover:tex"],
  ["components/DatabaseManagerPage.tsx","className=\"group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 rounded-lg md:ro"],
  ["components/DatabaseManagerPage.tsx","className=\"bg-pure-white/10 hover:bg-pure-white/20 text-pure-white rounded-full p-2 transition-color"],
  ["components/DatabaseManagerPage.tsx","<div className=\"flex-1 bg-elev-3 p-0 relative overflow-hidden flex flex-col\">"],
  ["components/DatabaseManagerPage.tsx","<p className=\"text-xs font-bold text-red-500 bg-red-900/20 px-3 py-2 rounded border border-red-500/3"],
  ["components/DatabaseManagerPage.tsx","className=\"px-4 py-3 md:py-2 bg-red-900/20 hover:bg-red-900/40 text-red-500 font-bold rounded-lg bor"],
  ["components/ExecutiveDashboardView.tsx","<span className={`rounded bg-black/40 px-1.5 py-0.5 ${NUMERIC}`}>"],
  ["components/LeaderboardPage.tsx","<span className=\"text-[9px] bg-pure-white/10 px-1.5 py-0.5 rounded-full text-highlight-silver ml-1 f"],
  ["components/LeaderboardPage.tsx","<div className=\"relative flex items-center justify-center p-4 border-b border-pure-white/10 bg-pure-"],
  ["components/LeaderboardPage.tsx","className=\"absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:bg-pure-white/10 rounded-full text-hi"],
  ["components/LoadingSkeleton.tsx","<div className={`animate-pulse bg-pure-white/5 rounded ${className}`} />"],
  ["components/LoadingSkeleton.tsx","<div className={`animate-pulse rounded-full bg-pure-white/10 ${className}`} />"],
  ["components/LoginTransition.tsx","<div className=\"h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-pure-white/10\">"],
  ["components/ManageEntitiesPage.tsx",": 'border-pure-white/15 bg-pure-white/5 text-highlight-silver'"],
  ["components/ManageEntitiesPage.tsx","className=\"whitespace-nowrap rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2 text-["],
  ["components/ManageSchedulePage.tsx","className=\"shrink-0 rounded border border-pure-white/10 bg-pure-white/5 px-2 py-1 text-[11px] font-b"],
  ["components/ManageSchedulePage.tsx","<span className=\"text-xs font-normal text-highlight-silver bg-pure-white/5 px-2 py-0.5 rounded\">Roun"],
  ["components/ManageSchedulePage.tsx","<button onClick={onClose} className=\"p-2 hover:bg-pure-white/10 rounded-full text-highlight-silver h"],
  ["components/ManageSchedulePage.tsx","<div className=\"grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 bg-pure-white/5 p-4 rounded-xl borde"],
  ["components/PicksForm.tsx","className=\"bg-primary-red hover:opacity-90 text-on-primary font-bold py-2 px-6 rounded-lg disabled:b"],
  ["components/PicksForm.tsx","<div className=\"flex flex-col items-center justify-center py-2 md:py-0 md:px-6 z-10 border-y md:bord"],
  ["components/PicksForm.tsx","<div className=\"text-center bg-pure-white/5 p-2 rounded-lg md:bg-transparent md:p-0 flex flex-col it"],
  ["components/PicksForm.tsx","<div className=\"lg:col-span-2 bg-amber-900/30 border border-amber-500/50 rounded-lg p-4 flex items-s"],
  ["components/PicksForm.tsx","<div className=\"w-12 h-1.5 bg-pure-white/20 rounded-full\"></div>"],
  ["components/PicksForm.tsx","${!showColor && !isSelected && !disabled ? 'border-pure-white/10 bg-pure-white/5 hover:border-highli"],
  ["components/PointsTransparency.tsx","<div className={`relative flex flex-col items-center justify-center p-2 md:p-3 rounded-xl border tra"],
  ["components/PointsTransparency.tsx","<div className={`px-4 py-3.5 flex items-center gap-3 border-b border-pure-white/5 bg-pure-white/5 sh"],
  ["components/PointsTransparency.tsx","<div className={`p-2 rounded-lg ${headerColor || 'bg-pure-white/5 text-pure-white'}`}>"],
  ["components/PointsTransparency.tsx","headerColor=\"bg-pure-white/10 text-pure-white\""],
  ["components/ProfilePage.tsx","<li key={e.id} className=\"flex items-center justify-between rounded border border-pure-white/5 bg-pu"],
  ["components/ResultsForm.tsx","className=\"w-full mb-4 p-3 rounded-lg border border-dashed border-accent-gray bg-pure-white/5 hover:"],
  ["components/ResultsForm.tsx","<div className=\"bg-pure-white/5 rounded-lg p-3 md:p-4\">"],
  ["components/ResultsForm.tsx","? 'bg-pure-white/10 text-pure-white border-b-transparent'"],
  ["components/ResultsForm.tsx",": 'bg-pure-white/5 text-highlight-silver hover:bg-pure-white/10'"],
  ["components/ResultsForm.tsx","? 'bg-red-900/20 border-primary-red text-primary-red hover:bg-primary-red hover:text-white'"],
  ["components/ResultsForm.tsx",": 'bg-green-900/20 border-green-500 text-green-500 hover:bg-green-500 hover:text-white'"],
  ["components/ResultsForm.tsx","<section className=\"bg-pure-white/5 rounded-xl p-4 md:p-6 border border-pure-white/5 flex flex-col m"],
  ["components/ResultsForm.tsx","<div className=\"bg-pure-white/5 border-x border-b border-pure-white/5 p-4 md:p-6 rounded-b-xl mb-6\">"],
  ["components/ResultsForm.tsx","<div className=\"w-12 h-1.5 bg-pure-white/20 rounded-full\"></div>"],
  ["components/ResultsForm.tsx","<div className=\"w-16 h-16 bg-yellow-900/30 rounded-full flex items-center justify-center mx-auto mb-"],
  ["components/ResultsForm.tsx","className=\"w-full bg-transparent hover:bg-pure-white/5 text-highlight-silver font-bold py-3 px-6 rou"],
  ["components/ResultsManagerPage.tsx","<div className=\"flex flex-1 flex-col justify-between gap-3 rounded-xl border border-pure-white/10 bg"],
  ["components/ResultsManagerPage.tsx","className=\"flex items-center justify-center gap-2 rounded-lg border border-pure-white/15 bg-pure-whi"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/10 text-pure-white shadow-md border border-pure-white/20'"],
  ["components/SchedulePage.tsx","<div className=\"flex flex-col items-center justify-center py-12 text-center p-6 bg-black/30 rounded-"],
  ["components/SchedulePage.tsx","<div className=\"flex bg-pure-white/5 border-b border-pure-white/10 px-2 gap-1 overflow-x-auto no-scr"],
  ["components/SchedulePage.tsx","<div className=\"bg-black/20 overflow-y-auto max-h-[50vh] custom-scrollbar relative\">"],
  ["components/SchedulePage.tsx","<tr key={index} className=\"hover:bg-pure-white/5 transition-colors group\">"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-red-500/40 opacity-85'"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-emerald-500/30'"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-primary-red/60 shadow-[0_0_20px_rgba(218,41,28,0.2)]'"],
  ["components/SchedulePage.tsx",": 'bg-pure-white/5'"],
  ["components/ScoringSettingsPage.tsx","className=\"text-highlight-silver/50 hover:text-primary-red transition-colors -mt-1 -mr-1 p-2 rounded"],
  ["components/ScoringSettingsPage.tsx","className={`w-full text-left px-4 py-4 hover:bg-pure-white/5 flex items-center justify-between trans"],
  ["components/ScoringSettingsPage.tsx","<div key={idx} className=\"flex flex-col items-center bg-pure-white/5 rounded-lg p-2 border border-pu"],
  ["components/SessionWarningModal.tsx","className=\"w-full bg-transparent hover:bg-pure-white/5 text-highlight-silver font-bold py-3 px-6 rou"],
  ["components/admin/ConfirmModal.tsx","info:    { button: 'bg-pure-white/15 hover:bg-pure-white/25 text-pure-white', accent: 'text-highligh"],
  ["components/admin/useUnsavedChanges.tsx","className=\"rounded-lg border border-pure-white/20 px-3 py-1.5 text-[11px] font-bold uppercase tracki"],
  ["components/league/DuesStatus.tsx","className=\"flex w-full items-center justify-center gap-3 rounded-lg bg-[#008CFF] py-3 px-4 font-bold"],
  ["components/league/LeagueLinks.tsx","className={`${ACTION_CLASS} bg-[#008CFF] text-pure-white hover:opacity-90`}"],
  ["components/league/LeagueLinks.tsx","className={`${ACTION_CLASS} bg-pure-white/5 border border-pure-white/10 text-pure-white hover:bg-pur"],
  ["components/league/SeasonPodium.tsx","<div className=\"h-px w-full max-w-lg bg-pure-white/15\" aria-hidden=\"true\" />"],
  ["components/picks/OptionSheet.tsx","? 'border-pure-white/10 bg-pure-white/5 opacity-45 cursor-not-allowed'"],
  ["components/picks/OptionSheet.tsx",": 'hover:bg-pure-white/5 hover:scale-[1.02] cursor-pointer',"],
  ["components/picks/SlotCard.tsx","className=\"absolute top-3 right-4 w-6 h-6 rounded-full flex items-center justify-center text-highlig"],
  ["components/profile/AccountMenu.tsx","className=\"flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-pure-white "],
  ["components/profile/AccountMenu.tsx","<div className=\"my-1 h-px bg-pure-white/10\" />"],
  ["components/profile/AccountMenu.tsx","className=\"flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-highlight-s"],
  ["components/profile/HistoryList.tsx","className=\"flex w-28 flex-col items-center justify-center rounded-lg border border-pure-white/5 bg-p"],
  ["components/profile/HistoryList.tsx","className=\"flex w-full items-center justify-between px-4 py-4 text-left transition-colors hover:bg-p"],
  ["components/profile/HistoryList.tsx","<div className=\"border-t border-pure-white/10 bg-pure-white/5 p-4 text-sm\">"],
  ["components/profile/UsageSection.tsx","className=\"flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-"],
  ["components/profile/UsageSection.tsx","className=\"group -mx-1.5 w-full rounded-lg p-1.5 text-left transition-colors hover:bg-pure-white/5 f"],
  ["components/showcase/BattleRadar.tsx","<span className={`w-7 h-7 rounded-lg bg-pure-white/10 border border-pure-white/15 text-highlight-sil"],
  ["components/showcase/BattleRadar.tsx","className=\"mt-2 w-full py-1.5 rounded-lg bg-pure-white/5 border border-pure-white/10 text-highlight-"],
  ["components/showcase/CategoryBreakdown.tsx","className={`w-full flex rounded-full overflow-hidden bg-pure-white/10 ${"],
  ["components/showcase/CategoryBreakdown.tsx","className={`rounded-lg border ${theme.border}/25 bg-pure-white/5 px-1.5 py-1 text-center`}"],
  ["components/showcase/GapLadder.tsx","? 'text-pure-white border-pure-white/25 bg-pure-white/5'"],
  ["components/showcase/GapLadder.tsx","<div className={`h-4 w-px ${heat === 'battle' ? 'bg-primary-red/60' : 'bg-pure-white/15'}`} />"],
  ["components/showcase/GapLadder.tsx","className=\"flex items-center gap-1 rounded-md border border-pure-white/10 bg-pure-white/5 px-1.5 py-"],
  ["components/showcase/GapLadder.tsx","<span className=\"flex items-center gap-1.5\"><span className=\"w-2 h-2 rounded-full bg-pure-white/70\" "],
  ["components/showcase/GapLadder.tsx","<span className=\"flex items-center gap-1.5\"><span className=\"w-2 h-2 rounded-full bg-pure-white/20\" "],
  ["components/showcase/GapLadder.tsx","isYou ? 'ring-1 ring-inset ring-pure-white/25 bg-pure-white/[0.06]' : '',"],
  ["components/showcase/GapLadder.tsx",": 'bg-pure-white/10 border border-pure-white/15 text-highlight-silver'"],
  ["components/showcase/GapLadder.tsx","className=\"p-2 rounded-lg bg-pure-white/5 border border-pure-white/10 text-highlight-silver hover:bg"],
  ["components/standings/ConstructorPodium.tsx","<div key={idx} className=\"flex items-center gap-4 p-3 bg-pure-white/5 rounded-lg border border-pure-"],
  ["components/standings/ConstructorPodium.tsx","<div className=\"w-8 text-center font-mono text-highlight-silver font-bold text-sm bg-pure-white/5 ro"],
  ["components/standings/EntityPointsView.tsx","<div className=\"mt-1.5 flex h-1.5 w-full rounded-full overflow-hidden bg-pure-white/10\">"],
  ["components/standings/InsightsView.tsx","isYou ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : ''"],
  ["components/standings/P22View.tsx","className={isYou ? 'ring-1 ring-inset ring-pure-white/25 bg-pure-white/[0.07]' : ''}"],
  ["components/standings/RaceChart.tsx","<div key={user.id} className={`flex items-center gap-1.5 sm:gap-2 md:gap-3 h-10 md:h-12 lg:h-14 grou"],
  ["components/standings/RaceChart.tsx","<span className=\"text-[8px] font-mono font-bold bg-pure-white/15 text-pure-white px-1.5 py-0.2 round"],
  ["components/standings/RaceChart.tsx","<div className=\"absolute left-0 right-0 h-px bg-pure-white/10 w-full rounded-full\"></div>"],
  ["components/standings/RaceChart.tsx","<div className=\"absolute -top-6 left-1/2 -translate-x-1/2 bg-black/80 text-white text-[10px] px-2 py"],
  ["components/ui/Banner.tsx","info:    { bg: 'bg-indigo-900/90',     border: 'border-indigo-500',     accent: 'text-indigo-400',  "],
  ["components/ui/Banner.tsx","success: { bg: 'bg-green-900/90',      border: 'border-green-500',      accent: 'text-green-400',   "],
  ["components/ui/Banner.tsx","warning: { bg: 'bg-amber-900/90',      border: 'border-amber-500',      accent: 'text-amber-400',   "],
  ["components/ui/Banner.tsx","<div className=\"hidden sm:block p-2 rounded-full bg-pure-white/10 border border-pure-white/10\">"],
  ["components/ui/Banner.tsx","className=\"shrink-0 bg-transparent hover:bg-pure-white/10 text-pure-white rounded-full p-2 transitio"],
  ["components/ui/DataTable.tsx","onRowClick ? 'cursor-pointer hover:bg-pure-white/5' : '',"],
  ["components/ui/DataTable.tsx","isHighlighted?.(row, i) ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : '',"],
  ["components/ui/Drawer.tsx","className=\"shrink-0 rounded-full p-2 text-highlight-silver hover:text-pure-white hover:bg-pure-white"],
  ["components/ui/EventSelector.tsx","className={`w-full text-left px-3 py-2 border-b border-pure-white/5 last:border-0 hover:bg-pure-whit"],
  ["components/ui/Sheet.tsx","<div className=\"w-10 h-1 rounded-full bg-pure-white/20\" aria-hidden=\"true\" />"],
  ["components/ui/Sheet.tsx","className=\"rounded-full p-1.5 text-highlight-silver hover:text-pure-white hover:bg-pure-white/10 tra"],
  ["App.tsx",": 'text-highlight-silver hover:bg-pure-white/5 hover:text-pure-white'"],
  ["App.tsx",": 'hover:bg-pure-white/5 border-transparent'"],
  ["App.tsx","className=\"w-full text-left px-4 py-3 text-sm font-semibold text-pure-white hover:bg-pure-white/10 r"],
  ["App.tsx","<div className=\"h-px bg-pure-white/10 my-1 mx-2\"></div>"],
  ["App.tsx","<button type=\"button\" onClick={handleLogout} className=\"w-full border border-pure-white/10 hover:bg-"],
];

const hits = wideHits(ROOT);

test('no hand-rolled fill outside the allowlist', () => {
  const stray = hits.filter(([f, line]) => !ALLOWLIST.some(([af, sub]) => af === f && line.includes(sub)));
  assert.deepEqual(stray, [], 'Put the fill on its own glass layer, or a documented exception in glassSweep.ts');
});

test('every allowlist entry still matches a line, so fixed ones get removed', () => {
  const stale = ALLOWLIST.filter(([af, sub]) => !hits.some(([f, line]) => f === af && line.includes(sub)));
  assert.deepEqual(stale, [], 'Remove these from ALLOWLIST: the line is fixed or gone');
});

test('every permanent line exception still names a line with a fill', () => {
  const stale = PERMANENT_LINES.filter(([f, sub]) =>
    !readFileSync(join(ROOT, f), 'utf8').split('\n').some(line => line.includes(sub) && WIDE.test(line)));
  assert.deepEqual(stale, [], 'Remove these from PERMANENT_LINES');
});
