import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { authFile, guardContext, SESSION_PIN_KEY, SESSION_STORAGE_KEY, stampSession } from './lib/app.ts';
import { loadStorageState } from './lib/storage-state.ts';
import { dropBlockedWriteNoise, dropRecaptchaNoise } from './lib/capture-noise.ts';
import { RACE_RESULTS_SEED_NOTE, splitKnownIssues } from './lib/known-issues.ts';
import { assertWriteAllowed } from './lib/run-mode.ts';
import { unmetPreconditions, type Precondition } from './lib/preconditions.ts';
import { readStagingState } from './lib/staging-state.ts';
import { changedPaths, restoreDocs, snapshotDocs, stagingIo, type DocIo, type DocSnapshot } from './lib/snapshot.ts';

type Allowance = { re: RegExp; used: boolean };

// What a context needs to be guarded and listened to.
type Watch = {
  readOnly: boolean;
  observeWrites: boolean;
  blocked: string[];
  writeBodies: Map<string, string[]>;
  pageErrors: string[];
  errorPages: string[];
};

type Fixtures = {
  readOnly: boolean;
  allowBlockedWriteNoise: boolean;
  observeWrites: boolean;
  writeGate: void;
  watch: Watch;
  blocked: string[];
  writeBodies: Map<string, string[]>;
  pageErrors: string[];
  errorPages: string[];
  allowances: Allowance[];
  blockedAllowances: Allowance[];
  expectError: (re: RegExp) => void;
  expectBlocked: (re: RegExp) => void;
  memberPage: Page;
  secondMemberPage: Page;
  adminPage: Page;
  anonPage: Page;
  requires: (...names: Precondition[]) => Promise<void>;
  docIo: DocIo;
  restoring: (paths: string[]) => Promise<DocSnapshot[]>;
};

// Guards a context and records what its pages report. Errors and write bodies share an id,
// so a known-issue excuse never crosses contexts.
async function watchContext(watch: Watch, context: BrowserContext, name: string): Promise<void> {
  const contextId = `${name}#${watch.writeBodies.size}`;
  const bodies: string[] = [];
  watch.writeBodies.set(contextId, bodies);
  await guardContext(context, { readOnly: watch.readOnly, blocked: watch.blocked, writeBodies: bodies, allowWriteHandshake: watch.observeWrites });
  const record = (text: string) => { watch.pageErrors.push(text); watch.errorPages.push(contextId); };
  context.on('weberror', (e) => record(`pageerror: ${e.error().message}`));
  context.on('console', (m) => { if (m.type() === 'error') record(`console.error: ${m.text()}`); });
}

type PageEnv = {
  browser: Browser;
  viewport: { width: number; height: number } | null;
  isMobile: boolean;
  hasTouch: boolean;
  baseURL?: string;
  watch: Watch;
};

async function openPage(env: PageEnv, role?: 'member' | 'admin'): Promise<Page> {
  const context = await env.browser.newContext({
    storageState: role ? loadStorageState(authFile(role), env.baseURL) : undefined,
    viewport: env.viewport,
    isMobile: env.isMobile,
    hasTouch: env.hasTouch,
    baseURL: env.baseURL,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  await watchContext(env.watch, context, role ?? 'anon');
  await context.addInitScript(stampSession, [SESSION_STORAGE_KEY, SESSION_PIN_KEY]);
  return context.newPage();
}

export const test = base.extend<Fixtures>({
  // The built-in page and context are guarded and watched like the role pages; the built-in request is closed off.
  context: async ({ context, watch }, use) => {
    await watchContext(watch, context, 'builtin');
    await use(context);
  },
  request: async ({}, use) => {
    await use(new Proxy({}, { get() { throw new Error('the built-in request fixture is unguarded; use lib/staging-admin.ts for API calls'); } }) as never);
  },
  readOnly: [true, { option: true }],
  allowBlockedWriteNoise: [true, { option: true }],
  observeWrites: [false, { option: true }],
  writeGate: [async ({ readOnly }, use) => { assertWriteAllowed(readOnly); await use(); }, { auto: true }],
  // Depends on restoring only for ordering: fixtures tear down in reverse setup order, so the pages close
  // (no write can still be in flight) before restoring puts the documents back.
  watch: async ({ readOnly, observeWrites, blocked, writeBodies, pageErrors, errorPages, restoring: _restoring }, use) => {
    await use({ readOnly, observeWrites, blocked, writeBodies, pageErrors, errorPages });
  },
  blockedAllowances: async ({}, use) => { await use([]); },
  expectBlocked: async ({ blockedAllowances, blocked: _blocked }, use) => {
    await use((re) => { blockedAllowances.push({ re, used: false }); });
  },
  blocked: async ({ blockedAllowances }, use, testInfo) => {
    const blocked: string[] = [];
    await use(blocked);
    const forbidden = blocked.filter((b) => b.startsWith('FORBIDDEN'));
    if (forbidden.length) testInfo.annotations.push({ type: 'forbidden-requests', description: forbidden.join('\n') });
    const unexpected = forbidden.filter((b) => {
      const hits = blockedAllowances.filter((a) => a.re.test(b));
      hits.forEach((a) => { a.used = true; });
      return hits.length === 0;
    });
    expect(unexpected, 'requests to production were attempted').toEqual([]);
    expect(blockedAllowances.filter((a) => !a.used).map((a) => String(a.re)), 'expectBlocked patterns that never matched').toEqual([]);
  },
  allowances: async ({}, use) => { await use([]); },
  expectError: async ({ allowances, pageErrors: _pageErrors }, use) => {
    await use((re) => { allowances.push({ re, used: false }); });
  },
  writeBodies: async ({}, use) => { await use(new Map()); },
  errorPages: async ({}, use) => { await use([]); },
  pageErrors: async ({ allowances, writeBodies, errorPages, blocked, allowBlockedWriteNoise }, use, testInfo) => {
    const errors: string[] = [];
    await use(errors);
    // Optional, may match zero times (the bug is intermittent); unlike expectError it never fails when unused.
    const known = splitKnownIssues(errors.map((text, i) => ({ text, pageId: errorPages[i] })), writeBodies);
    if (known.knownHit) testInfo.annotations.push({ type: 'known-app-issue', description: RACE_RESULTS_SEED_NOTE.replace('known-app-issue: ', '') });
    // Declared allowances are matched first, so the noise filter cannot swallow a line a test expects.
    let unexpected = dropRecaptchaNoise(known.remaining.map((r) => r.text)).filter((e) => {
      const hits = allowances.filter((a) => a.re.test(e));
      hits.forEach((a) => { a.used = true; });
      return hits.length === 0;
    });
    if (allowBlockedWriteNoise) {
      const noise = dropBlockedWriteNoise(unexpected, blocked);
      if (noise.dropped) testInfo.annotations.push({ type: 'blocked-write-noise', description: `${noise.dropped} log line(s) from aborted writes` });
      unexpected = noise.remaining;
    }
    expect(unexpected, 'page errors or console.error during the test').toEqual([]);
    expect(allowances.filter((a) => !a.used).map((a) => String(a.re)), 'expectError patterns that never matched').toEqual([]);
  },
  memberPage: async ({ browser, viewport, isMobile, hasTouch, baseURL, watch }, use) => {
    const page = await openPage({ browser, viewport, isMobile, hasTouch, baseURL, watch }, 'member');
    await use(page);
    await page.context().close();
  },
  // A second, independent member session (its own context), for what another device would see.
  secondMemberPage: async ({ browser, viewport, isMobile, hasTouch, baseURL, watch }, use) => {
    const page = await openPage({ browser, viewport, isMobile, hasTouch, baseURL, watch }, 'member');
    await use(page);
    await page.context().close();
  },
  adminPage: async ({ browser, viewport, isMobile, hasTouch, baseURL, watch }, use) => {
    const page = await openPage({ browser, viewport, isMobile, hasTouch, baseURL, watch }, 'admin');
    await use(page);
    await page.context().close();
  },
  anonPage: async ({ browser, viewport, isMobile, hasTouch, baseURL, watch }, use) => {
    const page = await openPage({ browser, viewport, isMobile, hasTouch, baseURL, watch });
    await use(page);
    await page.context().close();
  },
  // Fails, never skips: a skip would read as green while the journey proved nothing.
  requires: async ({}, use) => {
    await use(async (...names) => {
      expect(unmetPreconditions(names, await readStagingState()), 'staging preconditions not met').toEqual([]);
    });
  },
  docIo: [stagingIo, { option: true }],
  // A write test calls this before its first write. Teardown puts every snapshotted document back and then
  // re-reads it, so a timeout or a failed assertion cannot skip the restore the way a finally in the body can.
  // Messages name paths only, never field values. Own timeout: teardown must not be starved by a slow test.
  restoring: [async ({ docIo }, use) => {
    const taken = new Map<string, DocSnapshot>();
    await use(async (paths) => {
      const fresh = paths.filter((p) => !taken.has(p));
      for (const snap of await snapshotDocs(fresh, docIo)) taken.set(snap.path, snap);
      return paths.map((p) => taken.get(p)!);
    });
    if (!taken.size) return;
    const snapshots = [...taken.values()];
    await restoreDocs(snapshots, docIo);
    const drifted = changedPaths(snapshots, await snapshotDocs(snapshots.map((s) => s.path), docIo));
    expect(drifted, 'documents differ from their snapshot after restore').toEqual([]);
  }, { timeout: 60_000 }],
});

export { expect };
