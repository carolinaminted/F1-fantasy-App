import { test, expect } from '../fixtures.ts';
import { stagingBadge } from '../lib/app.ts';

// The dev server injects its client script into index.html; a production build never does.
test('a local run is served by the server E2E_BUILD names', async ({ anonPage: page, baseURL }) => {
  test.skip(new URL(baseURL!).hostname === 'f1.staging.carolinaminted.net', 'a hosted run has no local server to choose');
  const built = process.env.E2E_BUILD === '1';
  await page.goto('/');
  await expect(stagingBadge(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('script[src="/@vite/client"]'), built ? 'a production build' : 'the dev server').toHaveCount(built ? 0 : 1);
});
