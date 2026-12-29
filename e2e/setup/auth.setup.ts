import { test as setup, expect, type Browser } from '@playwright/test';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { AUTH_DIR } from '../lib/paths.ts';
import { authFile, guardContext, SESSION_PIN_KEY, SESSION_STORAGE_KEY, signedInMarker, signInViaUi, stagingBadge, stampSession } from '../lib/app.ts';
import { loadE2EEnv } from '../lib/env.ts';
import { hasFirebaseSession, loadStorageState } from '../lib/storage-state.ts';

const env = loadE2EEnv(['E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD', 'E2E_MEMBER_EMAIL', 'E2E_MEMBER_PASSWORD']);
mkdirSync(AUTH_DIR, { recursive: true });

// Firebase throttles password sign-ins per account (TOO_MANY_ATTEMPTS_TRY_LATER), so a saved session is reused for this long.
const REUSE_MAX_AGE_MS = 30 * 60 * 1000;

const isFresh = (file: string): boolean => {
  try { return Date.now() - statSync(file).mtimeMs < REUSE_MAX_AGE_MS; } catch { return false; }
};

// Returns true only when a saved session still lands signed in; it never sends a sign-in request.
async function tryReuse(
  browser: Browser, baseURL: string | undefined, role: 'admin' | 'member', blocked: string[],
): Promise<boolean> {
  const context = await browser.newContext({ storageState: loadStorageState(authFile(role), baseURL), baseURL, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await guardContext(context, { readOnly: true, blocked });
    // Stamped like every role page (fixtures.ts), so the app judges the session as the tests will use
    // it. Unstamped, a session older than the app's 15-minute idle limit signed itself out after the
    // checks below passed, and the signed-out state was saved and reused (2026-11-29).
    await context.addInitScript(stampSession, [SESSION_STORAGE_KEY, SESSION_PIN_KEY]);
    const signIns: string[] = [];
    context.on('request', (r) => { if (r.url().includes('accounts:signInWithPassword')) signIns.push(r.url()); });
    const page = await context.newPage();
    await page.goto('/');
    await expect(stagingBadge(page)).toBeVisible();
    try {
      await expect(page.locator('#login-email')).toBeHidden({ timeout: 15_000 });
      await expect(signedInMarker(page, role)).toBeVisible({ timeout: 15_000 });
    } catch { return false; }
    expect(signIns, 'a reused session must not call signInWithPassword').toEqual([]);
    const state = await context.storageState({ indexedDB: true });
    if (!hasFirebaseSession(state)) return false;
    writeFileSync(authFile(role), JSON.stringify(state));
    return true;
  } finally {
    await context.close();
  }
}

for (const role of ['admin', 'member'] as const) {
  setup(`sign in as ${role}`, async ({ page, browser, baseURL }, testInfo) => {
    setup.setTimeout(90_000); // a failed reuse check and then a fresh sign-in, on a slow connection
    const blocked: string[] = [];
    const noForbidden = () => expect(blocked.filter((b) => b.startsWith('FORBIDDEN')), 'requests to production were attempted').toEqual([]);

    if (process.env.E2E_FRESH_SIGNIN !== '1' && isFresh(authFile(role))) {
      const reused = await tryReuse(browser, baseURL, role, blocked);
      noForbidden();
      if (reused) {
        console.log(`[setup] reused ${role} session on ${new URL(baseURL ?? 'http://127.0.0.1:3100').origin}`);
        testInfo.annotations.push({ type: 'reused session', description: role });
        return;
      }
    }

    await guardContext(page.context(), { readOnly: true, blocked });
    const prefix = role === 'admin' ? 'E2E_ADMIN' : 'E2E_MEMBER';
    await signInViaUi(page, env[`${prefix}_EMAIL`], env[`${prefix}_PASSWORD`]);
    noForbidden();
    await page.context().storageState({ path: authFile(role), indexedDB: true });
  });
}
