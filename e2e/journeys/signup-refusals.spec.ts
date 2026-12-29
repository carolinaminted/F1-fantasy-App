import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures.ts';
import { stagingBadge } from '../lib/app.ts';
import { inviteCodeFor, newRunId, runEmail } from '../lib/identities.ts';
import { mintInvite, readSignupCode } from '../lib/codes.ts';
import { deleteRunAccount } from '../lib/teardown.ts';
import { lookupUserByEmail, patchDoc } from '../lib/staging-admin.ts';

// Per IP per 10 minutes, the three cases spend 3 of the 5 validate_invitation calls; the wrong-code case
// also spends 1 of the 3 send_auth_code calls. Hence @rate-limited (E2E_RATE_LIMITED=1).
const TAGS = { tag: ['@write', '@rate-limited'] };
const LOAD_404 = /^console\.error: Failed to load resource: the server responded with a status of 404 \(\)$/;
// One message and one status for every bad code, so an answer never says whether a code exists.
const REFUSED = 'Invalid or used invitation code.';
const LOGGED = /^console\.error: Invitation validation failed:/;

async function enterInvite(page: Page, code: string): Promise<void> {
  await page.goto('/');
  await expect(stagingBadge(page)).toBeVisible();
  await page.getByRole('button', { name: "Don't have an account? Sign Up" }).click();
  await page.getByPlaceholder('LOL-XXXX-XXXX').fill(code);
  await page.getByRole('button', { name: 'Validate Code' }).click();
}

test.describe('sign-up refusals', () => {
  test.use({ readOnly: false });
  const usedRun = newRunId();
  const wrongCodeRun = newRunId();
  // deleteRunAccount removes each run's E2E- invite, email_verifications and rate_limits docs, and any account.
  test.afterAll(async () => { for (const id of [usedRun, wrongCodeRun]) await deleteRunAccount(runEmail(id)); });

  test('J15: an unknown invite is refused', TAGS, async ({ anonPage: page, requires, expectError }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(60_000);
    await requires('maintenance-off', 'calendar-present');
    await enterInvite(page, inviteCodeFor(newRunId())); // a code that was never minted
    await expect(page.getByText(REFUSED, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#signup-email')).toBeHidden();
    expectError(LOGGED);
    expectError(LOAD_404);
  });

  test('J15: a used invite is refused', TAGS, async ({ anonPage: page, requires, expectError }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(60_000);
    await requires('maintenance-off', 'calendar-present');
    const code = await mintInvite(usedRun);
    await patchDoc(`invitation_codes/${code}`, { status: 'used' });
    await enterInvite(page, code);
    await expect(page.getByText(REFUSED, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#signup-email')).toBeHidden();
    expectError(LOGGED);
    expectError(LOAD_404);
  });

  test('J15: a wrong email code is refused and no account is made', TAGS, async ({ anonPage: page, requires }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present');
    const email = runEmail(wrongCodeRun);
    await enterInvite(page, await mintInvite(wrongCodeRun));
    await page.locator('#signup-email').fill(email);
    const startedAt = Date.now();
    await page.getByRole('button', { name: 'Send Verification Code' }).click();
    await expect(page.locator('#code')).toBeVisible({ timeout: 30_000 });
    const real = await readSignupCode(email, startedAt);
    await page.locator('#code').fill(real === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Verify Code' }).click();
    await expect(page.getByText('Invalid code', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#code')).toBeVisible();
    await expect(page.getByPlaceholder('John')).toBeHidden();
    expect((await lookupUserByEmail(email))?.localId ?? null, 'no account was created').toBeNull();
  });
});
