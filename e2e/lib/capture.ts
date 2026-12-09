import { expect, type Locator, type Page } from '@playwright/test';
import { signedInMarker, stagingBadge } from './app.ts';
import type { Surface } from '../surfaces.ts';

// The clock is frozen but Math.random is not: the easter egg, the sign-in transition variant and
// the red-flag screen use it. A seeded generator (mulberry32) makes two runs of the same code match.
export const DETERMINISM_INIT = `(() => {
  let s = 0x2f6b1d3;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

// LoadingSkeleton's Skeleton (bg-pure-white/5) and the Dashboard placeholder containers (bars are bg-pure-white/10);
// animate-pulse alone also marks live dots and badges that never go away.
export const LOADING_PLACEHOLDER = '.animate-pulse.bg-pure-white\\/5, .animate-pulse:has(.bg-pure-white\\/10)';

export async function settle(page: Page, surface: Pick<Surface, 'role' | 'ready' | 'steps'>): Promise<void> {
  await expect(stagingBadge(page), 'the STAGING badge must render on every surface').toBeVisible({ timeout: 20_000 });
  if (surface.role === 'anon') await expect(page.locator('#login-email')).toBeVisible({ timeout: 20_000 });
  else {
    await expect(signedInMarker(page, surface.role), `a ${surface.role} surface must render signed in`).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#login-email')).toBeHidden();
  }
  if (surface.steps) await surface.steps(page);
  if (surface.ready) await expect(surface.ready(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(LOADING_PLACEHOLDER).filter({ visible: true }), 'loading skeletons still visible').toHaveCount(0, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

// Fails when the document, or a vertical scroller such as the app shell's <main>, scrolls sideways,
// naming the outermost offending elements. The app shell is fixed and overflow-hidden, so in-app
// overflow never reaches the document: it makes the overflow-y-auto scroller (whose overflow-x then
// computes to auto) swipeable sideways instead. Elements marked overflow-x-auto or overflow-auto
// are meant to scroll sideways and are skipped.
export async function assertFits(page: Page, allowPx = 0): Promise<void> {
  const r = await page.evaluate((allow) => {
    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
      const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
      return `${el.tagName.toLowerCase()}${id}${cls}${text ? ` "${text}"` : ''}`;
    };
    const de = document.documentElement;
    const scrolls = (v: string) => v === 'auto' || v === 'scroll';
    const meantToScrollSideways = (el: Element) => /(^|[\s:])overflow-(x-)?(auto|scroll)(\s|$)/.test(el.getAttribute('class') ?? '');
    const overflowing: { root: Element; edge: number; by: number }[] = [];
    if (de.scrollWidth > de.clientWidth + Math.max(1, allow)) overflowing.push({ root: document.body, edge: de.clientWidth, by: de.scrollWidth - de.clientWidth });
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (scrolls(s.overflowY) && scrolls(s.overflowX) && !meantToScrollSideways(el) && el.scrollWidth > el.clientWidth + Math.max(1, allow)) {
        overflowing.push({ root: el, edge: el.getBoundingClientRect().left + el.clientWidth, by: el.scrollWidth - el.clientWidth });
      }
    }
    if (overflowing.length === 0) return null;
    const { root, edge, by } = overflowing[0];
    const overflows = (el: Element | null) => !!el && el.getBoundingClientRect().right > edge + 1 && el.getBoundingClientRect().width > 0;
    const offenders: string[] = [];
    for (const el of root.querySelectorAll('*')) {
      if (overflows(el) && !overflows(el.parentElement === root ? null : el.parentElement)) {
        offenders.push(`${describe(el)} right=${Math.round(el.getBoundingClientRect().right)}`);
        if (offenders.length >= 5) break;
      }
    }
    return { by, where: root === document.body ? '' : ` inside ${describe(root).slice(0, 60)}`, offenders };
  }, allowPx);
  if (r) throw new Error(`page overflows horizontally by ${r.by}px${r.where}: ${r.offenders.join('; ') || 'no element found'}`);
}

// Two identical consecutive shots mean the page has stopped changing.
export async function stableScreenshot(
  page: Page,
  opts: { mask: Locator[]; attempts?: number; intervalMs?: number },
): Promise<{ png: Buffer; stable: boolean }> {
  const shot = () => page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', mask: opts.mask, maskColor: '#FF00FF', scale: 'css' });
  const attempts = opts.attempts ?? 8;
  let prev = await shot();
  for (let i = 1; i < attempts; i++) {
    await page.waitForTimeout(opts.intervalMs ?? 400);
    const next = await shot();
    if (next.equals(prev)) return { png: next, stable: true };
    prev = next;
  }
  return { png: prev, stable: false };
}

export const ariaText = (page: Page): Promise<string> => page.locator('body').ariaSnapshot();
