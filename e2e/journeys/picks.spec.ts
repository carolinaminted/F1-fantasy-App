import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { uidOf } from '../lib/staging-admin.ts';
import { escapeRe, fillEmptySlots, lockIn, openPickForm } from '../lib/picks-ui.ts';
import { canonical } from '../lib/snapshot.ts';
import { submittedPicks as submitted, withoutTime } from '../lib/picks-store.ts';

test.describe('picks', () => {
  test.use({ readOnly: false });

  test('member makes picks, sees them on Profile and Home, then edits them', { tag: '@write' }, async ({ memberPage: page, requires, restoring }) => {
    test.skip(test.info().project.name !== 'desktop', 'one write per run: desktop only');
    test.setTimeout(180_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');

    const uid = await uidOf(MEMBER_EMAIL);
    await restoring([`userPicks/${uid}`]);
    const before = await submitted(uid);

    await page.goto('/race?view=picks');
    // A leftover submission opens on its confirmation screen; edit it so the test always starts from the form.
    await openPickForm(page);
    await fillEmptySlots(page);
    const eventName = await lockIn(page);

    let eventId = '';
    await expect.poll(async () => {
      const now = await submitted(uid);
      eventId = Object.keys(now).find((id) => !before[id] || canonical(before[id]) !== canonical(now[id])) ?? '';
      return eventId;
    }, { timeout: 20_000, message: 'a submitted lineup with submittedAt reaches userPicks' }).not.toBe('');
    const first = (await submitted(uid))[eventId];
    expect((first.aDrivers as unknown[]).filter(Boolean)).toHaveLength(3);

    // Seen afterwards: Profile history and Home's chip (League and Standings do not show a member's own picks).
    await page.goto('/profile?tab=history');
    const row = page.getByRole('button', { name: new RegExp(`R\\d+: ${escapeRe(eventName)}`) });
    await row.click();
    await expect(page.getByText(/^Submitted /).first()).toBeVisible();
    await page.goto('/');
    await expect(page.getByText('Lineup submitted', { exact: true })).toBeVisible({ timeout: 20_000 });

    // Edit: clear one pick, choose a different one, lock in again.
    await page.goto('/race?view=picks');
    await page.getByRole('button', { name: 'Edit Picks', exact: true }).click();
    const clear = page.getByRole('button', { name: /^Clear / }).first();
    const cleared = (await clear.getAttribute('aria-label'))!.slice('Clear '.length);
    await clear.click();
    await fillEmptySlots(page, [cleared]);
    await lockIn(page);
    await expect.poll(async () => withoutTime((await submitted(uid))[eventId] ?? {}), { timeout: 20_000, message: 'the edited lineup is stored' })
      .not.toBe(withoutTime(first));
  });
});
