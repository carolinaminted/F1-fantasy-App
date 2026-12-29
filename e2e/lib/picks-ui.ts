import { expect, type Locator, type Page } from '@playwright/test';

export const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Empty pick slots are buttons named only by their kind; Fastest Lap's placeholder is "Select Driver".
export const emptySlots = (page: Page) => page.getByRole('button', { name: /^(Team|Driver|Select Driver)$/ });

// The pick form for the selected event. Saved picks open on a confirmation screen, so this clicks
// Edit Picks; editing stays local until a confirm.
export async function openPickForm(page: Page): Promise<void> {
  // 'Class A Teams' is the heading before the redesign; compare.ts still opens older versions.
  const form = page.getByRole('heading', { level: 3, name: /^Class A( Teams)?$/ });
  const edit = page.getByRole('button', { name: 'Edit Picks', exact: true });
  await expect(form.or(edit)).toBeVisible({ timeout: 30_000 });
  if (await edit.isVisible()) await edit.click();
  await expect(form).toBeVisible();
}

// Fills every empty slot with the first selectable option, skipping any option whose text names one in `avoid`.
export async function fillEmptySlots(page: Page, avoid: string[] = []): Promise<void> {
  for (let i = 0; i < 9 && (await emptySlots(page).count()) > 0; i++) {
    await emptySlots(page).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    // Options carry text; the sheet's Close button is icon-only. Disabled options read "Already picked" or "Limit reached".
    let options = sheet.getByRole('button', { disabled: false }).filter({ hasText: /\w/ });
    for (const name of avoid) options = options.filter({ hasNotText: name });
    await options.first().click();
    await expect(sheet).toBeHidden();
  }
  await expect(emptySlots(page)).toHaveCount(0);
}

// Opens the Review Lineup modal from the form's own Lock In Picks button.
export async function openReview(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
  const review = page.getByRole('dialog').filter({ hasText: 'Review Lineup' });
  await expect(review).toBeVisible();
  return review;
}

// Confirms inside the review (the form's own button stays behind the modal) and returns the event name.
export async function lockIn(page: Page): Promise<string> {
  const review = await openReview(page);
  await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Picks Locked In' })).toBeVisible({ timeout: 30_000 });
  const line = await page.getByText(/Your picks for the .+ are locked in\./).first().textContent();
  const name = /Your picks for the (.+?) are locked in\./.exec(line ?? '')?.[1];
  if (!name) throw new Error(`could not read the event name from: ${line}`);
  return name;
}

// The names in filled slots, from their Clear buttons, sorted. A CSS query, so it still reads the
// form while a dialog is open over it.
export async function lineupNames(page: Page): Promise<string[]> {
  const labels = await page.locator('button[aria-label^="Clear "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  return labels.map((l) => l.slice('Clear '.length)).sort();
}

// One slot group ("Team" is Class B's; "Teams" is Class A's): the innermost element holding both its heading and a
// button. The group's header row holds no button, so it is never the match.
export const slotGroup = (page: Page, title: string): Locator =>
  page.locator('div')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) })
    .filter({ has: page.getByRole('button') })
    .last();

// Chooses an event in the picks header's selector, under its All filter. The trigger is named after
// whichever event is selected, so any season event name matches it.
export async function selectEvent(page: Page, events: { name: string }[], target: { name: string; round: number }): Promise<void> {
  const trigger = page.getByRole('button', { name: new RegExp(`^(${events.map((e) => escapeRe(e.name)).join('|')})$`) });
  await trigger.click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^R${target.round}: ${escapeRe(target.name)}`) }).click();
  await expect(page.getByRole('button', { name: target.name, exact: true })).toBeVisible();
}
