import { test, expect } from '../fixtures.ts';
import { fillEmptySlots, lineupNames, openPickForm, openReview } from '../lib/picks-ui.ts';

const SAVED = { level: 2, name: 'Picks Locked In' } as const;

// Both tests are read-only: the request guard aborts the app's write, so neither can save.
test.describe('pick saves', () => {
  test('J4: confirming while offline says so and keeps the draft', { tag: '@member' }, async ({ memberPage: page, requires, expectError }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    // Going offline kills the open Firestore listen stream and the SDK's connectivity probe; Chromium logs each.
    expectError(/^console\.error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED$/);
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const draft = await lineupNames(page);
    const review = await openReview(page);
    // Back online right after the check: after about 10 s offline the Firestore SDK logs that it cannot reach the backend.
    await page.context().setOffline(true);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    await expect(review.getByText('Your picks are not locked in.', { exact: true })).toBeVisible();
    await expect(review.getByText("You're offline. Reconnect and try again.", { exact: true })).toBeVisible();
    await page.context().setOffline(false);
    await expect(review.getByRole('button', { name: 'Try Again', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(await lineupNames(page), 'the draft is kept').toEqual(draft);
  });

  test('J5: a save the server never confirms says so and cannot be sent twice', { tag: '@member' }, async ({ memberPage: page, requires, blocked }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const review = await openReview(page);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    const busy = review.getByRole('button', { name: /^Locking In/ });
    await expect(busy).toBeDisabled();
    // SLOW_SAVE_MS is 8 s (PicksForm.tsx).
    await expect(review.getByText('Still waiting for the server to confirm. Keep this screen open.', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(busy).toBeDisabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(blocked.some((b) => b.startsWith('WRITE ') && b.includes('/google.firestore.v1.Firestore/Write/')), 'the save was sent and aborted').toBe(true);
  });
});
