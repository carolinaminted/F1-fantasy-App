import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { canonical } from '../lib/snapshot.ts';
import { getDoc, uidOf } from '../lib/staging-admin.ts';
import { escapeRe, openPickForm, slotGroup } from '../lib/picks-ui.ts';
import { activeBTeam, spendBTeam } from '../lib/picks-store.ts';
import { firstLock } from '../lib/season-clock.ts';

test.describe('pick limits', () => {
  test.use({ readOnly: false });

  test('J7: a team with no selections left cannot be picked, and the sheet says why', { tag: '@write' }, async ({ memberPage: page, requires, restoring }) => {
    test.skip(test.info().project.name !== 'desktop', 'one write per run: desktop only');
    test.setTimeout(150_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before } = await firstLock();
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    const uid = await uidOf(MEMBER_EMAIL);
    await restoring([`userPicks/${uid}`]);
    const team = await activeBTeam();
    await spendBTeam(uid, team.id, first.id);
    const stored = async () => canonical((await getDoc(`userPicks/${uid}`))?.[first.id] ?? null);
    const target = await stored();

    await page.goto('/race?view=picks');
    await expect(page.getByRole('button', { name: first.name, exact: true })).toBeVisible({ timeout: 30_000 });
    await openPickForm(page);
    const group = slotGroup(page, 'Team');
    // A saved lineup fills the slot; clearing it is a local edit, and leaves the team as no slot's current pick.
    const clear = group.locator('button[aria-label^="Clear "]');
    if (await clear.count()) await clear.click();
    await group.getByRole('button', { name: 'Team', exact: true }).click();
    const sheet = page.getByRole('dialog');
    const option = sheet.getByRole('button').filter({ hasText: new RegExp(`^${escapeRe(team.name)}`) });
    await expect(option).toBeDisabled();
    await expect(option).toContainText('Limit reached');
    await option.click({ force: true }); // a disabled button takes no click
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(group.locator('button[aria-label^="Clear "]'), 'the slot stays empty').toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Lock In (Picks|Partial Lineup)$/ })).toBeDisabled();
    expect(await stored(), 'nothing was saved for the open race').toBe(target);
  });
});
