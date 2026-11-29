import type { Page } from '@playwright/test';
import { emptySlots, fillEmptySlots, openPickForm, openReview } from './picks-ui.ts';

// Click steps for capture surfaces. Each opens something and stops: nothing is confirmed or saved,
// and capture's request guard aborts any write the app tries anyway.

export async function openOptionSheet(page: Page): Promise<void> {
  await openPickForm(page);
  // A full saved lineup has no empty slot; clearing one is a local edit.
  if ((await emptySlots(page).count()) === 0) await page.locator('button[aria-label^="Clear "]').first().click();
  await emptySlots(page).first().click();
}

export async function openLineupReview(page: Page): Promise<void> {
  await openPickForm(page);
  await fillEmptySlots(page);
  await openReview(page);
}

export async function openAccountMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Manage Account', exact: true }).click();
}

export async function openEditProfile(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Edit Details', exact: true }).click();
}
