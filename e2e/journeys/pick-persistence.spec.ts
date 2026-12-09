import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { uidOf } from '../lib/staging-admin.ts';
import { fillEmptySlots, lineupNames, lockIn, openPickForm } from '../lib/picks-ui.ts';
import { submittedPicks } from '../lib/picks-store.ts';
import { firstLock } from '../lib/season-clock.ts';

const SUBMITTED = { level: 2, name: 'Picks Submitted', exact: true } as const;

test.describe('pick persistence', () => {
  test.use({ readOnly: false });

  test('J6: a submitted lineup survives a reload and shows the same in a second session', { tag: '@write' }, async ({ memberPage: page, secondMemberPage: second, requires, restoring }) => {
    test.skip(test.info().project.name !== 'desktop', 'one write per run: desktop only');
    test.setTimeout(180_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before } = await firstLock();
    // The picks view opens on the first race only while it is still open.
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    const uid = await uidOf(MEMBER_EMAIL);
    await restoring([`userPicks/${uid}`]);

    await page.goto('/race?view=picks');
    await expect(page.getByRole('button', { name: first.name, exact: true })).toBeVisible({ timeout: 30_000 });
    await openPickForm(page);
    await fillEmptySlots(page);
    const lineup = await lineupNames(page);
    const startedAt = Date.now();
    await lockIn(page);
    await expect.poll(async () => {
      const at = (await submittedPicks(uid))[first.id]?.submittedAt;
      return typeof at === 'string' && Date.parse(at) >= startedAt - 60_000;
    }, { timeout: 20_000, message: `userPicks/${first.id} carries a fresh submittedAt` }).toBe(true);

    await page.reload();
    await expect(page.getByRole('heading', SUBMITTED)).toBeVisible({ timeout: 30_000 });
    await openPickForm(page);
    expect(await lineupNames(page), 'after a reload').toEqual(lineup);

    await second.goto('/race?view=picks');
    await expect(second.getByRole('heading', SUBMITTED)).toBeVisible({ timeout: 30_000 });
    await openPickForm(second);
    expect(await lineupNames(second), 'in a second session').toEqual(lineup);
  });
});
