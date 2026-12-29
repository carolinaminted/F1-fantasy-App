import { test, expect } from '../fixtures.ts';
import { fillEmptySlots, lineupNames, openPickForm, openReview } from '../lib/picks-ui.ts';

const SAVED = { level: 2, name: 'Picks Locked In' } as const;

// Both tests are read-only: the request guard aborts the app's write, so neither can save.
test.describe('pick saves', () => {
  test('J4: confirming while offline says so and keeps the draft', { tag: '@member' }, async ({ memberPage: page, requires, expectError, allowances }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    // Going offline kills the open Firestore listen stream and the SDK's connectivity probe; Chromium logs each.
    expectError(/^console\.error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED$/);
    // Optional: the SDK's other connectivity probe is a Google image, which our img-src blocks ([SEC-07]).
    allowances.push({ re: /^console\.error: Loading the image 'https:\/\/www\.google\.com\/images\/cleardot\.gif\?/, used: true });
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const draft = await lineupNames(page);
    const review = await openReview(page);
    // Back online right after the check: after about 10 s offline the Firestore SDK logs that it cannot reach the backend.
    await page.context().setOffline(true);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    await expect(review.getByText('Your picks are not locked in.', { exact: true })).toBeVisible();
    await expect(review.getByText("You're offline — your picks were NOT saved. Reconnect and tap Lock In again.", { exact: true })).toBeVisible();
    await page.context().setOffline(false);
    await expect(review.getByRole('button', { name: 'Try Again', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(await lineupNames(page), 'the draft is kept').toEqual(draft);
  });

  // Since C-1 a save is the submitPicks callable, not a queued Firestore write, so a request that
  // never reaches the server fails at once with "NOT saved" instead of waiting.
  test('J5: a save the server never receives says it was not saved, keeps the draft and was sent once', { tag: '@member' }, async ({ memberPage: page, requires, blocked, expectError }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    expectError(/^console\.error: Failed to submit picks: FirebaseError: internal$/);
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const draft = await lineupNames(page);
    const review = await openReview(page);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    await expect(review.getByText('Your picks are not locked in.', { exact: true })).toBeVisible();
    await expect(review.getByText('Your picks were NOT saved. Check your connection and tap Lock In again.', { exact: true })).toBeVisible();
    await expect(review.getByRole('button', { name: 'Try Again', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(await lineupNames(page), 'the draft is kept').toEqual(draft);
    const sends = blocked.filter((b) => b.startsWith('WRITE POST ') && b.includes('/submitPicks'));
    expect(sends, 'the save was sent once and aborted').toHaveLength(1);
  });
});
