# Liquid Glass v2 Rollout, Batch 4 (Profile, League, Sign-in) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the League page (its links, the Hall of Fame and the dues sheet), your own Profile (and the `ProfilePage` inside the Standings inspection modal), and the sign-in screen to the v2 material and to Open. `ui/Sheet` and `ui/Drawer` lose their last fills, because every page that opens them is v2 after this batch. Before any shot is taken, the verification harness gets the fixes batch 3's final review asked for.

**Architecture:** `LeagueHubPage` and `AuthScreen` wrap themselves in `PageShell glassV2 bare`. `ProfilePage` wraps itself in `PageShell glassV2={showsOwnStanding}`, so it is v2 as your own page, inherits the scope inside the Standings modal, and stays v1 inside the admin member view. The League's top tile (the Hall of Fame tile) and Profile's identity tile bend; Profile's six stat tiles already bend inside a v2 scope. Hand-rolled fills become glass pills, nested glass alerts with a tone edge, hairlines, or nothing, and hover fills give way to an ink change. Verification: a wheel whose scroller left the page fails; `si-contrast.sh` reads only the shots a run recorded and fails on the run's own failures; probes skip the band above the bottom nav; a new `signed-out.mjs` shoots the sign-in screen without signing in; `pxdiff.py` measures how two shots differ, to settle `v1-same.sh`'s flapping; and preview mocks render the real `ProfilePage` and `LeagueHubPage` over fixed data.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, the vendored `components/liquid-glass/` engine behind `lazy.tsx`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (sections 1–4, the batch 4 row, the "Profile, League, Auth" inventory line, and section 3's rule that the League and Profile headers bend) and `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (section 5). Read both first. `docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-3-picks.md` built the tools reused here and set the pattern this plan follows; `DESIGN.md` `### v2 rollout` is the current rulebook. The inventory's line numbers (`ProfilePage.tsx:328, 348`, `HistoryList.tsx:142, 176, 228`, `PenaltyManager.tsx:46`, `AuthScreen.tsx:353`) predate later commits; every step below quotes the current text. Tracker item `[GLASS-22]` carries a comment from batch 3's final review; its harness items are Task 1, Steps 1–5.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with `Refs: [GLASS-22]`, then a blank line, then `Co-Authored-By: Claude <model> <noreply@anthropic.com>`, naming the model that writes the commit (batch 2 ruling). The heredocs below say `Claude Opus 5.5`; if a different model writes the commit, put its name there instead. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh`, which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` backs up and restores the root `dev-preview.*` files around its own run.
- Run the app only with `--mode staging`, on port 5198. Never touch production. `signed-in.mjs` and `signed-out.mjs` abort every production request and every write.
- Sign in at most twice in this batch (Task 6), at least 15 minutes apart, and the first at least 15 minutes after batch 3's last sign-in (2026-12-11T05:19:47Z): Firebase throttles repeated password sign-ins per account. On `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report. `signed-out.mjs` never signs in and costs none of the two.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. This batch does not edit `styles/glass.css`. If a later fix must, keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as the test spells it, keep every Clear-scoped selector paired with its Open twin in the same list, and keep the v2 blocks after every v1 block.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` and `g-wash` are plain classes, never utilities.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`). An inline `boxShadow` on a glass element replaces the material's shadow, so it restates the material's layers, starting with `var(--g-rim-inset, 0 0 #0000)`.
- A structural surface (a tile, a card, a sub-panel) carries `g-surface`. A control (button, input, chip, pill, menu), a lifted row or card, a modal, a drawer, a sheet, an alert and a tooltip never does.
- Do not add `glass-interactive` to a see-through card: the hover sheen (`--g-sheen`) is still outside the contrast model (rollout spec, "Carried from the Home trial").
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint. No new colour values: use existing tokens and values already in the file.
- Pages without `data-glass-v2` must not change, with the one exception decision 2 names. Prove the v1 views with `v1-same.sh` under the rule Task 1 Step 5 settles.
- Never byte-compare headless shots of lens tiles (WebGL's first frame varies). Judge lens tiles from real-browser shots, sampling 20px inside the rim.
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 6 review.

1. **League and sign-in are glass v2 as a whole.** `LeagueHubPage` takes the scope at its root, so the Hall of Fame view and the dues sheet are in it (the sheet renders inside the page). `AuthScreen` takes it at its root, so in light the stronger field now shows behind the sign-in card too.
2. **`ProfilePage` takes the scope only as your own page** (`glassV2={showsOwnStanding}`). In the Standings inspection modal it already sits in Standings' scope, which is how its fills, left for this batch by batch 1, now convert. The admin member view (`AdminUserProfileView`) is v1 until batch 5, but it renders the same `ProfilePage`, so it takes this batch's class changes a batch early, as the Hall of Fame took `RaceChart`'s in batch 1. There its fills become v1 glass pills and panels; it never bends, because admin mounts no engine.
3. **What bends.** Profile's identity tile is its top tile and bends (`lens={statLens}`, off in the modal); its six stat tiles already bend in a v2 scope. The League's top tile is the Hall of Fame tile and bends. The Hall's honours tiles do not: their checkered overlay would meet the lens-wrapper issue parked from the Home trial (`ChampionHero`), and the Hall is reached through the League's top tile. The sign-in screen does not bend: `GlassEngineProvider` is not mounted signed out. Profile, with seven lens tiles, gets the frame-rate check; on a FAIL the four category tiles drop to the Crystal look (Task 6 Step 8).
4. **Surfaces and controls.** These are surfaces, which Open hides: every `Tile` on these pages (the identity tile, Appearance, the usage tile, each history race, the Hall of Fame tile, the four link cards, the Hall's honours and empty-state tiles). These stay glass: the history category buttons and the League's secondary buttons (now `glass-pill`), the account menu, the dues sheet, the usage and scoring modals, and the two alerts. The podium steps and the P22 Award card stay glass, as they were signed off on Home inside the champion tile. The Hall's checkered overlays carry `g-wash`.
5. **The sign-in card is not a surface.** It is the form's own panel, as a modal is, so Open keeps it: on the sign-in screen Open differs from Clear only in the field.
6. **History stays a stack of tiles.** Each race is its own surface and expands on its own; restructuring it into one glass list is out of this batch's scope. The expanded body loses its fill and keeps its hairline. The usage-history modal's rows become a plain hairline list.
7. **Hover fills go; the ink changes instead,** as in batch 3: the account menu's items, the usage rows and their headers, the history rows, and the sheet's and drawer's close buttons. Edit Details takes `text-ghost-white` so its hover has somewhere to go.
8. **Two alerts, as batch 3's callouts.** The Score Adjustment panel (history) and Access Blocked (sign-up) become nested glass with the danger tone as their edge and no tint fill; a nested tone tint is modelled in batch 5. Neither pulses any more, nor does the sign-in error line: a pulsing alert spends half its time at half opacity, which the contrast model does not cover.
9. **Venmo's blue stays solid.** The two pay buttons (`LeagueLinks`, `DuesStatus`) keep the third party's brand colour and say so with a `glass:solid` note; `DESIGN.md` gains them in its solid-on-purpose list. Donate Now stays the solid red action.
10. **Inks follow the theme.** Green becomes `text-tone-success`, yellow `text-tone-warning`, and small red text that is read `text-tone-danger` (the dues buttons, Adjusted, the penalty figures and reason, the menu's status lines, the form errors, Access Blocked, the scoring modal's race names). The paid badge takes `TONE_THEME.success`. Icons and the Donate Now fill keep `primary-red`.
11. **`ui/Sheet` and `ui/Drawer` convert.** The grab handle is a mark, drawn in the muted ink (`bg-highlight-silver/50`) rather than a white fill; both close buttons lose their hover fill. Their users after this batch are all v2 (Picks, Standings, League) apart from the dev gallery.
12. **The sign-in cover's progress track is a meter track,** so it moves to the permanent exceptions beside the other meter tracks, unchanged. The cover itself is shell (it mounts its own field outside every page) and waits for promotion.
13. **`PenaltyManager` waits for batch 5.** It renders only when `onUpdatePenalty` is passed, which only the admin member view does.
14. **The harness fixes from `[GLASS-22]`:** a wheel whose scroller left the page now fails; `si-contrast.sh` fails on the run's `failed` list and reads only the shots the run recorded, so stale files in a reused outdir no longer count; probes skip the 32px band above the bottom nav, where its shadow falls; long pages scroll about 1500px; and `v1-same.sh`'s flapping is measured with `pxdiff.py` and settled by a rule (Task 1 Step 5).
15. **Staging cannot show some states.** The E2E member may have paid dues, may hold no penalised race, and its usage lists are unknown. A preview mock of the real `ProfilePage` covers the identity tile with unpaid dues, a penalised and a missed race, the usage modal and the account menu; a mock of the real `LeagueHubPage` covers the dues sheet. The sign-in states (sign-up, reset, a wrong code, Access Blocked) are reached signed out, with the invitation-code callable answered inside the browser.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `probe-points.mjs`, `si-contrast.sh`, `v1-same.sh` (fixed); `signed-out.mjs`, `pxdiff.py` (new); `preview.tsx` (`?profile=`, `?league=` mocks, the nav's label); `b4-pages.json`, `b4-preview.json`, `b4-auth.json`; shots under `b4/` | 1, 6 |
| `components/ui/Sheet.tsx`, `components/ui/Drawer.tsx` | The handle and the close buttons | 2 |
| `components/LeagueHubPage.tsx`, `components/league/*.tsx` | The scope, the bending top tile, buttons, washes, the dues badge and Venmo | 3 |
| `components/ProfilePage.tsx`, `components/profile/{HistoryList,UsageSection,AccountMenu,EditProfileForm}.tsx` | The scope, the identity lens, lists, the alert, menu, inks | 4 |
| `components/AuthScreen.tsx`, `utils/glassSweep.ts` | The scope, the blocked alert, inks; the cover's track | 5 |
| `utils/glassSweep.test.ts` | Eighteen entries out (73 → 70 → 66 → 57 → 55) | 2, 3, 4, 5 |
| `DESIGN.md` | The v2 rollout note and the solid-on-purpose list | 6 |

Allowlist arithmetic: 73 entries now. Task 2 removes three (`ui/Sheet.tsx` two, `ui/Drawer.tsx` one) → 70. Task 3 removes four (`league/LeagueLinks.tsx` two, `league/DuesStatus.tsx` one, `league/SeasonPodium.tsx` one) → 66. Task 4 removes nine (`ProfilePage.tsx` one, `profile/HistoryList.tsx` three, `profile/UsageSection.tsx` two, `profile/AccountMenu.tsx` three) → 57. Task 5 removes two (`AuthScreen.tsx`, and `LoginTransition.tsx`, which moves to `PERMANENT_LINES`) → 55. The test count stays at 247 throughout: this batch adds no test, and the sweep's own tests enforce every entry it removes.

---

### Task 1: Verification tools

Tracker: `[GLASS-22]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which is gitignored.

**Files:**
- Create (gitignored): `.superpowers/glass-v2/signed-out.mjs`, `.superpowers/glass-v2/pxdiff.py`, `.superpowers/glass-v2/b4-pages.json`, `.superpowers/glass-v2/b4-preview.json`, `.superpowers/glass-v2/b4-auth.json`
- Replace (gitignored): `.superpowers/glass-v2/si-contrast.sh`
- Modify (gitignored): `.superpowers/glass-v2/probe-points.mjs`, `.superpowers/glass-v2/preview.tsx`, and `.superpowers/glass-v2/v1-same.sh` only if Step 5's rule says so

**Interfaces:**
- Consumes: `run-preview.sh <command…>` (serves the preview on :5199 while the command runs), `preview-shots.mjs <outdir> <cases.json>` (clicks take an array, `dialog:` prefix allowed), `signed-in.mjs <outdir> <pages.json>` (one `click` string), `sample.py`, `lint.sh`.
- Produces: `wheel(page, px)` that throws on a scroller that left the page; probes that skip the band above `nav[aria-label="Main"]`; `si-contrast.sh <dir>` (reads `<dir>/result.json`; `<name> FAILED 0 <reason>` for each entry of its `failed` list; `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES`, `ERROR` as before; reads only recorded shots); `signed-out.mjs <outdir> <cases.json>` (writes `result.json` with `shots`, `answered`, `blocked`, `failed`); `pxdiff.py <a.png> <b.png>` (`same`, or `<n> px differ, box x0,y0-x1,y1, max channel delta <d>`); the preview's `?profile=own` and `?league=dues|page`.

- [ ] **Step 1: `wheel` fails when its scroller left the page**

In `.superpowers/glass-v2/probe-points.mjs`, replace

```js
    top = await page.evaluate(scrolledTop);
    if (top !== before) return;
```

with

```js
    top = await page.evaluate(scrolledTop);
    // -1: the marked scroller left the DOM (the page re-rendered), which proves nothing; batch 3 counted it as moved.
    if (top === -1) throw new Error(`scroll: the ${px}px wheel's scroller left the page before it could be read`);
    if (top !== before) return;
```

- [ ] **Step 2: Probes skip the band above the bottom nav**

In `.superpowers/glass-v2/probe-points.mjs`, replace

```js
  const below = header ? header.getBoundingClientRect().bottom + 32 : 0;
```

with

```js
  const below = header ? header.getBoundingClientRect().bottom + 32 : 0;
  // The bottom nav's own drop shadow falls in the 32px above it (3.96:1 in batch 3, the shell's, on [GLASS-24]).
  // Desktop hides the nav (height 0), and then nothing is skipped.
  const navBox = document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect();
  const above = navBox && navBox.height > 0 ? navBox.top - 32 : innerHeight;
```

replace

```js
      if (y <= below || y >= innerHeight) return false;
```

with

```js
      if (y <= below || y >= above) return false;
```

and in the header comment replace `as is one in the 32px band under the header, where the shell's own shadow falls` with `as is one in the 32px band under the header or above the bottom nav, where the shell's own shadows fall`. If a string is not found, read the file and make the equivalent change; report the difference.

- [ ] **Step 3: `si-contrast.sh` reads only recorded shots and fails on recorded failures**

Replace the whole of `.superpowers/glass-v2/si-contrast.sh` with:

```bash
#!/bin/bash
# si-contrast.sh <dir>: sample every probe of every shot the run's result.json records (signed-in.mjs, signed-out.mjs
# or preview-shots.mjs). Dark reads muted #C0C0C0, light the v2 muted #424247. One line per probe,
# "<shot> <probe> <worst>"; exit 1 if any worst is under 4.5:1, if the run recorded a failure (its failed list), if a
# recorded shot lacks its .png or .probes file or has no probe at all, or if sample.py fails on a probe. Only recorded
# shots are read, so a stale file an earlier run left in a reused outdir never counts (batch 3 final review). Every
# failure line carries 0 in its third field, so `awk '$3 < 4.5'` lists them all. A worst under about 2:1 means the
# point landed on text or a glyph: look at the PNG there before counting it.
set -uo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
D=${1%/}
if [ ! -f "$D/result.json" ]; then echo "si-contrast: no result.json in $D"; exit 1; fi
if ! listing=$(node -e '
  const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  for (const s of r.shots ?? []) console.log(`S\t${s}`);
  for (const f of r.failed ?? []) console.log(`F\t${f.name ?? f}\t${String(f.reason ?? "").replace(/\s+/g, " ")}`);
' "$D/result.json"); then
  echo "si-contrast: cannot read $D/result.json"; exit 1
fi
rc=0
shots=0
while IFS=$'\t' read -r kind a b; do
  case "$kind" in
    F) echo "$a FAILED 0 $b"; rc=1 ;;
    S)
      shots=$((shots + 1))
      base="$D/$(basename "$a" .png)"
      shot=$(basename "$base")
      if [ ! -f "$base.png" ]; then echo "$shot NO-PNG 0"; rc=1; continue; fi
      if [ ! -f "$base.probes" ]; then echo "$shot NO-PROBES-FILE 0"; rc=1; continue; fi
      ink=C0C0C0; [[ "$shot" == *-light-* ]] && ink=424247
      n=0
      while read -r _ name pts; do
        [ -z "${pts:-}" ] && continue
        n=$((n + 1))
        if ! out=$(python3 "$S/sample.py" "$base.png" "$ink" $pts 2>&1); then
          echo "$shot $name 0 ERROR ${out##*$'\n'}"; rc=1; continue
        fi
        w=$(printf '%s\n' "$out" | tail -1 | awk '{print $2}' | cut -d: -f1)
        echo "$shot $name $w"
        if awk -v w="$w" 'BEGIN { exit !(w < 4.5) }'; then rc=1; fi
      done < "$base.probes"
      if [ "$n" -eq 0 ]; then echo "$shot NO-PROBES 0"; rc=1; fi
      ;;
  esac
done <<< "$listing"
if [ "$shots" -eq 0 ]; then echo "si-contrast: $D/result.json records no shot"; rc=1; fi
exit $rc
```

- [ ] **Step 4: `signed-out.mjs`, the sign-in screen without signing in**

`.superpowers/glass-v2/signed-out.mjs`:

```js
// signed-out.mjs <outdir> <cases.json>: shoot the local app's sign-in screen (--mode staging), signed out, in the six
// combinations (dark/light × clear/frosted/open), with a .probes file beside each shot. It never signs in, so it costs
// none of the batch's two sign-ins. Every production request and every non-GET request is aborted, except the
// invitation-code callable when a case asks for a reply: that is answered here and never leaves the browser.
// cases.json: [{ "name": "auth-blocked", "click"?: ["Sign Up$"], "code"?: "LOL12345678", "reply"?: "invalid" | "blocked" }]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { probePoints } from './probe-points.mjs';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const BASE = process.env.SI_BASE ?? 'http://127.0.0.1:5198';
const [OUT, CASES] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(CASES, 'utf8'));
mkdirSync(OUT, { recursive: true });
const result = { ok: false, at: new Date().toISOString(), base: BASE, shots: [], answered: [], blocked: [], failed: [] };

const FORBIDDEN = ['formula-fantasy-1', 'lights-out-league-prod', 'lights-out-league-web', '45017321387',
  '193463400309', 'gen-lang-client-0034225567', 'f1.carolinaminted.net'];
const REPLIES = {
  invalid: { status: 200, body: { result: { valid: false } } },
  // The callable client turns RESOURCE_EXHAUSTED into functions/resource-exhausted, on which AuthScreen blocks.
  blocked: { status: 429, body: { error: { status: 'RESOURCE_EXHAUSTED', message: 'Too many attempts' } } },
};
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
let reply = null;

const browser = await chromium.launch({ executablePath: exe, headless: false });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await context.route('**/*', (route) => {
  const req = route.request();
  const url = req.url();
  const bare = url.split('?')[0];
  if (FORBIDDEN.some((f) => url.includes(f))) { result.blocked.push(`FORBIDDEN ${bare}`); return route.abort('blockedbyclient'); }
  if (reply && bare.endsWith('/validateInvitationCode')) {
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    result.answered.push(`${reply} ${req.method()} ${bare}`);
    const r = REPLIES[reply];
    return route.fulfill({ status: r.status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(r.body) });
  }
  // Signed out nothing needs to write; a stricter rule than signed-in.mjs's, and simpler to trust.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) { result.blocked.push(`WRITE ${req.method()} ${bare}`); return route.abort('blockedbyclient'); }
  return route.continue();
});
const page = await context.newPage();

const load = async (c, theme, glass) => {
  await page.goto(`${BASE}/`);
  await page.evaluate(([t, g]) => { localStorage.setItem('lol_theme', t); localStorage.setItem('lol_glass', g); }, [theme, glass]);
  await page.goto(`${BASE}/`);
  await page.getByRole('status', { name: 'Environment: STAGING' }).waitFor({ timeout: 30_000 });
  await page.locator('#login-email').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  for (const name of c.click ?? []) {
    await page.getByRole('button', { name: new RegExp(name) }).first().click();
    await page.waitForTimeout(800);
  }
  if (c.code) {
    reply = c.reply ?? null;
    await page.getByPlaceholder('LOL-XXXX-XXXX').fill(c.code);
    await page.getByRole('button', { name: /^Validate Code$/ }).click();
    await page.waitForTimeout(2500);
    reply = null;
  }
};

try {
  for (const c of cases) {
    let step = 'load';
    try {
      for (const theme of ['dark', 'light']) {
        for (const glass of ['clear', 'frosted', 'open']) {
          step = `${theme}-${glass}`;
          await load(c, theme, glass);
          const file = `${OUT}/${c.name}-${theme}-${glass}`;
          await page.screenshot({ path: `${file}.png` });
          writeFileSync(`${file}.probes`, (await page.evaluate(probePoints)).map(([n, pts]) => `probe ${n} ${pts}`).join('\n') + '\n');
          result.shots.push(`${file}.png`);
        }
      }
    } catch (e) { result.failed.push({ name: c.name, reason: `${step}: ${String(e).split('\n')[0]}` }); }
    const hit = result.blocked.find((b) => b.startsWith('FORBIDDEN'));
    if (hit) throw new Error(hit);
  }
  result.ok = result.failed.length === 0;
} catch (e) {
  result.reason = String(e).split('\n')[0];
}
await browser.close();
writeFileSync(`${OUT}/result.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ ok: result.ok, shots: result.shots.length, answered: result.answered.length, blocked: result.blocked.length, failed: result.failed, reason: result.reason }));
process.exit(result.ok ? 0 : 1);
```

- [ ] **Step 5: `pxdiff.py`, and a rule for `v1-same.sh`'s flapping**

`.superpowers/glass-v2/pxdiff.py`:

```python
#!/usr/bin/env python3
"""pxdiff.py <a.png> <b.png>: how two same-size PNGs differ. Prints `same`, or the count of differing pixels, their
bounding box in screenshot pixels and the largest difference in any one channel."""
import atexit, os, shutil, struct, subprocess, sys, tempfile

TMP = tempfile.mkdtemp(prefix='glass-v2-diff-')
atexit.register(shutil.rmtree, TMP, True)

def bmp(png, name):
    if not os.path.isfile(png):
        sys.exit(f'pxdiff.py: no such PNG: {png}')
    out = os.path.join(TMP, name)
    subprocess.run(['sips', '-s', 'format', 'bmp', png, '--out', out], check=True, capture_output=True)
    d = open(out, 'rb').read()
    off = struct.unpack('<I', d[10:14])[0]
    w, h = struct.unpack('<ii', d[18:26])
    bpp = struct.unpack('<H', d[28:30])[0] // 8
    return d, off, w, h, bpp

a, ao, w, h, ab = bmp(sys.argv[1], 'a.bmp')
b, bo, w2, h2, bb = bmp(sys.argv[2], 'b.bmp')
if (w, h) != (w2, h2):
    sys.exit(f'pxdiff.py: sizes differ: {w}x{abs(h)} and {w2}x{abs(h2)}')
rows = abs(h)
sa, sb = (w * ab + 3) & ~3, (w * bb + 3) & ~3
n, worst, box = 0, 0, [w, rows, -1, -1]
for r in range(rows):
    y = rows - 1 - r if h > 0 else r  # a positive height stores the rows bottom-up
    ra, rb = a[ao + r * sa:ao + r * sa + w * ab], b[bo + r * sb:bo + r * sb + w * bb]
    if ab == bb and ra == rb:
        continue
    for x in range(w):
        pa, pb = ra[x * ab:x * ab + 3], rb[x * bb:x * bb + 3]
        if pa != pb:
            n += 1
            worst = max(worst, *(abs(pa[i] - pb[i]) for i in range(3)))
            box = [min(box[0], x), min(box[1], y), max(box[2], x), max(box[3], y)]
print('same' if n == 0 else f'{n} px differ, box {box[0]},{box[1]}-{box[2]},{box[3]}, max channel delta {worst}')
```

Then run `v1-same.sh` three times and measure every `DIFFERENT`:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
mkdir -p $S/b4
for i in 1 2 3; do $S/v1-same.sh b4/flap$i > $S/b4/flap$i.txt; echo "run $i exit $?"; done
for i in 1 2 3; do
  grep DIFFERENT $S/b4/flap$i.txt | while read -r name _; do
    case $name in v1-banners-*) ref=$S/b0/$name.png ;; *) ref=$S/base/$name.png ;; esac
    echo "run $i $name: $(python3 $S/pxdiff.py "$ref" "$S/b4/flap$i/$name.png")"
  done
done
```

Batch 3 saw `v1-banners-dark-clear` come out `DIFFERENT` on runs 1 and 3. Apply the first rule that fits, record the figures for the `[GLASS-22]` entry in Task 6, and go on:

- **No `DIFFERENT` in the three runs:** the flap did not reproduce. Change nothing; keep the two-run rule.
- **Every `DIFFERENT` has `max channel delta` 2 or less:** that is raster noise in the headless shell, not a change anyone can see. In `.superpowers/glass-v2/v1-same.sh`, replace

```bash
    if cmp -s "$S/$ref.png" "$OUT/$name.png"; then echo "$name identical"; else echo "$name DIFFERENT"; rc=1; fi
```

with

```bash
    if cmp -s "$S/$ref.png" "$OUT/$name.png"; then echo "$name identical"; continue; fi
    d=$(python3 "$S/pxdiff.py" "$S/$ref.png" "$OUT/$name.png")
    # The headless shell's raster flaps by a channel level or two on dark shots (batch 4, three runs measured); more is real.
    if [[ "$d" =~ max\ channel\ delta\ ([0-9]+)$ ]] && [ "${BASH_REMATCH[1]}" -le 2 ]; then echo "$name identical~ ($d)"
    else echo "$name DIFFERENT ($d)"; rc=1; fi
```

  and from then on count `identical~` as identical. Rerun `v1-same.sh b4/flap4` once to see it print eight `identical` or `identical~` lines.
- **Any `DIFFERENT` with a delta above 2:** something in the page varies between runs (an animation phase, a font swap). Do not change `v1-same.sh`. Open both PNGs at the box, describe what differs, keep the two-run rule, and report it at the Task 6 review.

- [ ] **Step 6: The preview mocks, and the preview's nav labelled as the app's**

In `.superpowers/glass-v2/preview.tsx`, directly below the header comment line

```tsx
// ?picks=open|submitted|partial|locked|cancelled (&fail): the real Picks view over fixed data (batch 3).
```

add the lines

```tsx
// ?profile=own: your own Profile (the real ProfilePage) over fixed data (batch 4).
// ?league=dues|page: the real League page, with an unpaid member's dues sheet open or not (batch 4).
```

Directly above the line

```tsx
const page = RACE ? race : PICKS ? picks : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

insert:

```tsx
// ?profile=own: your own Profile over fixed data, for what the E2E member's history may not hold: unpaid dues, a
// penalised race (R3, its Score Adjustment), a missed race (R4), and usage lists with known names for the usage modal.
// The rank read fails signed out and leaves the rank at "—". Loaded lazily, as ?picks is, so other views never fetch it.
const PROFILE = q.get('profile');
const ProfileMock = React.lazy(async () => {
  const [{ default: ProfilePage }, { SeasonProvider }, { ToastProvider }, { EntityClass }, { DEFAULT_POINTS_SYSTEM }] = await Promise.all([
    import('./components/ProfilePage.tsx'), import('./contexts/SeasonContext.tsx'), import('./contexts/ToastContext.tsx'),
    import('./types.ts'), import('./constants.ts')]);
  const at = (days: number, hours = 0) => new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();
  const TEAMS = [['scarlet', 'Scarlet', '#DC2626', 'A'], ['azure', 'Azure', '#2563EB', 'A'],
    ['emerald', 'Emerald', '#059669', 'B'], ['silver', 'Silver', '#9CA3AF', 'B']] as const;
  const constructors = TEAMS.map(([id, name, color, cls]) => ({ id, name, color, class: EntityClass[cls], isActive: true }));
  const drivers = TEAMS.flatMap(([id, name, , cls]) => [1, 2].map((n) => ({ id: `${id}${n}`, name: `${name} Driver ${n}`,
    constructorId: id, class: EntityClass[cls], isActive: true })));
  const SPOTS = [['Bahrain', 'Sakhir'], ['Saudi Arabia', 'Jeddah'], ['Australia', 'Melbourne'], ['Japan', 'Suzuka']];
  const events = SPOTS.map(([country, location], i) => ({
    id: `r${i + 1}`, round: i + 1, name: `${country} GP`, country, location, circuit: `${location} circuit`, hasSprint: false,
    lockAtUtc: at(-28 + i * 7, -24), softDeadlineUtc: at(-28 + i * 7, -24), raceAtUtc: at(-28 + i * 7),
  }));
  const LINEUP = { aTeams: ['scarlet', 'azure'], bTeam: 'emerald', aDrivers: ['scarlet1', 'azure1', 'azure2'],
    bDrivers: ['emerald1', 'silver1'], fastestLap: 'scarlet2' };
  const seasonPicks = { r1: LINEUP, r2: LINEUP, r3: { ...LINEUP, penalty: 0.2, penaltyReason: 'Lineup changed after the lock' } };
  const season = { scoredEventIds: new Set(['r1', 'r2', 'r3', 'r4']), seasonId: '2027', label: '2027 season',
    status: 'active', champions: [], finalPodium: [], p22Award: [] } as never;
  const user = { id: 'preview', email: 'preview@example.invalid', displayName: 'Jordan Hale', firstName: 'Jordan',
    lastName: 'Hale', duesPaidStatus: 'Unpaid' };
  return { default: () => (
    <SeasonProvider season={season}>
      <ToastProvider>
        <ProfilePage user={user as never} seasonPicks={seasonPicks as never} raceResults={{}} pointsSystem={DEFAULT_POINTS_SYSTEM}
          allDrivers={drivers} allConstructors={constructors} setActivePage={() => {}} events={events}
          cancelledEventIds={new Set<string>()} leaderboardCache={null} />
      </ToastProvider>
    </SeasonProvider>
  ) };
});
const profile = <React.Suspense fallback={null}><ProfileMock /></React.Suspense>;

// ?league=dues|page: the real League page in a memory router, as an unpaid member sees it: with the dues sheet open
// (the E2E member may have paid, and then never sees it) or without. Its Firestore reads fail signed out and fall back.
const LEAGUE = q.get('league');
const LeagueMock = React.lazy(async () => {
  const [{ default: LeagueHubPage }, { MemoryRouter }, { SeasonProvider }, { ToastProvider }] = await Promise.all([
    import('./components/LeagueHubPage.tsx'), import('react-router-dom'), import('./contexts/SeasonContext.tsx'),
    import('./contexts/ToastContext.tsx')]);
  const season = { scoredEventIds: new Set<string>(), seasonId: '2027', label: '2027 season', status: 'active',
    champions: [], finalPodium: [], p22Award: [] } as never;
  const user = { id: 'preview', email: 'preview@example.invalid', displayName: 'Jordan Hale', duesPaidStatus: 'Unpaid' } as never;
  return { default: () => (
    <MemoryRouter initialEntries={[LEAGUE === 'dues' ? '/league?dues=1' : '/league']}>
      <SeasonProvider season={season}>
        <ToastProvider>
          <LeagueHubPage user={user} />
        </ToastProvider>
      </SeasonProvider>
    </MemoryRouter>
  ) };
});
const league = <React.Suspense fallback={null}><LeagueMock /></React.Suspense>;

```

Then change that `const page` line to:

```tsx
const page = RACE ? race : PICKS ? picks : PROFILE ? profile : LEAGUE ? league : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

Finally give the preview's tab bar the app's label, so the probes skip the band above it as they do in the app. Replace

```tsx
  <nav className={`${POS} inset-x-3 bottom-3 z-50 grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden`}>
```

with

```tsx
  <nav aria-label="Main" className={`${POS} inset-x-3 bottom-3 z-50 grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden`}>
```

An attribute paints nothing, so the v1 shots stay byte-identical (Step 10 checks).

- [ ] **Step 7: The case lists and a syntax check**

`.superpowers/glass-v2/b4-preview.json`:

```json
[
  { "name": "p-profile", "query": "profile=own" },
  { "name": "p-profile-low", "query": "profile=own", "scroll": 1500 },
  { "name": "p-history", "query": "profile=own", "click": ["^R3: Australia GP"], "scroll": 300 },
  { "name": "p-usage", "query": "profile=own", "click": ["^Class A Teams", "^Scarlet"] },
  { "name": "p-menu", "query": "profile=own", "click": ["^Manage Account"] },
  { "name": "p-dues", "query": "league=dues" }
]
```

`^R3: Australia GP` expands the penalised race; the click brings the row into view and the short scroll shows the body under it. `^Class A Teams` opens that usage list and `^Scarlet` opens Scarlet's usage modal.

`.superpowers/glass-v2/b4-auth.json`:

```json
[
  { "name": "auth-login" },
  { "name": "auth-reset", "click": ["^Forgot Password\\?$"] },
  { "name": "auth-signup", "click": ["Sign Up$"] },
  { "name": "auth-wrong", "click": ["Sign Up$"], "code": "LOL12345678", "reply": "invalid" },
  { "name": "auth-blocked", "click": ["Sign Up$"], "code": "LOL12345678", "reply": "blocked" }
]
```

`.superpowers/glass-v2/b4-pages.json`:

```json
[
  { "name": "profile", "path": "/profile", "perf": true },
  { "name": "profile-low", "path": "/profile", "scroll": 1500 },
  { "name": "menu", "path": "/profile", "click": "^Manage Account" },
  { "name": "league", "path": "/league", "perf": true },
  { "name": "league-low", "path": "/league", "scroll": 1500 },
  { "name": "hall", "path": "/league?view=hall" },
  { "name": "season", "path": "/league?view=hall&season=2026", "scroll": 1500 },
  { "name": "inspect", "path": "/standings?view=executive", "click": "^Inspect " }
]
```

`inspect` is batch 1's Team Inspection modal, whose `ProfilePage` this batch converts.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
node --check $S/probe-points.mjs && node --check $S/signed-out.mjs && bash -n $S/si-contrast.sh && bash -n $S/v1-same.sh \
  && python3 -c "import ast; ast.parse(open('$S/pxdiff.py').read())" \
  && node -e "for (const f of ['b4-pages','b4-preview','b4-auth']) JSON.parse(require('fs').readFileSync('$S/'+f+'.json','utf8'))" && echo tools-ok
```

Expected: `tools-ok`. Do not run `signed-in.mjs` now: the batch's sign-ins are spent in Task 6.

- [ ] **Step 8: Prove each failure**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2; T=$(mktemp -d)
node --input-type=module -e "
import { wheel, scrolledTop } from '$S/probe-points.mjs';
const page = { mouse: { move: async () => {}, wheel: async () => {} }, waitForTimeout: async () => {},
  evaluate: async (fn) => (fn === scrolledTop ? -1 : 0) };
try { await wheel(page, 700); console.log('wheel passed'); } catch (e) { console.log(String(e)); }"
cp $S/b3/si/picks-dark-clear.png "$T/x-dark-clear.png"; cp $S/b3/si/picks-dark-clear.probes "$T/x-dark-clear.probes"
cp $S/b3/si/picks-dark-clear.png "$T/z-dark-clear.png"; echo "probe lens-0 5000,5000" > "$T/z-dark-clear.probes"
printf '{ "shots": ["%s/x-dark-clear.png"], "failed": [{ "name": "y", "reason": "dark-clear: Error: boom" }] }\n' "$T" > "$T/result.json"
$S/si-contrast.sh "$T" > "$T/out.txt"; echo "failed-list exit $?"; grep -E "FAILED|z-dark-clear" "$T/out.txt"; grep -c "^x-dark-clear " "$T/out.txt"
printf '{ "shots": [], "failed": [] }\n' > "$T/result.json"
$S/si-contrast.sh "$T"; echo "no-shots exit $?"
rm -rf "$T"
```

Expected, in order: `Error: scroll: the 700px wheel's scroller left the page before it could be read`; `failed-list exit 1`, then `y FAILED 0 dark-clear: Error: boom` and no `z-dark-clear` line (the stale shot, whose probe would `ERROR`, is never read), then a count of 1 or more `x-dark-clear` lines; `si-contrast: … records no shot`, `no-shots exit 1`. If `b3/si/picks-dark-clear.*` is gone, use any `.png` and `.probes` pair under `b3/si/` or `b2/si/`.

Then the nav band:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2; T=$(mktemp -d)
echo '[{ "name": "x", "query": "picks=open", "scroll": 1500 }]' > "$T/c.json"
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs "$T/shots" "$T/c.json"
awk '{ for (i = 3; i <= NF; i++) { split($i, p, ","); if (p[2] > m) m = p[2] } } END { print "max-y", m }' "$T"/shots/*.probes
rm -rf "$T"
```

Expected: `{"ok":true,"shots":6,"failed":[]}`, then `max-y` with a value under 1472. The preview's nav is 64px tall, 12px off the bottom of an 844px viewport, so its top is at 768 and the skipped band starts at 736 (1472 in screenshot pixels).

- [ ] **Step 9: The before sets, which also prove the mocks and the signed-out run**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
$S/run-preview.sh node $S/preview-shots.mjs $S/b4/before $S/b4-preview.json
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-out.mjs $S/b4/auth-before $S/b4-auth.json; kill $APP
```

Expected: `{"ok":true,"shots":36,"failed":[]}`, then `{"ok":true,"shots":30,"answered":12,…,"failed":[]}` (six `auth-wrong` and six `auth-blocked` answers). Check `$S/b4/auth-before/result.json`: `blocked` holds only `WRITE …` entries; a `FORBIDDEN` entry means the local app reached for production: stop and report. A failed entry naming a click means a button name changed: read the case's PNG, fix the regex, rerun that run. Open these (Read tool):

| Shot | Must show |
|---|---|
| `b4/before/p-profile-dark-clear` | "PROFILE", the Jordan Hale identity tile with "Dues: Unpaid", Appearance, Scoring Breakdown |
| `b4/before/p-history-dark-clear` | The R3 Australia GP row expanded, with the red "Score Adjustment" panel ("0 raw − 0 penalty = 0 pts", the reason) |
| `b4/before/p-usage-dark-clear` | "Usage History: Scarlet" over a dimmed page, listing R1, R2 and R3 in grey-filled rows |
| `b4/before/p-menu-dark-clear` | The open account menu: Edit Details, a divider, Reset Password |
| `b4/before/p-dues-dark-clear` | "Pay League Dues" as a sheet over the League page, the memo box and the blue "Pay with Venmo" button |
| `b4/auth-before/auth-login-dark-clear` | The sign-in card: logo, Email Address, Password, Log In |
| `b4/auth-before/auth-wrong-dark-clear` | "Registration Code" with "Incorrect code. Please try again." and the error line, both yellow |
| `b4/auth-before/auth-blocked-dark-clear` | The red "Access Blocked" box with a countdown near 10:00 |

If a preview shot is blank or shows Home, the mock failed: read `$S/vite.log`, fix `preview.tsx`, rerun. If `p-history` shows the row but not the panel, raise its `scroll` in `b4-preview.json` until it does. These shots are v1, so do not run `si-contrast.sh` on them.

- [ ] **Step 10: Confirm the baseline**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b4/t1; git status --short
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `73`, eight `identical` (or, under Step 5's second rule, `identical~`) lines, and `git status` showing only `?? dev-preview.html` and `?? dev-preview.tsx` (or nothing). Under the first or third rule, a `DIFFERENT` counts only if the same line differs on a rerun (`b4/t1b`); then stop and report.

---

### Task 2: `Sheet` and `Drawer`: the handle and the close buttons

Tracker: `[GLASS-22]`.

**Files:**
- Modify: `components/ui/Sheet.tsx`, `components/ui/Drawer.tsx`
- Modify: `utils/glassSweep.test.ts` (three entries out)

**Interfaces:**
- Consumes: nothing new.
- Produces: `Sheet` and `Drawer` with no hand-rolled fill. Every page that opens them is v2 after Task 3.

- [ ] **Step 1: The grab handle is a mark, the close button changes ink**

In `components/ui/Sheet.tsx`, replace

```tsx
          <div className="w-10 h-1 rounded-full bg-pure-white/20" aria-hidden="true" />
```

with

```tsx
          {/* A mark, not a surface: drawn in the muted ink, which is tuned for both themes. */}
          <div className="w-10 h-1 rounded-full bg-highlight-silver/50" aria-hidden="true" />
```

and replace

```tsx
              className="rounded-full p-1.5 text-highlight-silver hover:text-pure-white hover:bg-pure-white/10 transition-colors"
```

with

```tsx
              className="rounded-full p-1.5 text-highlight-silver hover:text-pure-white transition-colors"
```

In `components/ui/Drawer.tsx`, replace

```tsx
            className="shrink-0 rounded-full p-2 text-highlight-silver hover:text-pure-white hover:bg-pure-white/10 transition-colors"
```

with

```tsx
            className="shrink-0 rounded-full p-2 text-highlight-silver hover:text-pure-white transition-colors"
```

- [ ] **Step 2: Drop the three fixed entries**

In `utils/glassSweep.test.ts`, delete these three lines:

```ts
  ["components/ui/Drawer.tsx","className=\"shrink-0 rounded-full p-2 text-highlight-silver hover:text-pure-white hover:bg-pure-white"],
  ["components/ui/Sheet.tsx","<div className=\"w-10 h-1 rounded-full bg-pure-white/20\" aria-hidden=\"true\" />"],
  ["components/ui/Sheet.tsx","className=\"rounded-full p-1.5 text-highlight-silver hover:text-pure-white hover:bg-pure-white/10 tra"],
```

- [ ] **Step 3: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
grep -c "bg-pure-white" components/ui/Sheet.tsx components/ui/Drawer.tsx
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `70`; then `components/ui/Sheet.tsx:0` and `components/ui/Drawer.tsx:0`.

- [ ] **Step 4: Commit**

```bash
git add components/ui/Sheet.tsx components/ui/Drawer.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Sheet and Drawer lose their last fills; the grab handle is a muted mark

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: League: the scope, the bending top tile, buttons, the Hall and the dues sheet

Tracker: `[GLASS-22]`.

**Files:**
- Modify: `components/LeagueHubPage.tsx`, `components/league/HallOfFameTile.tsx`, `components/league/HallOfFame.tsx`, `components/league/SeasonPodium.tsx`, `components/league/LeagueLinks.tsx`, `components/league/DuesStatus.tsx`
- Modify: `utils/glassSweep.test.ts` (four entries out)

**Interfaces:**
- Consumes: `PageShell` (`glassV2`, `bare`, `className`), `Tile` (`lens`), `TONE_THEME` (all from `components/ui/index.ts`); the `glass:solid` note that `exemptLine` in `utils/glassSweep.ts` reads on the hit line or the line above it.
- Produces: `data-glass-v2` on the whole League page, the Hall of Fame and the dues sheet included.

- [ ] **Step 1: The scope**

In `components/LeagueHubPage.tsx`, change

```tsx
import { PageHeader } from './ui/index.ts';
```

to

```tsx
import { PageHeader, PageShell } from './ui/index.ts';
```

Replace

```tsx
  return (
    <div className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto">
```

with

```tsx
  return (
    // The whole page is glass v2: the Hall of Fame view, and the dues sheet, which renders inside the page.
    <PageShell glassV2 bare className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto">
```

and replace

```tsx
        )}
      </div>
    </div>
  );
};

export default LeagueHubPage;
```

with

```tsx
        )}
      </div>
    </PageShell>
  );
};

export default LeagueHubPage;
```

`bare` applies only `className`, so the layout is unchanged.

- [ ] **Step 2: The League's secondary buttons are glass pills**

A border-colour class on a glass element loses to the material, so the pill's own edge replaces `border border-pure-white/15`.

In `components/LeagueHubPage.tsx`, replace

```tsx
      className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver">
```

with

```tsx
      className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white">
```

In `components/league/HallOfFame.tsx`, replace

```tsx
  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver';
```

with

```tsx
  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white';
```

In `components/league/HallOfFameTile.tsx`, replace

```tsx
          className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver shrink-0">
```

with

```tsx
          className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white shrink-0">
```

In `components/league/LeagueLinks.tsx`, replace

```tsx
              className={`${ACTION_CLASS} bg-pure-white/5 border border-pure-white/10 text-pure-white hover:bg-pure-white/10`}
```

with

```tsx
              className={`${ACTION_CLASS} glass-pill text-pure-white`}
```

and replace

```tsx
              className={`${ACTION_CLASS} bg-pure-white/5 border border-pure-white/10 text-pure-white hover:bg-pure-white/10 ${NUMERIC} break-all normal-case tracking-normal`}
```

with

```tsx
              className={`${ACTION_CLASS} glass-pill text-pure-white ${NUMERIC} break-all normal-case tracking-normal`}
```

- [ ] **Step 3: The top tile bends; the Hall's overlays are washes; the podium's rule is a hairline**

In `components/league/HallOfFameTile.tsx`, replace

```tsx
    <Tile padding="md" className="mb-6">
```

with

```tsx
    // The League page's top tile, so it bends (rollout spec, section 3).
    <Tile lens padding="md" className="mb-6">
```

In `components/league/HallOfFame.tsx`, the line

```tsx
            <div className="absolute inset-0 bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
```

appears twice (once at 12 spaces of indent, once at 8). Change both, keeping each line's indent, to

```tsx
<div className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
```

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' 's/className="absolute inset-0 bg-checkered-flag opacity-\[0.03\] pointer-events-none"/className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none"/' components/league/HallOfFame.tsx
grep -c 'inset-0 g-wash bg-checkered-flag' components/league/HallOfFame.tsx
```

Expected: `2`.

In `components/league/SeasonPodium.tsx`, replace

```tsx
    <div className="h-px w-full max-w-lg bg-pure-white/15" aria-hidden="true" />
```

with

```tsx
    <div className="w-full max-w-lg border-t border-pure-white/15" aria-hidden="true" />
```

The same one-pixel line, drawn as a hairline. Home's champion tile renders `SeasonPodium` too; the line does not move.

- [ ] **Step 4: The dues badge and button, and Venmo's blue**

In `components/league/DuesStatus.tsx`, change

```tsx
import { Sheet, NUMERIC } from '../ui/index.ts';
```

to

```tsx
import { Sheet, NUMERIC, TONE_THEME } from '../ui/index.ts';
```

Replace

```tsx
          className={`${badgeBase} border-green-500/40 bg-green-500/10 text-green-400`}
```

with

```tsx
          className={`${badgeBase} ${TONE_THEME.success.border} ${TONE_THEME.success.bg} ${TONE_THEME.success.text}`}
```

replace

```tsx
          <span className="w-1.5 h-1.5 rounded-full bg-green-400" aria-hidden="true" />
```

with

```tsx
          <span className="w-1.5 h-1.5 rounded-full bg-tone-success" aria-hidden="true" />
```

replace

```tsx
          className={`${badgeBase} border-primary-red/50 bg-primary-red/15 text-primary-red hover:bg-primary-red hover:text-on-primary active:scale-95`}
```

with

```tsx
          className={`${badgeBase} border-primary-red/50 bg-primary-red/15 text-tone-danger hover:bg-primary-red hover:text-on-primary active:scale-95`}
```

and replace

```tsx
            disabled={isProcessing}
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#008CFF] py-3 px-4 font-bold text-pure-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
```

with

```tsx
            disabled={isProcessing}
            // glass:solid: Venmo's own blue; a third party's pay button keeps its brand.
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#008CFF] py-3 px-4 font-bold text-pure-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
```

In `components/league/LeagueLinks.tsx`, replace

```tsx
              href={DONATION_VENMO_URL} target="_blank" rel="noopener noreferrer"
              className={`${ACTION_CLASS} bg-[#008CFF] text-pure-white hover:opacity-90`}
```

with

```tsx
              href={DONATION_VENMO_URL} target="_blank" rel="noopener noreferrer"
              // glass:solid: Venmo's own blue; a third party's pay button keeps its brand.
              className={`${ACTION_CLASS} bg-[#008CFF] text-pure-white hover:opacity-90`}
```

- [ ] **Step 5: Drop the four fixed entries**

In `utils/glassSweep.test.ts`, delete these four lines:

```ts
  ["components/league/DuesStatus.tsx","className=\"flex w-full items-center justify-center gap-3 rounded-lg bg-[#008CFF] py-3 px-4 font-bold"],
  ["components/league/LeagueLinks.tsx","className={`${ACTION_CLASS} bg-[#008CFF] text-pure-white hover:opacity-90`}"],
  ["components/league/LeagueLinks.tsx","className={`${ACTION_CLASS} bg-pure-white/5 border border-pure-white/10 text-pure-white hover:bg-pur"],
  ["components/league/SeasonPodium.tsx","<div className=\"h-px w-full max-w-lg bg-pure-white/15\" aria-hidden=\"true\" />"],
```

- [ ] **Step 6: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && node scripts/check-glass-chunk.mjs && grep -c '^  \["' utils/glassSweep.test.ts
grep -nE '(^|[^-:])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]' components/LeagueHubPage.tsx components/league/*.tsx
grep -c "border-pure-white/15 text-highlight-silver" components/LeagueHubPage.tsx components/league/HallOfFame.tsx components/league/HallOfFameTile.tsx
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `check-glass-chunk: ok`, `66`; the ink grep prints nothing; the last grep prints `:0` for each of the three files.

- [ ] **Step 7: Commit**

```bash
git add components/LeagueHubPage.tsx components/league/HallOfFameTile.tsx components/league/HallOfFame.tsx components/league/SeasonPodium.tsx components/league/LeagueLinks.tsx components/league/DuesStatus.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): League on glass v2; the Hall of Fame tile bends, Venmo keeps its blue

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: Profile: the scope, the bending identity tile, history, usage and the account menu

Tracker: `[GLASS-22]`.

**Files:**
- Modify: `components/ProfilePage.tsx`, `components/profile/HistoryList.tsx`, `components/profile/UsageSection.tsx`, `components/profile/AccountMenu.tsx`, `components/profile/EditProfileForm.tsx`
- Modify: `utils/glassSweep.test.ts` (nine entries out)

**Interfaces:**
- Consumes: `PageShell`, `Tile` (`lens`), `withAlpha` (`components/ui/index.ts`); `BANNER_TINT` (`components/ui/tokens.ts`, not re-exported from the index); `showsOwnStanding` and `statLens`, both already defined in `ProfilePage`.
- Produces: `ProfilePage` in v2 as your own page; in the Standings modal it inherits that page's scope; in the admin member view it stays v1 (decision 2).

- [ ] **Step 1: The scope and the identity tile**

In `components/ProfilePage.tsx`, replace

```tsx
  PageHeader, Tile, StatTile, SectionHeader, Modal, ThemeToggle, teamColor, type Category,
```

with

```tsx
  PageHeader, PageShell, Tile, StatTile, SectionHeader, Modal, ThemeToggle, teamColor, type Category,
```

Replace

```tsx
  return (
    <>
      <div className="mx-auto max-w-7xl space-y-6 text-pure-white">
```

with

```tsx
  return (
    // Your own profile is glass v2. In the Standings inspection modal this sits in Standings' scope already; in the
    // admin member view it stays v1 until the admin batch, and a PageShell without glassV2 adds no scope.
    <PageShell glassV2={showsOwnStanding} bare>
      <div className="mx-auto max-w-7xl space-y-6 text-pure-white">
```

and replace

```tsx
        {modalData?.content}
      </Modal>
    </>
  );
```

with

```tsx
        {modalData?.content}
      </Modal>
    </PageShell>
  );
```

The `Modal` is inside the `PageShell`, so the usage and scoring modals follow the scope.

Replace

```tsx
    <Tile padding="md">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
```

with

```tsx
    // The page's top tile, so it bends (rollout spec, section 3); statLens is off in the inspection modal.
    <Tile lens={statLens} padding="md">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
```

- [ ] **Step 2: The modals' lists and inks, and the dues button**

In `components/ProfilePage.tsx`, replace

```tsx
            <ul className="space-y-2">
```

with

```tsx
            <ul>
```

replace

```tsx
              <ul className="space-y-2 opacity-60">
```

with

```tsx
              <ul className="opacity-60">
```

and change both lines (they are identical)

```tsx
                <li key={e.id} className="flex items-center justify-between rounded border border-pure-white/5 bg-pure-white/5 p-3">
```

to a plain row in a hairline list:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' 's|<li key={e.id} className="flex items-center justify-between rounded border border-pure-white/5 bg-pure-white/5 p-3">|<li key={e.id} className="flex items-center justify-between border-b border-pure-white/10 py-3 last:border-0">|' components/ProfilePage.tsx
grep -c 'border-b border-pure-white/10 py-3 last:border-0' components/ProfilePage.tsx
```

Expected: `2`.

Replace

```tsx
              <h4 className="mb-2 font-bold text-primary-red">{event.name}</h4>
```

with

```tsx
              <h4 className="mb-2 font-bold text-tone-danger">{event.name}</h4>
```

and in the Dues: Unpaid button's class, replace `text-primary-red transition-colors hover:bg-primary-red` with `text-tone-danger transition-colors hover:bg-primary-red` (that text occurs once in the file).

- [ ] **Step 3: History: category buttons, rows, the expanded body and the Score Adjustment alert**

In `components/profile/HistoryList.tsx`, change

```tsx
import { Tile, SectionHeader, Chip, EmptyState, CATEGORY_THEME, NUMERIC, type Category } from '../ui/index.ts';
```

to

```tsx
import { Tile, SectionHeader, Chip, EmptyState, CATEGORY_THEME, NUMERIC, withAlpha, type Category } from '../ui/index.ts';
import { BANNER_TINT } from '../ui/tokens.ts';
```

Replace

```tsx
    className="flex w-28 flex-col items-center justify-center rounded-lg border border-pure-white/5 bg-pure-white/5 p-2 transition-colors hover:border-pure-white/20 hover:bg-pure-white/10"
```

with

```tsx
    className="flex w-28 flex-col items-center justify-center rounded-xl glass-pill p-2"
```

replace

```tsx
                className="flex w-full items-center justify-between px-4 py-4 text-left transition-colors hover:bg-pure-white/5"
```

with

```tsx
                className="flex w-full items-center justify-between px-4 py-4 text-left"
```

replace

```tsx
                      {hasPenalty && <span className="block text-[10px] font-bold text-primary-red">Adjusted</span>}
```

with

```tsx
                      {hasPenalty && <span className="block text-[10px] font-bold text-tone-danger">Adjusted</span>}
```

replace

```tsx
                <div className="border-t border-pure-white/10 bg-pure-white/5 p-4 text-sm">
```

with

```tsx
                <div className="border-t border-pure-white/10 p-4 text-sm">
```

replace

```tsx
                        <div className="mt-4 rounded-lg border border-primary-red/30 bg-primary-red/[0.08] p-3 text-center">
```

with

```tsx
                        // An alert, as the lineup review's: the tone is its edge, not a tint (batch 5 models a nested tint).
                        <div className="mt-4 glass rounded-2xl p-3 text-center" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
```

Check the context first: that `<div` is the first thing inside `{hasPenalty && (`, so a `//` comment there is JavaScript, not JSX text. If the line above it is not `{hasPenalty && (`, use `{/* … */}` on its own line inside the `<div>` instead.

Replace

```tsx
                            <span className="font-bold text-primary-red">{eventPoints.penaltyPoints} penalty</span>
```

with

```tsx
                            <span className="font-bold text-tone-danger">{eventPoints.penaltyPoints} penalty</span>
```

and replace

```tsx
                            <p className="mt-1 text-xs italic text-primary-red/80">"{picks.penaltyReason}"</p>
```

with

```tsx
                            <p className="mt-1 text-xs italic text-tone-danger">"{picks.penaltyReason}"</p>
```

- [ ] **Step 4: Usage: no hover fills, the danger ink**

In `components/profile/UsageSection.tsx`, replace

```tsx
        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-pure-white/5"
```

with

```tsx
        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left"
```

replace

```tsx
          <span className={`text-[11px] ${NUMERIC} ${remaining === 0 ? 'text-primary-red font-bold' : 'text-highlight-silver'}`}>
```

with

```tsx
          <span className={`text-[11px] ${NUMERIC} ${remaining === 0 ? 'text-tone-danger font-bold' : 'text-highlight-silver'}`}>
```

and replace

```tsx
              className="group -mx-1.5 w-full rounded-lg p-1.5 text-left transition-colors hover:bg-pure-white/5 focus:outline-none focus:ring-1 focus:ring-pure-white/20"
```

with

```tsx
              className="group -mx-1.5 w-full rounded-lg p-1.5 text-left focus:outline-none focus:ring-1 focus:ring-pure-white/20"
```

- [ ] **Step 5: The account menu and the edit form**

In `components/profile/AccountMenu.tsx`, replace

```tsx
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-pure-white transition-colors hover:bg-pure-white/10"
```

with

```tsx
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-ghost-white transition-colors hover:text-pure-white"
```

replace

```tsx
          <div className="my-1 h-px bg-pure-white/10" />
```

with

```tsx
          <div className="my-1 border-t border-pure-white/10" />
```

replace

```tsx
            <div className="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-primary-red">
```

with

```tsx
            <div className="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-tone-danger">
```

replace

```tsx
            <div className="px-4 py-2.5 text-xs font-semibold text-green-400">✓ Reset Link Sent</div>
```

with

```tsx
            <div className="px-4 py-2.5 text-xs font-semibold text-tone-success">✓ Reset Link Sent</div>
```

replace

```tsx
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-highlight-silver transition-colors hover:bg-pure-white/10 hover:text-pure-white"
```

with

```tsx
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-highlight-silver transition-colors hover:text-pure-white"
```

and replace

```tsx
              <p className={`font-semibold ${resetStatus.type === 'success' ? 'text-green-400' : 'text-primary-red'}`}>
```

with

```tsx
              <p className={`font-semibold ${resetStatus.type === 'success' ? 'text-tone-success' : 'text-tone-danger'}`}>
```

In `components/profile/EditProfileForm.tsx`, replace

```tsx
      {error && <p className="text-center text-sm text-primary-red">{error}</p>}
```

with

```tsx
      {error && <p className="text-center text-sm text-tone-danger">{error}</p>}
```

- [ ] **Step 6: Drop the nine fixed entries**

In `utils/glassSweep.test.ts`, delete these nine lines:

```ts
  ["components/ProfilePage.tsx","<li key={e.id} className=\"flex items-center justify-between rounded border border-pure-white/5 bg-pu"],
  ["components/profile/AccountMenu.tsx","className=\"flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-pure-white "],
  ["components/profile/AccountMenu.tsx","<div className=\"my-1 h-px bg-pure-white/10\" />"],
  ["components/profile/AccountMenu.tsx","className=\"flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-bold text-highlight-s"],
  ["components/profile/HistoryList.tsx","className=\"flex w-28 flex-col items-center justify-center rounded-lg border border-pure-white/5 bg-p"],
  ["components/profile/HistoryList.tsx","className=\"flex w-full items-center justify-between px-4 py-4 text-left transition-colors hover:bg-p"],
  ["components/profile/HistoryList.tsx","<div className=\"border-t border-pure-white/10 bg-pure-white/5 p-4 text-sm\">"],
  ["components/profile/UsageSection.tsx","className=\"flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-"],
  ["components/profile/UsageSection.tsx","className=\"group -mx-1.5 w-full rounded-lg p-1.5 text-left transition-colors hover:bg-pure-white/5 f"],
```

- [ ] **Step 7: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && node scripts/check-glass-chunk.mjs && grep -c '^  \["' utils/glassSweep.test.ts
grep -nE '(^|[^-:])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]' components/ProfilePage.tsx components/profile/*.tsx
grep -n "text-primary-red" components/ProfilePage.tsx components/profile/HistoryList.tsx components/profile/UsageSection.tsx components/profile/AccountMenu.tsx components/profile/EditProfileForm.tsx
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `check-glass-chunk: ok`, `57`; the ink grep prints nothing; the last grep prints only icon lines (`<F1CarIcon` and `<ProfileIcon` in `ProfilePage.tsx`, `<ProfileIcon` in `AccountMenu.tsx`). `PenaltyManager.tsx` is untouched (decision 13).

- [ ] **Step 8: Commit**

```bash
git add components/ProfilePage.tsx components/profile/HistoryList.tsx components/profile/UsageSection.tsx components/profile/AccountMenu.tsx components/profile/EditProfileForm.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Profile on glass v2; the identity tile bends, the penalty panel is an alert

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: Sign-in: the scope, the Access Blocked alert, inks; the cover's track

Tracker: `[GLASS-22]`.

**Files:**
- Modify: `components/AuthScreen.tsx`
- Modify: `utils/glassSweep.ts` (one permanent line in), `utils/glassSweep.test.ts` (two entries out)

**Interfaces:**
- Consumes: `PageShell`, `withAlpha` (`components/ui/index.ts`); `BANNER_TINT` (`components/ui/tokens.ts`).
- Produces: the sign-in screen in v2. `LoginTransition` is unchanged.

- [ ] **Step 1: The scope**

In `components/AuthScreen.tsx`, change

```tsx
import { GlassButton } from './ui/index.ts';
```

to

```tsx
import { GlassButton, PageShell, withAlpha } from './ui/index.ts';
import { BANNER_TINT } from './ui/tokens.ts';
```

Replace

```tsx
  return (
    <div className="max-w-md mx-auto w-full relative">
      {/* Race Start Easter Egg Overlay */}
```

with

```tsx
  return (
    // The sign-in screen is glass v2. Its card is the form's own panel, as a modal is, so Open keeps it.
    <PageShell glassV2 bare className="max-w-md mx-auto w-full relative">
      {/* Race Start Easter Egg Overlay */}
```

and replace

```tsx
        </div>
      </div>
    </div>
  );
};

export default AuthScreen;
```

with

```tsx
        </div>
      </div>
    </PageShell>
  );
};

export default AuthScreen;
```

- [ ] **Step 2: Access Blocked is an alert; the inks follow the theme; nothing pulses**

Replace

```tsx
                          <div className="bg-red-900/30 border border-primary-red/50 rounded-lg p-4 text-center animate-pulse">
                              <p className="text-primary-red font-bold uppercase text-xs mb-1">Access Blocked</p>
```

with

```tsx
                          <div className="glass rounded-2xl p-4 text-center" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
                              <p className="text-tone-danger font-bold uppercase text-xs mb-1">Access Blocked</p>
```

replace

```tsx
                                <p className="text-xs text-yellow-500 mt-2 text-center">
```

with

```tsx
                                <p className="text-xs text-tone-warning mt-2 text-center">
```

replace

```tsx
        {error && <p className="text-sm text-yellow-500 text-center pt-4 font-semibold animate-pulse">{error}</p>}
        {resetMessage && <p className="text-sm text-green-500 text-center pt-4 font-bold">{resetMessage}</p>}
```

with

```tsx
        {error && <p className="text-sm text-tone-warning text-center pt-4 font-semibold">{error}</p>}
        {resetMessage && <p className="text-sm text-tone-success text-center pt-4 font-bold">{resetMessage}</p>}
```

The pulses go because a pulsing alert spends half its time at half opacity, which the contrast model does not cover (decision 8). The countdown still moves.

- [ ] **Step 3: The cover's progress track is a meter track**

In `utils/glassSweep.ts`, replace

```ts
  // Meter tracks, as Meter.tsx's own.
  ['components/showcase/CategoryBreakdown.tsx', 'w-full flex rounded-full overflow-hidden bg-pure-white/10'],
  ['components/standings/EntityPointsView.tsx', 'flex h-1.5 w-full rounded-full overflow-hidden bg-pure-white/10'],
```

with

```ts
  // Meter tracks, as Meter.tsx's own, and the sign-in cover's progress track.
  ['components/showcase/CategoryBreakdown.tsx', 'w-full flex rounded-full overflow-hidden bg-pure-white/10'],
  ['components/standings/EntityPointsView.tsx', 'flex h-1.5 w-full rounded-full overflow-hidden bg-pure-white/10'],
  ['components/LoginTransition.tsx', 'h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-pure-white/10'],
```

- [ ] **Step 4: Drop the two entries**

In `utils/glassSweep.test.ts`, delete these two lines:

```ts
  ["components/AuthScreen.tsx","<div className=\"bg-red-900/30 border border-primary-red/50 rounded-lg p-4 text-center animate-pulse\""],
  ["components/LoginTransition.tsx","<div className=\"h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-pure-white/10\">"],
```

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && node scripts/check-glass-chunk.mjs && grep -c '^  \["' utils/glassSweep.test.ts
grep -nE '(^|[^-:])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]|animate-pulse' components/AuthScreen.tsx
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `check-glass-chunk: ok`, `55`; the grep prints nothing.

- [ ] **Step 6: Commit**

```bash
git add components/AuthScreen.tsx utils/glassSweep.ts utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the sign-in screen on glass v2; Access Blocked is an alert that no longer pulses

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: Batch close: the preview, the sign-in screen, the real pages, the budget, the design note and the user's review

Tracker: `[GLASS-22]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b4/after/`, `b4/auth/`, `b4/si/` (and `b4/si2/` if a second run is needed), `b4/close/`
- Modify: `DESIGN.md` (the `### v2 rollout` note and the solid-on-purpose paragraph); `components/ProfilePage.tsx` only if Step 8 caps the budget

**Interfaces:**
- Consumes: everything above; the Task 1 tools.
- Produces: one docs commit (and one perf commit if Step 8 caps), then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `built in`, `check-glass-chunk: ok`, and `git status` showing nothing but `dev-preview.*`.

- [ ] **Step 2: The preview and the sign-in screen, after**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b4/after $S/b4-preview.json
$S/si-contrast.sh $S/b4/after | tee $S/b4/after-contrast.txt | awk '$3 < 4.5'
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-out.mjs $S/b4/auth $S/b4-auth.json; kill $APP
$S/si-contrast.sh $S/b4/auth | tee $S/b4/auth-contrast.txt | awk '$3 < 4.5'
```

Expected: `{"ok":true,"shots":36,"failed":[]}`; then either no line, or only lines whose worst is under about 2:1 (a point on text: look at it in the PNG and note it); then `{"ok":true,"shots":30,"answered":12,…}` with `blocked` holding only `WRITE …` entries; then the same rule for the auth lines. `FAILED`, `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES` or `ERROR` is a failure of the shot, not of the page: find out why before going on. A `FORBIDDEN` entry: stop at once and report.

- [ ] **Step 3: Look at the preview and the sign-in screen**

Open these (Read tool), each beside its `b4/before/` or `b4/auth-before/` twin:

| Shot | Must show |
|---|---|
| `p-profile-*` (all six) | The identity tile bending in dark and light Clear, flat in Frosted, gone in Open; "Dues: Unpaid" in the danger ink; Appearance and the stat tiles glass in Clear and Frosted, gone in Open |
| `p-profile-low-dark-clear`, `-light-open` | The usage tile and history rows; in Open no tiles, the race rows on the field |
| `p-history-dark-clear`, `-light-clear`, `-light-open` | R3 expanded: no grey fill under the body, the category buttons as glass pills, the red-edged glass "Score Adjustment" alert with its figures and reason in the danger ink; the alert kept in Open |
| `p-usage-dark-clear`, `-light-clear` | "Usage History: Scarlet" with R1–R3 as plain rows divided by hairlines, no grey fills |
| `p-menu-dark-clear`, `-light-open` | The account menu as glass, a hairline between its items, no item filled |
| `p-dues-*` (dark Clear, light Clear, light Open) | The dues sheet over the League page: the grab handle a muted mark, the memo pill, Venmo's solid blue; the sheet kept in Open, the League tiles behind it gone in Open |
| `auth-login-*` (all six) | The sign-in card as glass over the stronger light field in light; identical card in Clear and Open |
| `auth-wrong-dark-clear`, `-light-clear` | "Incorrect code" and the error line in the warning ink, not yellow-500 |
| `auth-blocked-dark-clear`, `-light-clear`, `-light-open` | "Access Blocked" as a red-edged glass alert with no red fill, its title in the danger ink, the countdown readable |

- [ ] **Step 4: The signed-in run (sign-in 1 of 2)**

Check the clock first: this sign-in must be at least 15 minutes after 2026-12-11T05:19:47Z, batch 3's last.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b4/si $S/b4-pages.json; kill $APP
date -u +%FT%TZ > $S/b4/si/signed-in-at.txt
```

Expected: one JSON line with `"ok":true`, `"shots":48`, two `perf` entries (`profile`, `league`), and `blocked` holding only `WRITE …` entries (check `$S/b4/si/result.json`). If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.
- `reason: "perf budget: …"`: go on; Step 8 deals with it.
- a `failed` entry naming a click (`menu` or `inspect`): the button's name changed. Look at the PNG, fix the regex in `b4-pages.json`, and wait out the 15 minutes before the second run.
- a `failed` entry with `scroll: …` (either the wheel moved nothing or its scroller left the page): look at that page's top shot to see whether it loaded, and carry the page into Step 9.

- [ ] **Step 5: Look at the real pages**

Open these shots. If one shows the sign-in screen, a spinner or a blank page, the run did not reach that page: record it and carry it into Step 9's second run.

| Shot | Must show |
|---|---|
| `profile-*` (all six) | "PROFILE", the E2E member's identity tile bending in Clear and gone in Open, Appearance with its three glass options, the stat tiles |
| `profile-low-dark-clear`, `-light-open` | Usage and history; in Open no tiles |
| `menu-dark-clear`, `-light-clear` | The account menu open over the page |
| `league-*` (all six) | "LEAGUE", the Hall of Fame tile bending in Clear and gone in Open with its Open button kept as a pill, the link cards; the dues badge in its tone |
| `league-low-dark-clear`, `-light-open` | The four link cards (Donate Now red, Venmo blue, two glass pills); in Open the cards gone and the actions on the field |
| `hall-dark-clear`, `-light-open` | "HALL OF FAME", the back button as a pill, each season's podium; in Open the tiles and checkered washes gone, the podium steps and the P22 Award card kept |
| `season-dark-clear`, `-light-clear` | The 2026 final standings, scrolled, with the podium glow rows. If it shows "Season not found", staging holds no 2026 archive: record it and take the season id from `hall`'s list for the second run |
| `inspect-dark-clear`, `-light-clear`, `-light-open` | The Team Inspection modal: the public identity tile (not bending), the stat tiles flat, no grey fills in the history rows; in Open the modal kept and its tiles gone |

- [ ] **Step 6: Contrast on the real pages**

```bash
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b4/si | tee $S/b4/si-contrast.txt | awk '$3 < 4.5'
```

Expected as in Step 2. A real failure is a surface, field or control point under 4.5:1 for muted ink. Look for the same kind of point on another converted page, in `b1/si`, `b2/si` or `b3/si`. If the failure is the shared material's (the same values on every v2 page), report it at the review with its figures and do not tune it here. If it is this batch's own (an ink or a placement this batch chose), fix it in this batch in the global order and re-check it in the second run.

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 7: The frame-rate budget**

```bash
node -e "const r=require('./.superpowers/glass-v2/b4/si/result.json');for(const p of r.perf)console.log(p.name,p.canvases,p.frames,p.scrolls,p.over50,p.worstMs,p.pass?'PASS':'FAIL')"
```

Expected: two lines, `profile` and `league`, each with `canvases` at least 1, `frames` at least 30, `scrolls` above 0, and `PASS`. `league` has one lens tile, its top tile, which keeps its lens whatever this says (rollout spec, section 3): a `league` `FAIL` is reported with its figures, not capped.

- [ ] **Step 8: Cap Profile's stat tiles, only if `profile` failed**

Skip this step if `profile` passed. Otherwise the spec's rule applies: the top tile keeps its lens and the stat tiles that fail fall back to the Crystal look, with the cap written beside its measurement. Drop the four category tiles first (they sit inside buttons, one indent deeper than the two summary tiles):

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' 's/^                      <StatTile lens={statLens}$/                      <StatTile lens={false}/' components/ProfilePage.tsx
grep -c '<StatTile lens={false}' components/ProfilePage.tsx; grep -c '<StatTile lens={statLens}' components/ProfilePage.tsx
```

Expected: `4`, then `2`. Then, directly above the line `  const statLens = !isPublicView;`, add (with the figures from Step 7):

```ts
  // Frame-rate budget (batch 4, <date>): seven lens tiles measured <frames> frames, <over50> over 50 ms (<worstMs> ms
  // worst) at 390x844 under a 4x CPU throttle, over the 3 allowed. The four category tiles keep the Crystal look.
```

Run `.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"` (typecheck passes, `# pass 247`), then commit:

```bash
git add components/ProfilePage.tsx
git commit -F - <<'EOF'
perf(ui): Profile's category tiles stop bending; the page failed its frame-rate budget

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

Step 9's second run then measures `profile` again. If it still fails, report both measurements at the review; do not cap further without the user.

- [ ] **Step 9: The second run, only if needed (sign-in 2 of 2)**

Run it only if Steps 5–8 changed code or left a page unshot. Wait until 15 minutes have passed since `b4/si/signed-in-at.txt`. Write `.superpowers/glass-v2/b4-pages-2.json` holding only the pages to reshoot (same entries as `b4-pages.json`, `perf` kept on `profile` if Step 8 capped it), and run Step 4's commands with `$S/b4/si2 $S/b4-pages-2.json`. The same stop rules apply. Repeat Steps 5–7 on `b4/si2`.

- [ ] **Step 10: v1 still the same**

```bash
.superpowers/glass-v2/v1-same.sh b4/close
```

Expected: eight `identical` lines (or `identical~`, under Task 1 Step 5's second rule).

- [ ] **Step 11: The design note**

In `DESIGN.md`, in `### v2 rollout`, replace

```markdown
applies only its `className`. A page that hosts a view not yet converted passes `glassV2` for its
converted views only, until the last one converts.
```

with

```markdown
applies only its `className`. A page that hosts a view not yet converted passes `glassV2` for its
converted views only, until the last one converts. A page that also renders inside another passes
`glassV2` only as itself: `ProfilePage` is v2 as your own page, inherits the scope in the Standings
inspection modal, and stays v1 in the admin member view.
```

Replace

```markdown
  An alert (a `Banner`, a callout inside a modal) is not a surface: Open keeps it. A segmented choice
  selects with `glass-lens`, in the view switch and the Race modal alike.
```

with

```markdown
  An alert (a `Banner`, a callout inside a modal, the history's Score Adjustment, sign-up's Access
  Blocked) is not a surface: Open keeps it, and it never pulses. The sign-in card is the form's own
  panel, as a modal is, so Open keeps it too. A segmented choice selects with `glass-lens`, in the view
  switch and the Race modal alike. Hover never fills a row or a menu item; its ink brightens.
```

Replace

```markdown
Converted: Home, Standings, Race (Picks, Weekend and Results). Pages without `glassV2` are still v1.
```

with

```markdown
Converted: Home, Standings, Race, League, Profile and the sign-in screen. Admin and the shell are
still v1.
```

and, in the solid-on-purpose paragraph, replace

```markdown
A few surfaces stay solid on purpose and say so with a `glass:solid` note on the line: the canvas
itself, and the `RedFlagScreen` and `EasterEgg` stages.
```

with

```markdown
A few surfaces stay solid on purpose and say so with a `glass:solid` note on the line: the canvas
itself, the `RedFlagScreen` and `EasterEgg` stages, and Venmo's own blue on the two pay buttons.
```

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): League, Profile and sign-in converted; alerts, the sign-in card and hover in v2

Refs: [GLASS-22]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 12: Human gate: the user reviews Profile, League and sign-in**

Stop. Give the user:
- the worst figures from `b4/after-contrast.txt`, `b4/auth-contrast.txt` and `b4/si-contrast.txt` (and any point read on text);
- the perf lines (and Step 8's cap, if it ran);
- Task 1 Step 5's `v1-same.sh` finding and the rule it chose;
- the shot paths for `p-profile`, `p-history`, `p-dues`, `auth-blocked`, `profile`, `league` and `hall`, in all six combinations;
- the "Decisions this plan makes" list above;
- and these commands (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh bash -c 'echo "http://localhost:5199/dev-preview.html?profile=own&v2"; read -r'
```

The second serves the mocks until Enter is pressed, for the states staging may not show (`?profile=own`, `?league=dues`, `&theme=light`, `&glass=open`).

Ask them to check, on desktop and iPhone in all six combinations (Appearance: Clear · Frosted · Open, dark and light): Profile, with the identity tile bending as they scroll, a race expanded, the usage modal and the account menu; League, with the Hall of Fame tile bending, the link actions, the Hall of Fame and one season's standings; the dues sheet if their account owes dues (otherwise in the preview); the Team Inspection modal from Standings; and, signed out, the sign-in, sign-up and reset screens. Ask for "batch 4 is signed off" or what to change. Do not merge, push to `staging`, or start batch 5.

- [ ] **Step 13: Record the outcome**

Update tracker item `[GLASS-22]` (the **🏁 Lights Out League** tracker; its IDs are in `../CLAUDE.md`):
- Commits: the SHAs and subjects of Tasks 2–6.
- Evidence: the test count; the allowlist at 55; the perf lines; the contrast worsts for the preview, the sign-in screen and the real pages; the `v1-same.sh` finding; a summary of both runs' `blocked` lists; the user's verdict and anything they asked to change.

Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging. Add a comment to `[GLASS-23]`: `PenaltyManager` (its tone panel and its two solid buttons) moves to batch 5, because only the admin member view renders it; that view already carries `ProfilePage`'s batch 4 classes in v1 (decision 2), so batch 5 checks it in v2; and the Score Adjustment and Access Blocked alerts join the lineup review's callouts in the nested tone tint model.

---

## Next plans

Each is written only after the previous batch is signed off.

- `[GLASS-23]` Batch 5: Admin. It lifts `EventSelector`'s option rows (seen in the Race modal and the Picks header), converts `SelectorCard` (`PicksForm.tsx`) and `PenaltyManager`, puts the admin member view's `ProfilePage` in scope, and models a nested tone tint (the Race cancelled panel's, a nested `Banner`'s, the lineup review's callouts, the Score Adjustment and Access Blocked alerts).
- `[GLASS-24]` Batch 6: Promotion. The shell takes the v2 values, which removes the bottom nav's v1 rim wash (2.0–2.5:1 under "Home") and its shadow band (3.96:1); re-measure the nav, and the bands under the header and above the nav, with probes that include the shell. `LoginTransition`'s cover and `SessionWarningModal` go with the shell.
