import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { SURFACES } from '../surfaces.ts';
import { closuresFor, fsReader, gitReader, type Reader } from './import-graph.ts';
import { isShared, selectSurfaces, type Selection } from './select.ts';
import { changedFiles } from './changed-files.ts';
import type { Resolved } from './sides.ts';
import { projectsOfKeys, type CaptureNote, type Side } from './capture-plan.ts';
import { readPlaywrightErrors, readPlaywrightResults } from './run-results.ts';
import { applyRecapture, buildRows, groupOutcomes, pendingRecapture, type CaptureRow, type DiffResult, type Failure, type Report, type SideInfo } from './report.ts';
import { diffAria, diffPng } from './diff.ts';
import { renderGallery } from './gallery.ts';
import { E2E_ROOT } from './paths.ts';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

export const runName = (startedAt: Date, base: string, head: string): string =>
  `${startedAt.toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '')}-${slug(base)}-vs-${slug(head)}`;

const readerFor = (r: Exclude<Resolved, { kind: 'url' }>): Reader => (r.kind === 'worktree' ? fsReader(r.root) : gitReader(r.sha));

export function selectionFor(o: { surfaces: string[] | null; all: boolean; base: Resolved; head: Resolved }): Selection {
  const ids = SURFACES.map((s) => s.id);
  if (o.surfaces) {
    const unknown = o.surfaces.filter((s) => !ids.includes(s));
    if (unknown.length) throw new Error(`unknown surface(s): ${unknown.join(', ')}; known: ${ids.join(', ')}`);
    return { all: false, ids: ids.filter((id) => o.surfaces!.includes(id)), reasons: ['--surfaces'] };
  }
  if (o.all) return { all: true, ids, reasons: ['--all'] };
  if (o.base.kind === 'url' || o.head.kind === 'url') return { all: true, ids, reasons: ['a URL side has no source to diff → all'] };
  // Both trees, so a file deleted in head still selects the surfaces that imported it in base.
  const closures = closuresFor(SURFACES, [readerFor(o.base), readerFor(o.head)], isShared);
  return selectSurfaces(changedFiles(o.base.sha, o.head), closures);
}

export type CaptureRun = { runDir: string; sides: Side[]; surfaceIds: string[]; frozenAt: number; full: boolean; setupBaseURL: string; captureKeys?: string[] };

export function runPlaywrightCapture(o: CaptureRun): { status: number; interrupted: boolean } {
  const all = ['capture-desktop', 'capture-mobile', ...(o.full ? ['capture-webkit-mobile'] : [])];
  const projects = o.captureKeys ? all.filter((p) => projectsOfKeys(o.captureKeys!).includes(p)) : all;
  const r = spawnSync('npx', ['playwright', 'test', ...projects.flatMap((p) => ['--project', p])], {
    cwd: E2E_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      E2E_SIDES: JSON.stringify(o.sides),
      E2E_SURFACES: o.surfaceIds.join(','),
      E2E_FROZEN_AT: String(o.frozenAt),
      E2E_RUN_DIR: o.runDir,
      E2E_BASE_URL: o.setupBaseURL,
      E2E_SERVERS_MANAGED: '1',
      E2E_FULL: o.full ? '1' : '0',
      E2E_CAPTURE_KEYS: o.captureKeys?.join(',') ?? '',
    },
  });
  return { status: r.status ?? 1, interrupted: r.signal === 'SIGINT' || r.signal === 'SIGTERM' };
}

export function readRunJson(jsonPath: string): unknown {
  if (!existsSync(jsonPath)) return { errors: [{ message: `${jsonPath} was not written` }] };
  try {
    return JSON.parse(readFileSync(jsonPath, 'utf8'));
  } catch (e) {
    return { errors: [{ message: `${jsonPath} is not valid JSON: ${(e as Error).message}` }] };
  }
}

export type Collected = { rows: CaptureRow[]; hardFailures: Failure[]; warnings: Failure[]; blockedWrites: string[] };

// Reads one Playwright run in runDir and diffs its sides; image paths are relative to relTo.
export function collectRun(runDir: string, sideNames: string[], relTo = runDir): Collected {
  const jsonPath = join(runDir, 'playwright.json');
  const json = readRunJson(jsonPath);
  const { groups, hardFailures, warnings, blockedWrites } = groupOutcomes(readPlaywrightResults(json));
  hardFailures.push(...readPlaywrightErrors(json).map((error) => ({ title: 'run', project: 'global', error })));
  const rel = (abs: string) => relative(relTo, abs).split(sep).join('/');
  const diffFor = (a: CaptureNote, b: CaptureNote): DiffResult => {
    const png = diffPng(readFileSync(a.png), readFileSync(b.png));
    const diffImage = join(runDir, 'diff', `${a.key}.png`);
    if (png.diffPixels > 0 || png.sizeChanged) {
      mkdirSync(dirname(diffImage), { recursive: true });
      writeFileSync(diffImage, png.diffPng);
    }
    const aria = diffAria(readFileSync(a.aria, 'utf8'), readFileSync(b.aria, 'utf8'), `${a.key}.aria.yml`);
    return { diffPixels: png.diffPixels, diffRatio: png.diffRatio, sizeChanged: png.sizeChanged, ariaChanged: aria.changed, ariaPatch: aria.patch, diffImage };
  };
  return { rows: buildRows(groups, sideNames, diffFor, rel), hardFailures, warnings, blockedWrites };
}

// Captures each changed row again, up to `attempts` times, into recapture-<n>/. A failure in a
// re-capture is a warning: the first capture already passed, and the row simply stays changed.
export function recaptureChanged(o: { capture: CaptureRun; collected: Collected; attempts: number }): { interrupted: boolean } {
  const sideNames = o.capture.sides.map((s) => s.name);
  for (let attempt = 1; attempt <= o.attempts; attempt++) {
    const keys = pendingRecapture(o.collected.rows);
    if (!keys.length) break;
    console.log(`\nre-capture ${attempt} of ${o.attempts}: ${keys.length} changed row(s)`);
    const runDir = join(o.capture.runDir, `recapture-${attempt}`);
    const r = runPlaywrightCapture({ ...o.capture, runDir, captureKeys: keys });
    if (r.interrupted) return { interrupted: true };
    const got = collectRun(runDir, sideNames, o.capture.runDir);
    applyRecapture(o.collected.rows, got.rows, attempt);
    const tag = (f: Failure): Failure => ({ ...f, title: `re-capture ${attempt}: ${f.title}` });
    o.collected.warnings.push(...got.hardFailures.map(tag), ...got.warnings.map(tag));
    o.collected.blockedWrites = [...new Set([...o.collected.blockedWrites, ...got.blockedWrites])].sort();
  }
  return { interrupted: false };
}

export function finalizeRun(o: { runDir: string; run: string; startedAt: Date; frozenAt: number; sides: SideInfo[]; selection: Selection; collected?: Collected }): Report {
  const { rows, hardFailures, warnings, blockedWrites } = o.collected ?? collectRun(o.runDir, o.sides.map((s) => s.name));
  const report: Report = {
    run: o.run, startedAt: o.startedAt.toISOString(), durationMs: Date.now() - o.startedAt.getTime(), frozenAt: o.frozenAt,
    sides: o.sides, selection: o.selection, rows, hardFailures, warnings, blockedWrites,
  };
  writeFileSync(join(o.runDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(o.runDir, 'index.html'), renderGallery(report));
  return report;
}

export function printSummary(report: Report, runDir: string): void {
  const count = (s: string) => report.rows.filter((r) => r.status === s).length;
  const noise = report.rows.filter((r) => r.noise).length;
  console.log(`\n${count('changed')} changed, ${count('failed')} failed, ${count('missing')} missing, ${count('unchanged')} unchanged${noise ? ` (${noise} matched on re-capture)` : ''}${count('captured') ? `, ${count('captured')} captured` : ''} in ${Math.round(report.durationMs / 1000)} s`);
  for (const f of report.hardFailures) console.log(`HARD FAILURE ${f.project} ${f.title}: ${f.error.split('\n')[0]}`);
  for (const w of report.warnings) console.log(`warning ${w.project} ${w.title}: ${w.error.split('\n')[0]}`);
  console.log(`gallery: ${join(runDir, 'index.html')}\nreport:  ${join(runDir, 'report.json')}`);
}
