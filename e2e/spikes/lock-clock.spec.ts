import { test, expect } from '../fixtures.ts';
import { pinSession } from '../lib/app.ts';
import { firstLock } from '../lib/season-clock.ts';

test('spike A5: a clock months ahead keeps sign-in and listeners, and crossing a lock locks the form', async ({ memberPage, requires }) => {
  test.setTimeout(150_000);
  await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
  const { first, before, after } = await firstLock();
  expect(before, 'the first lock is still in the future').toBeGreaterThan(Date.now());

  const refreshes: number[] = [];
  memberPage.on('response', (r) => { if (r.url().startsWith('https://securetoken.googleapis.com/')) refreshes.push(r.status()); });

  await memberPage.goto('/');
  await expect(memberPage.locator('#login-email')).toBeHidden({ timeout: 30_000 });
  // Both keys: the page already open checks the session stamp as soon as its clock jumps.
  await pinSession(memberPage, after);
  await memberPage.clock.setFixedTime(before);
  await memberPage.goto('/race?view=picks');

  await expect(memberPage.getByRole('heading', { name: first.name, exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(memberPage.getByText('Picks Open', { exact: true })).toBeVisible();
  await memberPage.waitForTimeout(20_000);
  await expect(memberPage.locator('#login-email')).toBeHidden();

  await memberPage.clock.setFixedTime(after);
  await expect(memberPage.getByRole('heading', { name: 'Picks Are Locked', exact: true })).toBeVisible({ timeout: 10_000 });
  // Shown only while editing, which needs a member with no saved picks for this race.
  await expect.soft(memberPage.getByText("Time's up! Picks for this event are now locked.")).toBeVisible();

  await memberPage.reload();
  await expect(memberPage.locator('#login-email')).toBeHidden({ timeout: 30_000 });
  // After the first lock the page selects the next race, which is still open.
  await expect(memberPage.getByText('Picks Open', { exact: true })).toBeVisible({ timeout: 30_000 });
  console.log(`[spike A5] before=${new Date(before).toISOString()} after=${new Date(after).toISOString()} token refresh responses: ${refreshes.join(',') || 'none'}`);
});
