import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures.ts';
import { pinSession } from '../lib/app.ts';
import { emptySlots, openPickForm, selectEvent } from '../lib/picks-ui.ts';
import { firstLock } from '../lib/season-clock.ts';

const LOCKED = { level: 2, name: 'Picks Are Locked', exact: true } as const;

// Signs in at the real time, pins the idle guard at `latest`, then opens the picks view with the clock at `at`.
async function picksAt(page: Page, at: number, latest = at): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#login-email')).toBeHidden({ timeout: 30_000 });
  await pinSession(page, latest);
  await page.clock.setFixedTime(at);
  await page.goto('/race?view=picks');
}

test.describe('pick locks', () => {
  test('J1: after the lock a member sees the event locked and cannot submit', { tag: '@member' }, async ({ memberPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, events, after } = await firstLock();
    await picksAt(page, after);
    // After the first lock the view opens on the next open race, so the locked one is chosen by hand.
    await selectEvent(page, events, first);
    await expect(page.getByRole('heading', LOCKED)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/^(This event has been locked\. Picks can no longer be submitted\.|Your submitted picks for this event are final and cannot be edited\.)$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Lock In Picks|Lock In Partial Lineup|Edit Picks)$/ })).toHaveCount(0);
    await expect(emptySlots(page)).toHaveCount(0);
  });

  test('J2: the lock passing mid-edit locks the form without a reload', { tag: '@member' }, async ({ memberPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before, after } = await firstLock();
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    await picksAt(page, before, after);
    await expect(page.getByRole('button', { name: first.name, exact: true })).toBeVisible({ timeout: 30_000 });
    // The toast fires only while editing; a saved lineup is reopened with Edit Picks.
    await openPickForm(page);
    await page.evaluate(() => { (window as unknown as { e2eSamePage: boolean }).e2eSamePage = true; });
    await page.clock.setFixedTime(after);
    await expect(page.getByText("Time's up! Picks for this event are now locked.", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', LOCKED)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { e2eSamePage?: boolean }).e2eSamePage), 'no reload').toBe(true);
  });

  test('J3: the admin can still edit the locked event', async ({ adminPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'admin-is-admin');
    const { first, events, after } = await firstLock();
    await picksAt(page, after);
    await selectEvent(page, events, first);
    // An admin's saved picks open on the confirmation screen, where Edit Picks stays enabled. The test never confirms.
    await openPickForm(page);
    await expect(page.getByRole('heading', LOCKED)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Event Locked', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Team|Driver|Select Driver)$|^Clear / }).first()).toBeEnabled();
  });
});
