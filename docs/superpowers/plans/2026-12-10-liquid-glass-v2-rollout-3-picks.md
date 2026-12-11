# Liquid Glass v2 Rollout, Batch 3 (Picks) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Race page's Picks view (`HomePage` and `PicksForm`: the event header, the slot groups, the usage-limit warning, the Fastest Lap row, the confirmation, locked and cancelled screens, the option sheet and the lineup review) to the v2 material and to Open. This includes `RacePage` as a whole, so its Picks · Weekend · Results switch converts too, and the Race modal's two tabs, which select in two different ways today. Before any shot is taken, the verification harness gets its batch 2 fixes.

**Architecture:** `RacePage` wraps the whole page in `PageShell glassV2 bare`, so the view switch and all three views are in scope, and so are the pick sheet and the lineup review (they render inside the page). The Picks event header becomes `<Tile lens glow>`, as the Race hero is. Its two side sections become nested `glass g-surface` panels. The usage-limit warning becomes a warning `Banner`. Slot groups and the gate screens are surfaces. Slot cards, option cards and the review's callouts are glass that Open keeps. A new helper, `pickOption` (`components/ui/tokens.ts`), gives an option card its team tint and edge, and lifts the option already in the slot. Verification: `sample.py` and `si-contrast.sh` can no longer pass a missing file; a wheel that scrolls nothing fails its page; probes sample only inside the converted page, skip the shell's shadow band, and read a switch's unselected tabs in their padding. A preview mock renders the real `HomePage` over fixed data, for the Picks states staging cannot show.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, the vendored `components/liquid-glass/` engine behind `lazy.tsx`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (sections 2–4, the batch 3 row, the Picks inventory line, and the `StatTile` rule that makes the Picks event header a lens tile) and `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (section 5). Read both first. `docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-2-race.md` built the tools reused here and set the pattern this plan follows; `DESIGN.md` `### v2 rollout` is the current rulebook. The inventory's line numbers (`PicksForm.tsx:476, 484, 505, 529`, `OptionSheet.tsx:85-93`, `LineupReview.tsx:153, 161, 172`) predate later commits; every step below quotes the current text.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with `Refs: [GLASS-21]`, then a blank line, then `Co-Authored-By: Claude <model> <noreply@anthropic.com>`, naming the model that writes the commit (batch 2 ruling). The heredocs below say `Claude Opus 5.5`; if a different model writes the commit, put its name there instead. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh`, which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` backs up and restores the root `dev-preview.*` files around its own run.
- Run the app only with `--mode staging`, on port 5198. Never touch production. `signed-in.mjs` aborts every production request and every write.
- Sign in at most twice in this batch (Task 7), at least 15 minutes apart, and the first at least 15 minutes after batch 2's last sign-in (2026-12-11T04:02:56Z): Firebase throttles repeated password sign-ins per account. On `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. This batch does not edit `styles/glass.css`. If a later fix must, keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as the test spells it, keep every Clear-scoped selector paired with its Open twin in the same list, and keep the v2 blocks after every v1 block.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` and `g-wash` are plain classes, never utilities.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`). An inline `boxShadow` on a glass element replaces the material's shadow, so it restates the material's layers, starting with `var(--g-rim-inset, 0 0 #0000)` (in v2 the rim *is* a shadow).
- A structural surface (a tile, a card, a sub-panel) carries `g-surface`. A control (button, input, chip, pill, option card), a lifted row or card, a modal, a drawer, a sheet, an alert and a tooltip never does.
- Do not add `glass-interactive` to a see-through card: the hover sheen (`--g-sheen`) is still outside the contrast model (rollout spec, "Carried from the Home trial").
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint. No new colour values: use existing tokens and values already in the file.
- Pages without `data-glass-v2` must not change. Prove the v1 views with `v1-same.sh`; a `DIFFERENT` counts only if the same line differs on two reruns (batch 0 ruling).
- Never byte-compare headless shots of lens tiles (WebGL's first frame varies). Judge lens tiles from real-browser shots, sampling 20px inside the rim.
- `components/PicksForm.tsx` has trailing spaces on 19 lines (`<button `, `{isSubmitted `, blank lines holding spaces). Every region edit there uses `.superpowers/glass-v2/splice.py` (Task 1), which compares lines with their spaces stripped; do not retype an old region from this plan.
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 7 review.

1. **Race is glass v2 as a whole.** `RacePage` wraps the whole page, view switch included, in `PageShell glassV2 bare`. In light the stronger field now stays on as you move between Picks, Weekend and Results; batch 2's ease in and out between them goes.
2. **The view switch needed converting, not tuning.** Its 2.6:1 (2.0:1 on Picks) came from v1's rim gradient, which lies under the pill's fill and washes its left end white. The pixel under "Picks" in batch 2's `weekend-dark-clear` is (128, 110, 110). v2 empties that layer. A new probe re-checks the switch in each unselected tab's padding. Shared pill values are not tuned in this batch: if a real failure shows up, it goes to the review with its figures.
3. **The bottom nav is not in this batch.** It is app chrome, which the rollout spec (section 1) keeps v1 until promotion (`[GLASS-24]`). Its 2.0–2.5:1 is the same v1 rim wash, under "Home", and promotion's v2 values remove it. Probes now sample only inside the converted page. They also skip the 32px band where the header's shadow falls, and the toast, so the shell stops showing up in every batch's contrast list. The readings are recorded on `[GLASS-24]`.
4. **The Race modal's two tabs select alike**, as the view switch does. The selected tab is a flat `glass-lens` with body ink; Race Results loses its solid red fill. The other tab is muted ink at full strength: the 70% fade goes, because it put muted text under the model. Both icons take their tab's ink. The pill gets `role="tablist"` and its buttons `role="tab"`, so screen readers and the probes treat it as the switch it is.
5. **Only the Picks event header bends.** It is the page's top tile (rollout spec, section 3), built as the Race hero is: `Tile lens glow`. It glows because it holds the live countdown, one of glow's three reserved uses. Its countdown and status sections become nested glass panels at every width; until now they were a fill on phones and bare columns on desktop. The confirmation, locked and cancelled screens do not bend. This adds one lens tile to the iPhone scroll-lag item `[GLASS-25]`.
6. **Surfaces and controls on Picks.** These are surfaces, which Open hides: the slot-group tiles, the Fastest Lap tile, the header's two panels, and the confirmation, locked and cancelled tiles. These are controls, which stay glass: slot cards, option cards, chips, the event picker and the Lock In button. The cancelled screen's watermark and the locked screen's checkered overlay carry `g-wash`.
7. **The usage-limit warning becomes a warning `Banner`.** That is `glass-raised` with the modelled tone tint and edge, and Open keeps it. It replaces a bespoke amber panel whose `bg-amber-900/30` fill the material model never covered.
8. **The option sheet and the lineup review are modals.** Open keeps them and everything in them. Option cards are nested glass with the team tint beneath and the team colour as the edge. The option already in the slot is lifted: `glass-dense` with an outline, through the new `pickOption`. Its ring renders now; until now it was a ring class, which loses to the material. On hover an option card scales and no longer fills.
9. **The review's three callouts are alerts, not surfaces.** They are "save failed", "can no longer be saved" and "empty slots". Each is nested glass with the tone as its edge and no tint fill. A tone tint nested in glass is modelled in batch 5, as with batch 2's cancelled panel. Open keeps them.
10. **A slot card's team bar keeps the v2 rim.** Its inline shadow now restates the rim first. Its clear button no longer fills on hover; its ink brightens.
11. **Fastest Lap on Picks turns purple** (its icon), as on Race. Its tile takes no edge, because it also holds Lock In.
12. **Inks follow the theme.** Small red text that is read becomes `text-tone-danger`: the lock time, "Already picked", "Limit reached", "0 left" and the callout titles. Amber becomes `text-tone-warning`. Icons and large display text keep `text-primary-red`. Faded muted inks are left alone, as in batches 1 and 2.
13. **Unreachable code goes rather than being converted.** The form's own cancelled branches can never render, because the cancelled screen returns before the form does. These are its watermark, badge, stamp panel and "N/A" countdown. The `modalContent` modal is never opened. The lock branches inside the form stay. "Edit Picks" becomes the `GlassButton` CTA and keeps its disabled branch.
14. **Three entries wait for later batches.** `ui/Sheet`'s two allowlist entries wait for batch 4: the League page's dues sheet (`DuesStatus`) opens the same `Sheet`, and a v1 page must not change. `SelectorCard`, the admin card in `PicksForm.tsx`, waits for batch 5, where the spec puts it. `EventSelector` in the Picks header is unchanged until batch 5.
15. **Staging cannot show most Picks states.** Its E2E member has an unsubmitted, open Bahrain lineup, and every write is aborted. The signed-in run covers the open form, the lower form, the option sheet, Weekend and the timetable modal. A preview mock of the real `HomePage` (the Picks view) covers the rest: a submitted lineup, the filled form, the review and its save error, a spent class budget, the locked and cancelled screens, and the Race modal on Race Results.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `sample.py`, `si-contrast.sh`, `probe-points.mjs` (rewritten), `splice.py` (new), `signed-in.mjs` and `preview-shots.mjs` (fixed), `preview.tsx` (`?picks=` mock), `b3-pages.json`, `b3-preview.json`, shots under `b3/` | 1, 7 |
| `components/ui/tokens.ts`, `utils/pickOption.test.ts` | `pickOption` | 2 |
| `components/RacePage.tsx` | The v2 scope on the whole page | 3 |
| `components/SchedulePage.tsx` | The Race modal's two tabs | 3 |
| `components/PicksForm.tsx` | Header, warning, Fastest Lap tile, gate screens, dead code | 4, 5 |
| `components/picks/SlotGroup.tsx`, `components/picks/SlotCard.tsx` | Group tile, slot card rim, inks | 4 |
| `components/picks/OptionSheet.tsx`, `components/picks/LineupReview.tsx` | Option cards, callouts, inks | 6 |
| `utils/glassSweep.test.ts` | Eight entries out (81 → 77 → 75 → 73) | 4, 5, 6 |
| `DESIGN.md` | The v2 rollout note | 7 |

Allowlist arithmetic: 81 entries now. Task 4 removes four (three `PicksForm.tsx`, one `picks/SlotCard.tsx`) → 77. Task 5 removes two (`PicksForm.tsx`) → 75. Task 6 removes two (`picks/OptionSheet.tsx`) → 73. What remains of this batch's files is `PicksForm.tsx`'s `SelectorCard` line (batch 5) and `ui/Sheet.tsx`'s two (batch 4).

---

### Task 1: Verification tools

Tracker: `[GLASS-21]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which is gitignored.

**Files:**
- Create (gitignored): `.superpowers/glass-v2/splice.py`, `.superpowers/glass-v2/b3-pages.json`, `.superpowers/glass-v2/b3-preview.json`
- Replace (gitignored): `.superpowers/glass-v2/sample.py`, `.superpowers/glass-v2/si-contrast.sh`, `.superpowers/glass-v2/probe-points.mjs`
- Modify (gitignored): `.superpowers/glass-v2/signed-in.mjs`, `.superpowers/glass-v2/preview-shots.mjs`, `.superpowers/glass-v2/preview.tsx`

**Interfaces:**
- Consumes: `run-preview.sh <command…>` (serves the preview on :5199 while the command runs), `v1-same.sh <outdir>`, `lint.sh`.
- Produces: `sample.py <png> <ink-hex> x,y …` (last line `worst N.NN:1`; exits 1 with a reason for a missing PNG or a point outside it); `si-contrast.sh <dir>` (needs `<dir>/result.json`; lines `<shot> <probe> <worst>`, failures carry `0` in the third field: `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES`, `ERROR`); `splice.py <file> <first> <stop> <new-file>` (prints `splice.py: replaced lines A-B of <file> with N lines`); `probe-points.mjs` exports `probePoints`, `markScroller`, `scrolledTop` and `wheel(page, px)` (throws `scroll: a <px>px wheel at 195,500 did not move the page …`); `preview-shots.mjs` clicks accept a `dialog:` prefix; the preview takes `?picks=open|submitted|partial|locked|cancelled` and `&fail`.

The batch 2 close found three harness gaps. `si-contrast.sh` walked only the `.probes` files it found, so a shot the run recorded but never wrote passed. `sample.py` read a stale `/tmp/glass-v2-px.bmp` when the PNG was missing, because `sips` exits 0. And a wheel that scrolled nothing (`cards-dark-clear`) shot the top of the page and passed. This task fixes all three. It also adds the probe changes behind decisions 2 and 3, a helper for region edits in files with trailing spaces, and the `?picks=` mock.

- [ ] **Step 1: `sample.py` refuses a missing PNG and a point outside it**

Replace the whole of `.superpowers/glass-v2/sample.py` with:

```python
#!/usr/bin/env python3
"""sample.py <png> <ink-hex> x,y [x,y ...]: the background at each point and the ink's contrast on it."""
import atexit, os, shutil, struct, subprocess, sys, tempfile

def lin(v):
    c = v / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def lum(c):
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])

# A private directory, and the pixel file removed before every crop: sips exits 0 for a missing PNG, and the old
# shared /tmp/glass-v2-px.bmp then handed back an earlier run's pixel as this one's.
TMP = tempfile.mkdtemp(prefix='glass-v2-px-')
atexit.register(shutil.rmtree, TMP, True)

def pixel(png, x, y):
    out = os.path.join(TMP, 'px.bmp')
    if os.path.exists(out):
        os.remove(out)
    subprocess.run(['sips', '-c', '1', '1', '--cropOffset', str(y), str(x), png, '-s', 'format', 'bmp', '--out', out],
                   check=True, capture_output=True)
    if not os.path.exists(out):
        sys.exit(f'sample.py: sips wrote no pixel for {x},{y} of {png}')
    d = open(out, 'rb').read()
    off = struct.unpack('<I', d[10:14])[0]
    return (d[off + 2], d[off + 1], d[off])

png, ink_hex, points = sys.argv[1], sys.argv[2].lstrip('#'), sys.argv[3:]
if not os.path.isfile(png):
    sys.exit(f'sample.py: no such PNG: {png}')
head = open(png, 'rb').read(24)
if head[:8] != b'\x89PNG\r\n\x1a\n':
    sys.exit(f'sample.py: not a PNG: {png}')
width, height = struct.unpack('>II', head[16:24])
ink = tuple(int(ink_hex[i:i + 2], 16) for i in (0, 2, 4))
worst = 99.0
for p in points:
    x, y = (int(v) for v in p.split(','))
    if not (0 <= x < width and 0 <= y < height):
        sys.exit(f'sample.py: {p} lies outside the {width}x{height} PNG {png}')
    bg = pixel(png, x, y)
    hi, lo = max(lum(ink), lum(bg)), min(lum(ink), lum(bg))
    ratio = (hi + 0.05) / (lo + 0.05)
    worst = min(worst, ratio)
    print(f'{p:>9}  bg {bg}  {ratio:.2f}:1')
print(f'worst {worst:.2f}:1')
```

- [ ] **Step 2: `si-contrast.sh` checks every shot the run recorded**

Replace the whole of `.superpowers/glass-v2/si-contrast.sh` with:

```bash
#!/bin/bash
# si-contrast.sh <dir>: sample every probe of every shot signed-in.mjs or preview-shots.mjs took. Dark reads
# muted #C0C0C0, light the v2 muted #424247. One line per probe, "<shot> <probe> <worst>"; exit 1 if any worst is
# under 4.5:1, if a shot has no probe at all (a page that never loaded, or every point covered), if the run's
# result.json lists a shot whose .png or .probes file is missing, or if sample.py fails on a probe. Every
# failure line carries a number under 4.5 in its third field, so `awk '$3 < 4.5'` lists them all. A worst under
# about 2:1 means the point landed on text or a glyph: look at the PNG there before counting it.
set -uo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
D=${1%/}
if [ ! -f "$D/result.json" ]; then echo "si-contrast: no result.json in $D"; exit 1; fi
if ! shots=$(node -e 'for (const s of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).shots) console.log(s)' "$D/result.json"); then
  echo "si-contrast: cannot read the shots in $D/result.json"; exit 1
fi
rc=0
# Every shot the run recorded must have both files: batch 2's check walked only the .probes files it found.
while read -r shot; do
  [ -z "$shot" ] && continue
  base="$D/$(basename "$shot" .png)"
  if [ ! -f "$base.png" ]; then echo "$(basename "$base") NO-PNG 0"; rc=1; fi
  if [ ! -f "$base.probes" ]; then echo "$(basename "$base") NO-PROBES-FILE 0"; rc=1; fi
done <<< "$shots"
if ! ls "$D"/*.probes >/dev/null 2>&1; then echo "si-contrast: no .probes files in $D"; exit 1; fi
for f in "$D"/*.probes; do
  png="${f%.probes}.png"
  shot=$(basename "$png" .png)
  ink=C0C0C0; [[ "$shot" == *-light-* ]] && ink=424247
  n=0
  while read -r _ name pts; do
    [ -z "${pts:-}" ] && continue
    n=$((n + 1))
    if ! out=$(python3 "$S/sample.py" "$png" "$ink" $pts 2>&1); then
      echo "$shot $name 0 ERROR ${out##*$'\n'}"; rc=1; continue
    fi
    w=$(printf '%s\n' "$out" | tail -1 | awk '{print $2}' | cut -d: -f1)
    echo "$shot $name $w"
    if awk -v w="$w" 'BEGIN { exit !(w < 4.5) }'; then rc=1; fi
  done < "$f"
  if [ "$n" -eq 0 ]; then echo "$shot NO-PROBES 0"; rc=1; fi
done
exit $rc
```

- [ ] **Step 3: `splice.py`, region edits that ignore trailing spaces**

`.superpowers/glass-v2/splice.py`:

```python
#!/usr/bin/env python3
"""splice.py <file> <first> <stop> <new-file>: replace a region of <file> with the text of <new-file>.

The region runs from the one line whose text, stripped, equals <first> up to, not including, the next line whose
text, stripped, equals <stop>. Lines are compared stripped because several app files carry trailing spaces that a
retyped old text would miss. An empty <new-file> deletes the region. Exits 1, changing nothing, unless <first>
matches exactly one line and a <stop> line follows it."""
import sys

path, first, stop, new_path = sys.argv[1:5]
lines = open(path).read().split('\n')
starts = [i for i, line in enumerate(lines) if line.strip() == first]
if len(starts) != 1:
    sys.exit(f'splice.py: {len(starts)} lines of {path} match the first line')
s = starts[0]
ends = [i for i in range(s + 1, len(lines)) if lines[i].strip() == stop]
if not ends:
    sys.exit(f'splice.py: no line after line {s + 1} of {path} matches the stop line')
e = ends[0]
new = open(new_path).read()
block = new.rstrip('\n').split('\n') if new.strip() else []
lines[s:e] = block
open(path, 'w').write('\n'.join(lines))
print(f'splice.py: replaced lines {s + 1}-{e} of {path} with {len(block)} lines')
```

- [ ] **Step 4: Probes inside the page only, a switch's tabs in their padding, and a wheel that must move**

Replace the whole of `.superpowers/glass-v2/probe-points.mjs` with:

```js
// probePoints: pass to page.evaluate. Sample points in screenshot pixels (deviceScaleFactor 2), inside the converted
// page only ([data-glass-v2]): the shell (header, tab bar) stays v1 until promotion and is not this batch's to judge.
// Tiles, lens tiles, modals and sheets: 20px inside each corner, clear of the rounded rim (batch 0 ruling). Lifted
// rows and cards, and nested glass that is not a surface (option cards, alerts): 4px inside the left edge at
// mid-height. An unselected tab of a switch: 6px inside each end at mid-height, kept only where the tab itself is hit,
// so a point never reads the label, the icon or the selected tab's lens. In Open a g-surface has no material, so its
// points read the field itself. A point another element covers (a modal's scrim, the header, the tab bar) is
// dropped, as is one in the 32px band under the header, where the shell's own shadow falls; and the cap of eight
// counts only elements that kept a point. A toast is the shell's too (pinned dark), so it is never sampled.
export const probePoints = () => {
  const out = [];
  const header = document.querySelector('header');
  const below = header ? header.getBoundingClientRect().bottom + 32 : 0;
  const add = (name, el, kind) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width < 40) return false;
    const mid = (r.top + r.bottom) / 2;
    const pts = kind === 'row' ? [[r.left + 4, mid]]
      : kind === 'tab' ? [[r.left + 6, mid], [r.right - 6, mid]]
      : [[r.left + 20, r.top + 20], [r.right - 20, r.top + 20], [r.left + 20, r.bottom - 20], [r.right - 20, r.bottom - 20]];
    const seen = pts.filter(([x, y]) => {
      if (y <= below || y >= innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return kind === 'tab' ? hit === el : el.contains(hit);
    });
    if (!seen.length) return false;
    out.push([name, seen.map(([x, y]) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')]);
    return true;
  };
  const take = (selector, prefix, kind) => {
    let n = 0;
    for (const el of document.querySelectorAll(selector)) if (n < 8 && add(`${prefix}-${n}`, el, kind)) n++;
  };
  take('[data-glass-v2] .g-surface[data-glass-host]', 'lens', 'tile');
  take('[data-glass-v2] .glass-dense:not(.g-surface)', 'lifted', 'row');
  take('[data-glass-v2] .glass:not(.g-surface)', 'nested', 'row');
  take('[data-glass-v2] .g-surface:not([data-glass-host])', 'surface', 'tile');
  take('[data-glass-v2] .glass-raised:not([data-toast])', 'raised', 'tile');
  take('[data-glass-v2] [role="tablist"] [role="tab"][aria-selected="false"]', 'tab', 'tab');
  return out;
};

// markScroller: pass to page.evaluate with [x, y]. Marks the element a wheel at that point scrolls (the nearest
// ancestor that can still scroll down, else the document) and returns its scrollTop; scrolledTop reads it again.
export const markScroller = ([x, y]) => {
  const root = document.scrollingElement ?? document.documentElement;
  let target = root;
  for (let el = document.elementFromPoint(x, y); el && el !== document.body && el !== root; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight - el.clientHeight - el.scrollTop > 1) {
      target = el;
      break;
    }
  }
  for (const e of document.querySelectorAll('[data-probe-scroller]')) e.removeAttribute('data-probe-scroller');
  target.setAttribute('data-probe-scroller', '');
  return target.scrollTop;
};
export const scrolledTop = () => document.querySelector('[data-probe-scroller]')?.scrollTop ?? -1;

// wheel: scroll by px with the mouse wheel at mid-screen (the page, not the fixed header), and throw if nothing moved.
// Batch 2's cards-dark-clear shot the top of the page after a wheel that scrolled nothing, and passed. One retry,
// for a wheel that lands before the page can scroll.
export const wheel = async (page, px) => {
  await page.mouse.move(195, 500);
  let top = -1;
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await page.evaluate(markScroller, [195, 500]);
    await page.mouse.wheel(0, px);
    await page.waitForTimeout(1500);
    top = await page.evaluate(scrolledTop);
    if (top !== before) return;
  }
  throw new Error(`scroll: a ${px}px wheel at 195,500 did not move the page (its scroller stayed at scrollTop ${top})`);
};
```

- [ ] **Step 5: `signed-in.mjs` uses `wheel`**

Make two replacements in `.superpowers/glass-v2/signed-in.mjs` (match these strings in the live file).

1. Replace

```js
import { probePoints } from './probe-points.mjs';
```

with

```js
import { probePoints, wheel } from './probe-points.mjs';
```

2. In `load`, replace

```js
  if (p.scroll) {
    // The wheel scrolls whatever is under the pointer; mid-screen is the page, not the fixed header.
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, p.scroll);
    await page.waitForTimeout(1500);
  }
```

with

```js
  // Throws when the wheel moved nothing, which fails this page with that reason.
  if (p.scroll) await wheel(page, p.scroll);
```

`load` already runs inside the per-page `try`, so the throw lands in `result.failed` as `{ name, reason: "<theme>-<glass>: Error: scroll: …" }` and costs only that page.

- [ ] **Step 6: `preview-shots.mjs` uses `wheel` and clicks inside a dialog**

Make three replacements in `.superpowers/glass-v2/preview-shots.mjs`.

1. Replace

```js
// cases.json: [{ "name": "p-full", "query": "race=weekend", "click"?: ["^Full Season$"], "scroll"?: <px> }]
```

with

```js
// cases.json: [{ "name": "p-full", "query": "race=weekend", "click"?: ["^Full Season$", "dialog:^Lock In Picks$"], "scroll"?: <px> }]
// A case fails, with the reason in result.json, when a click finds no button or a scroll moves nothing.
```

2. Replace

```js
import { probePoints } from './probe-points.mjs';
```

with

```js
import { probePoints, wheel } from './probe-points.mjs';
```

3. Replace

```js
        for (const name of c.click ?? []) {
          await page.getByRole('button', { name: new RegExp(name) }).first().click();
          await page.waitForTimeout(1500);
        }
        if (c.scroll) {
          await page.mouse.move(195, 500);
          await page.mouse.wheel(0, c.scroll);
          await page.waitForTimeout(1500);
        }
```

with

```js
        for (const name of c.click ?? []) {
          // "dialog:<regex>" looks only inside the open dialog, where a button can share its name with one behind it.
          const scope = name.startsWith('dialog:') ? page.getByRole('dialog') : page;
          await scope.getByRole('button', { name: new RegExp(name.replace(/^dialog:/, '')) }).first().click();
          await page.waitForTimeout(1500);
        }
        if (c.scroll) await wheel(page, c.scroll);
```

- [ ] **Step 7: The `?picks=` preview mock**

In `.superpowers/glass-v2/preview.tsx`, directly below the header comment line

```tsx
// ?race=weekend|modal|results|cancelled (&cancelnext): the real SchedulePage over a fixed calendar (batch 2).
```

add the line

```tsx
// ?picks=open|submitted|partial|locked|cancelled (&fail): the real Picks view over fixed data (batch 3).
```

Directly above the line

```tsx
const page = RACE ? race : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

insert:

```tsx
// ?picks=open|submitted|partial|locked|cancelled (&fail): the real Picks view (HomePage, which holds PicksForm) over
// fixed data, for the states the E2E member cannot reach on staging without a write: a submitted lineup, a spent
// class budget, a locked or a cancelled race, the lineup review and its save error. &fail makes Lock In fail. Loaded
// lazily, so the other views never fetch it and their shots stay byte-identical.
const PICKS = q.get('picks');
const PicksMock = React.lazy(async () => {
  const [{ default: HomePage }, { SeasonProvider }, { ToastProvider }, { EntityClass }, { DEFAULT_POINTS_SYSTEM }] = await Promise.all([
    import('./components/HomePage.tsx'), import('./contexts/SeasonContext.tsx'), import('./contexts/ToastContext.tsx'),
    import('./types.ts'), import('./constants.ts')]);
  const at = (days: number, hours = 0) => new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();
  // Four Class A teams and two Class B. Every driver is Class A except Silver's pair, the only Class B drivers, so
  // five scored races that each pick both spend that whole budget (USAGE_LIMITS: 5 a driver).
  const TEAMS = [['scarlet', 'Scarlet', '#DC2626', 'A'], ['azure', 'Azure', '#2563EB', 'A'], ['papaya', 'Papaya', '#F97316', 'A'],
    ['violet', 'Violet', '#7C3AED', 'A'], ['emerald', 'Emerald', '#059669', 'B'], ['silver', 'Silver', '#9CA3AF', 'B']] as const;
  const constructors = TEAMS.map(([id, name, color, cls]) => ({ id, name, color, class: EntityClass[cls], isActive: true }));
  const drivers = TEAMS.flatMap(([id, name]) => [1, 2].map((n) => ({ id: `${id}${n}`, name: `${name} Driver ${n}`,
    constructorId: id, class: id === 'silver' ? EntityClass.B : EntityClass.A, isActive: true })));
  const SPOTS = [['Bahrain', 'Sakhir', 'Bahrain International Circuit'], ['Saudi Arabia', 'Jeddah', 'Jeddah Corniche Circuit'],
    ['Australia', 'Melbourne', 'Albert Park Circuit'], ['Japan', 'Suzuka', 'Suzuka Circuit'],
    ['China', 'Shanghai', 'Shanghai International Circuit'], ['Miami', 'Miami Gardens', 'Miami International Autodrome'],
    ['Italy', 'Imola', 'Autodromo Enzo e Dino Ferrari'], ['Monaco', 'Monte Carlo', 'Circuit de Monaco']];
  const DAYS = [-34, -27, -20, -13, -6, 4, 11, 18];
  const events = SPOTS.map(([country, location, circuit], i) => ({
    id: `r${i + 1}`, round: i + 1, name: `${country} GP`, country, location, circuit, hasSprint: i === 5,
    lockAtUtc: at(DAYS[i], -24), softDeadlineUtc: at(DAYS[i], -24), raceAtUtc: at(DAYS[i]),
  }));
  const LINEUP = { aTeams: ['scarlet', 'azure'], bTeam: 'emerald', aDrivers: ['scarlet1', 'azure1', 'papaya1'],
    bDrivers: ['silver1', 'silver2'], fastestLap: 'papaya2' };
  const SILVER_ONLY = { aTeams: [null, null], bTeam: null, aDrivers: [null, null, null], bDrivers: ['silver1', 'silver2'], fastestLap: null };
  const seasonPicks =
    PICKS === 'submitted' ? { r6: LINEUP }
    : PICKS === 'partial' ? { r1: SILVER_ONLY, r2: SILVER_ONLY, r3: SILVER_ONLY, r4: SILVER_ONLY, r5: SILVER_ONLY,
      r6: { ...LINEUP, bDrivers: [null, null] } }
    : PICKS === 'locked' ? { r5: LINEUP }
    : {};
  const target = PICKS === 'locked' ? 'r5' : PICKS === 'cancelled' ? 'r7' : 'r6';
  const cancelled = new Set(PICKS === 'cancelled' ? ['r7'] : []);
  const season = { scoredEventIds: new Set(['r1', 'r2', 'r3', 'r4', 'r5']), seasonId: '2027', label: '2027 season',
    status: 'active', champions: [], finalPodium: [], p22Award: [] } as never;
  const user = { id: 'preview', email: 'preview@example.invalid', displayName: 'Jordan Hale' };
  // Lock In never writes here: it rejects with &fail, and otherwise stays pending.
  const submit = () => (q.has('fail') ? Promise.reject(new Error('preview: the save failed')) : new Promise<void>(() => {}));
  const formLocks = {};
  const raceResults = {};
  return { default: () => (
    <SeasonProvider season={season}>
      <ToastProvider>
        <HomePage user={user} seasonPicks={seasonPicks as never} onPicksSubmit={submit} formLocks={formLocks}
          pointsSystem={DEFAULT_POINTS_SYSTEM} allDrivers={drivers} allConstructors={constructors} events={events}
          initialEventId={target} cancelledEventIds={cancelled} raceResults={raceResults} />
      </ToastProvider>
    </SeasonProvider>
  ) };
});
const picks = <React.Suspense fallback={null}><PicksMock /></React.Suspense>;

```

Then change that `const page` line to:

```tsx
const page = RACE ? race : PICKS ? picks : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

What each state shows: `open`, the Miami GP form with every slot empty; `submitted`, the "Picks Submitted" screen, whose Edit Picks opens the filled form; `partial`, the same with both Class B driver slots empty and their budget spent in five scored races, so the form shows the usage warning and Lock In becomes "Lock In Partial Lineup"; `locked`, the China GP (past its lock, lineup submitted); `cancelled`, the Italy GP. The form's own lock notice ("This event has been locked by the administrator.") pops a toast on the cancelled screen, as it does in the app.

- [ ] **Step 8: The case list, the page list and a syntax check**

`.superpowers/glass-v2/b3-preview.json`:

```json
[
  { "name": "p-open", "query": "picks=open" },
  { "name": "p-sheet", "query": "picks=open", "click": ["^Team$"] },
  { "name": "p-submitted", "query": "picks=submitted" },
  { "name": "p-filled", "query": "picks=submitted", "click": ["^Edit Picks$"] },
  { "name": "p-filled-low", "query": "picks=submitted", "click": ["^Edit Picks$"], "scroll": 700 },
  { "name": "p-review", "query": "picks=submitted", "click": ["^Edit Picks$", "^Lock In Picks$"] },
  { "name": "p-review-error", "query": "picks=submitted&fail", "click": ["^Edit Picks$", "^Lock In Picks$", "dialog:^Lock In Picks$"] },
  { "name": "p-partial", "query": "picks=partial", "click": ["^Edit Picks$"] },
  { "name": "p-partial-review", "query": "picks=partial", "click": ["^Edit Picks$", "^Lock In Partial Lineup$"] },
  { "name": "p-locked", "query": "picks=locked" },
  { "name": "p-cancelled", "query": "picks=cancelled" },
  { "name": "p-modal", "query": "race=modal" }
]
```

`"^Team$"` is the first empty Class A team slot, which opens the option sheet. The review's confirm button shares its name with the form's Lock In behind the scrim, hence `dialog:`. `p-modal` is batch 2's Race modal mock, opened on Race Results, for decision 4.

`.superpowers/glass-v2/b3-pages.json`:

```json
[
  { "name": "picks", "path": "/race?view=picks", "perf": true },
  { "name": "picks-low", "path": "/race?view=picks", "scroll": 700 },
  { "name": "sheet", "path": "/race?view=picks", "click": "^Team$" },
  { "name": "weekend", "path": "/race?view=weekend" },
  { "name": "event", "path": "/race?view=weekend", "click": "^View Details$" }
]
```

`sheet` opens the option sheet on the E2E member's empty Bahrain lineup; choosing an option would change only local state, and the run never chooses one. `event` is the timetable modal, with Session Timetable selected.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
node --check $S/probe-points.mjs && node --check $S/signed-in.mjs && node --check $S/preview-shots.mjs && bash -n $S/si-contrast.sh \
  && python3 -c "import ast; [ast.parse(open('$S/'+f).read()) for f in ('sample.py', 'splice.py')]" \
  && node -e "for (const f of ['b3-pages','b3-preview']) JSON.parse(require('fs').readFileSync('$S/'+f+'.json','utf8'))" && echo tools-ok
```

Expected: `tools-ok`. Do not run `signed-in.mjs` now: the batch's sign-ins are spent in Task 7.

- [ ] **Step 9: Prove each failure**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2; T=$(mktemp -d)
python3 $S/sample.py /nonexistent.png C0C0C0 1,1; echo "missing-png exit $?"
python3 $S/sample.py $S/b2/si/weekend-dark-clear.png C0C0C0 780,100; echo "outside exit $?"
$S/si-contrast.sh "$T"; echo "no-result exit $?"
cp $S/b2/si/weekend-dark-clear.png "$T/x-dark-clear.png"; cp $S/b2/si/weekend-dark-clear.probes "$T/x-dark-clear.probes"
printf '{ "shots": ["%s/x-dark-clear.png", "%s/y-dark-clear.png"] }\n' "$T" "$T" > "$T/result.json"
$S/si-contrast.sh "$T" > "$T/out.txt"; echo "missing-shot exit $?"; grep -E "NO-|ERROR" "$T/out.txt"
printf '{ "shots": ["%s/x-dark-clear.png"] }\n' "$T" > "$T/result.json"; : > "$T/x-dark-clear.probes"
$S/si-contrast.sh "$T"; echo "no-probe exit $?"
echo "probe lens-0 5000,5000" > "$T/x-dark-clear.probes"
$S/si-contrast.sh "$T"; echo "bad-point exit $?"
rm -rf "$T"
```

Expected, in order: `sample.py: no such PNG: /nonexistent.png`, `missing-png exit 1`; `sample.py: 780,100 lies outside the 780x1688 PNG …`, `outside exit 1`; `si-contrast: no result.json in …`, `no-result exit 1`; `missing-shot exit 1`, then `y-dark-clear NO-PNG 0` and `y-dark-clear NO-PROBES-FILE 0`; `x-dark-clear NO-PROBES 0`, `no-probe exit 1`; `x-dark-clear lens-0 0 ERROR sample.py: 5000,5000 lies outside the 780x1688 PNG …`, `bad-point exit 1`.

Then the wheel:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2; T=$(mktemp -d)
echo '[{ "name": "x-up", "query": "race=weekend", "scroll": -700 }]' > "$T/up.json"
$S/run-preview.sh node $S/preview-shots.mjs "$T/shots" "$T/up.json"; echo "wheel exit $?"
rm -rf "$T"
```

Expected: `{"ok":false,"shots":0,"failed":[…]}` with six entries, `x-up-dark-clear` through `x-up-light-open`, each with the reason `Error: scroll: a -700px wheel at 195,500 did not move the page (its scroller stayed at scrollTop 0)`; then `wheel exit 1`. A wheel up from the top of the page cannot move it.

- [ ] **Step 10: The before set, which also proves the mock**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
$S/run-preview.sh node $S/preview-shots.mjs $S/b3/before $S/b3-preview.json
```

Expected: `{"ok":true,"shots":72,"failed":[]}`. A failed entry naming a click means a button name changed: read the case's PNG to see the screen, fix the regex in `b3-preview.json`, rerun. Open these (Read tool) and check what each shows:

| Shot | Must show |
|---|---|
| `p-open-dark-clear` | "Grand Prix Picks", the Miami GP picker, the Miami GP header (Round 6, Unsubmitted) and Class A Teams with two empty "Team" slots |
| `p-sheet-dark-clear` | "Select Class A Team" over a dimmed page: Scarlet, Azure, Papaya and Violet cards in their colours |
| `p-submitted-dark-clear` | "Picks Submitted" with "Time Remaining to Edit" and an "Edit Picks" button |
| `p-filled-low-dark-clear` | The form scrolled: team-coloured slot cards (Scarlet Driver 1 …, Emerald, Silver Driver 1 and 2) |
| `p-review-error-dark-clear` | "Review Lineup" with the red "Your picks are not locked in." box and a "Try Again" button |
| `p-partial-dark-clear` | The amber "Usage Limits Reached" panel naming Class B Drivers, and Class B Drivers 0/2 with a "Limits reached" chip |
| `p-partial-review-dark-clear` | "Review Lineup" with the amber "2 empty slots" box and "Lock In Partial Lineup" |
| `p-locked-dark-clear` | "Picks Are Locked", with the submitted note |
| `p-cancelled-dark-clear` | "Event Cancelled" naming the Italy GP |
| `p-modal-dark-clear` | The Australia GP modal with Race Results selected as a solid red tab |

If a shot is blank or shows Home, the mock failed: read `$S/vite.log`, fix `preview.tsx`, rerun. These v1 shots carry no probes (they are outside any `[data-glass-v2]`), so do not run `si-contrast.sh` on `b3/before`.

- [ ] **Step 11: Confirm the baseline**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b3/t1; git status --short
```

Expected: the typecheck passes, `# pass 243`, `# fail 0`, `81`, eight `identical` lines (the `?picks` mock must not touch the v1 views), and `git status` showing only `?? dev-preview.html` and `?? dev-preview.tsx` (or nothing). If `v1-same.sh` reports `DIFFERENT`, rerun it once (`b3/t1b`); only a line that differs twice counts, and then stop and report.

---

### Task 2: `pickOption`, the option card's tint and lift

Tracker: `[GLASS-21]`.

**Files:**
- Modify: `components/ui/tokens.ts` (append at the end of the file, below `withAlpha`)
- Create: `utils/pickOption.test.ts`

**Interfaces:**
- Consumes: `withAlpha(hex: string, alpha: number): string`, `alphaOf(color: string, alpha: number): string`, `CSSProperties` (all already in `tokens.ts`).
- Produces: `pickOption(color: string | undefined, current: boolean): { lit: boolean; style?: CSSProperties }`. Task 6 uses it.

The option sheet paints the current option's ring with `ring-2 ring-pure-white/40`, a ring class on what becomes a glass card, and the material's box-shadow would erase it. One helper paints the tint, the edge and the lift inline, as `standingsRow` and `eventEdge` do.

- [ ] **Step 1: Write the failing test**

`utils/pickOption.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alphaOf, pickOption, withAlpha } from '../components/ui/tokens.ts';

const BLUE = '#2563EB';
const LIFTED = `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift), 0 0 0 2px ${alphaOf('var(--color-pure-white)', 0.4)}`;

test('a team option is tinted beneath the material, its edge in the team colour', () => {
  assert.deepEqual(pickOption(BLUE, false), {
    lit: false, style: { borderColor: withAlpha(BLUE, 0.6), backgroundColor: withAlpha(BLUE, 0.12) },
  });
});

test('the option already in the slot is lifted, its outline over the restated material layers, rim first', () => {
  assert.deepEqual(pickOption(BLUE, true), {
    lit: true, style: { borderColor: withAlpha(BLUE, 0.6), backgroundColor: withAlpha(BLUE, 0.12), boxShadow: LIFTED },
  });
  assert.ok(LIFTED.startsWith('var(--g-rim-inset, 0 0 #0000), '));
});

test('an option with no colour (unavailable, or no team) keeps the material untouched', () => {
  assert.deepEqual(pickOption(undefined, false), { lit: false });
});

test('the current option is lifted even with no team colour', () => {
  assert.deepEqual(pickOption(undefined, true), { lit: true, style: { boxShadow: LIFTED } });
});
```

- [ ] **Step 2: Run it to see it fail**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/pickOption.test.ts 2>&1 | grep -E "SyntaxError|^# (pass|fail)"
```

Expected: `# SyntaxError: The requested module '../components/ui/tokens.ts' does not provide an export named 'pickOption'`, `# pass 0`, `# fail 1`.

- [ ] **Step 3: Implement it**

At the end of `components/ui/tokens.ts`, below the `withAlpha` definition (whose last two lines are `` return `rgba(${r}, ${g}, ${b}, ${alpha})`; `` and `};`), append:

```ts

/**
 * An option card in the pick sheet. A team colour is a tint beneath the material and its edge; the option already in
 * the slot is lifted, as a selected row is: its own glass-dense with an outline over the restated material layers,
 * because a ring class loses to the material's box-shadow. An unavailable option passes no colour.
 */
export const pickOption = (color: string | undefined, current: boolean): { lit: boolean; style?: CSSProperties } => {
  if (!color && !current) return { lit: false };
  const style: CSSProperties = {};
  if (color) {
    style.borderColor = withAlpha(color, 0.6);
    style.backgroundColor = withAlpha(color, 0.12);
  }
  if (current) {
    style.boxShadow = `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift), 0 0 0 2px ${alphaOf('var(--color-pure-white)', 0.4)}`;
  }
  return { lit: current, style };
};
```

- [ ] **Step 4: Run it to see it pass, then everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/pickOption.test.ts 2>&1 | grep -E "^# (pass|fail)"
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: `# pass 4`, `# fail 0`; then the typecheck passes, `# pass 247`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add components/ui/tokens.ts utils/pickOption.test.ts
git commit -F - <<'EOF'
feat(ui): pickOption, an option card's team tint and the lifted current pick

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: Race is v2 whole; the modal's two tabs select alike

Tracker: `[GLASS-21]`.

**Files:**
- Modify: `components/RacePage.tsx`
- Modify: `components/SchedulePage.tsx` (the event modal's view switcher)

**Interfaces:**
- Consumes: `PageShell` (`glassV2`, `bare`, `className`), already imported in `RacePage.tsx`.
- Produces: `data-glass-v2` on the whole Race page, all three views and the view switch included. The modal's switcher becomes `role="tablist"` with two `role="tab"` buttons carrying `aria-selected`.

- [ ] **Step 1: The scope covers the whole page**

In `components/RacePage.tsx`, replace

```tsx
  return (
    <div className="flex flex-col h-full w-full">
      <div className="flex-none flex justify-center px-4 pt-2 md:pt-4">
        <SegmentedControl segments={VIEWS} value={view} onChange={v => setView(v)} />
      </div>
      {/* Weekend and Results are glass v2; Picks converts with batch 3 ([GLASS-21]). The event modal renders
          inside the body, so it follows the scope. */}
      <PageShell glassV2={view !== 'picks'} bare className="flex-1 min-h-0 flex flex-col">
        {body}
      </PageShell>
    </div>
  );
```

with

```tsx
  return (
    // The whole page is glass v2, the view switch included. The event modal and the pick sheets render inside
    // the body, so they follow the scope.
    <PageShell glassV2 bare className="flex flex-col h-full w-full">
      <div className="flex-none flex justify-center px-4 pt-2 md:pt-4">
        <SegmentedControl segments={VIEWS} value={view} onChange={v => setView(v)} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col">
        {body}
      </div>
    </PageShell>
  );
```

The layout is unchanged: `bare` applies only `className`, so the root is the same column, and the body keeps its own `flex-1 min-h-0` wrapper.

- [ ] **Step 2: The modal's tabs select as the view switch does**

In `components/SchedulePage.tsx`, replace

```tsx
                    {/* Segmented Modal View Switcher: Session Timetable vs. Race Results */}
                    <div className="relative z-10 flex items-center gap-2 glass-pill p-1.5 rounded-xl my-4">
                        <button
                            onClick={() => setActiveModalView('timetable')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs md:text-sm font-bold transition-all ${
                                activeModalView === 'timetable'
                                    ? 'glass-lens text-pure-white'
                                    : 'text-highlight-silver hover:text-pure-white opacity-70 hover:opacity-100'
                            }`}
                        >
                            <CalendarIcon className="w-4 h-4 text-highlight-silver" />
                            <span>Session Timetable</span>
                        </button>
                        <button
                            onClick={() => setActiveModalView('results')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs md:text-sm font-bold transition-all relative ${
                                activeModalView === 'results'
                                    ? 'bg-primary-red text-on-primary shadow-md border border-red-500/50 shadow-[0_0_15px_rgba(218,41,28,0.4)]'
                                    : 'text-highlight-silver hover:text-pure-white opacity-70 hover:opacity-100'
                            }`}
                        >
                            <CheckeredFlagIcon className={`w-4 h-4 ${activeModalView === 'results' ? 'text-pure-white' : 'text-tone-success'}`} />
                            <span>Race Results</span>
```

with

```tsx
                    {/* Session Timetable vs. Race Results, selected as the view switch above the page selects. */}
                    <div role="tablist" className="relative z-10 flex items-center gap-2 glass-pill p-1.5 rounded-xl my-4">
                        <button
                            role="tab"
                            aria-selected={activeModalView === 'timetable'}
                            onClick={() => setActiveModalView('timetable')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs md:text-sm font-bold transition-colors ${
                                activeModalView === 'timetable' ? 'glass-lens text-pure-white' : 'text-highlight-silver hover:text-pure-white'
                            }`}
                        >
                            <CalendarIcon className="w-4 h-4" />
                            <span>Session Timetable</span>
                        </button>
                        <button
                            role="tab"
                            aria-selected={activeModalView === 'results'}
                            onClick={() => setActiveModalView('results')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs md:text-sm font-bold transition-colors ${
                                activeModalView === 'results' ? 'glass-lens text-pure-white' : 'text-highlight-silver hover:text-pure-white'
                            }`}
                        >
                            <CheckeredFlagIcon className="w-4 h-4" />
                            <span>Race Results</span>
```

The lines below it (the pulsing `bg-emerald-400` dot when the event is scored, `</button>`, `</div>`) are unchanged. The icons now take their tab's ink, as the view switch's do.

- [ ] **Step 3: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && node scripts/check-glass-chunk.mjs
grep -c "glassV2 bare" components/RacePage.tsx; grep -c "glassV2={" components/RacePage.tsx; grep -c "bg-primary-red text-on-primary shadow-md" components/SchedulePage.tsx
```

Expected: the typecheck passes, `# fail 0`, `check-glass-chunk: ok`, then `1`, `0`, `0`.

- [ ] **Step 4: Commit**

```bash
git add components/RacePage.tsx components/SchedulePage.tsx
git commit -F - <<'EOF'
feat(ui): Race is glass v2 whole; the modal's two tabs select as the view switch does

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: The Picks form: a bending header, the warning as a Banner, slot groups and cards

Tracker: `[GLASS-21]`.

**Files:**
- Modify: `components/PicksForm.tsx` (imports, the form's header region, the Fastest Lap row)
- Modify: `components/picks/SlotGroup.tsx`, `components/picks/SlotCard.tsx`
- Modify: `utils/glassSweep.test.ts` (four entries out)

**Interfaces:**
- Consumes: `Tile` (`lens`, `glow`, `padding`, `className`), `Banner` (`tone`, `title`, `message`, `className`), `CATEGORY_THEME` (`tokens.ts`); `python3 .superpowers/glass-v2/splice.py <file> <first> <stop> <new-file>` (Task 1), which replaces from the one line equal (spaces stripped) to `<first>` up to, not including, the next line equal to `<stop>`.
- Produces: the editing form in v2. Every tile in it is a `g-surface`; the slot cards stay controls.

`PicksForm.tsx` carries trailing spaces (Global Constraints), so the header region is replaced with `splice.py`, never by retyping it. The region starts at the header tile's opening line and stops before the first `<SlotGroup`. It holds the header tile, the form's own cancelled stamp panel, the grid's opening line and the amber usage panel. The cancelled branches inside it can never render: the cancelled screen returns earlier in the component (decision 13).

- [ ] **Step 1: The header tile, its panels and the usage warning**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
NEW=$(mktemp)
cat > "$NEW" <<'EOF'
        {/* The page's top tile, built as the Race hero and Home's next-race tile are: it bends, and its glow marks
            the live countdown. */}
        <Tile lens glow padding="none" className="relative overflow-hidden">
          <div className="p-4 flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div className="grow text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-bold text-pure-white leading-tight">{event.name}</h2>
              <p className="text-highlight-silver text-sm md:text-base mt-1">Round {event.round} - {event.country} ({event.location})</p>
              <p className="text-pure-white/80 font-semibold text-sm md:text-base mt-1 flex items-center justify-center md:justify-start gap-2">
                  <span>{(parseLeagueDate(event.lockAtUtc) || new Date(event.lockAtUtc)).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: LEAGUE_TIMEZONE })}</span>
                  <span className="text-highlight-silver">•</span>
                  <span className="font-mono text-tone-danger">
                      {(parseLeagueDate(event.lockAtUtc) || new Date(event.lockAtUtc)).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: LEAGUE_TIMEZONE })} ET
                  </span>
              </p>
            </div>
            <div className="glass g-surface rounded-2xl flex flex-col items-center justify-center py-2 px-4 md:px-6">
                <p className="text-[9px] md:text-[10px] text-highlight-silver uppercase tracking-[0.2em] font-bold mb-1 opacity-80">Time Remaining</p>
                <Countdown targetDate={event.lockAtUtc} onExpire={handleTimerExpire} />
            </div>
            <div className="glass g-surface rounded-2xl text-center p-2 md:px-4 flex flex-col items-center justify-center gap-2 min-w-[120px]">
                <div>
                    <p className="hidden md:block text-[10px] md:text-sm uppercase tracking-wider font-semibold text-highlight-silver">
                        {isEffectiveLocked ? "Picks Locked" : "Picks Open"}
                    </p>
                    <p className={`text-xl md:text-3xl font-bold tracking-tighter ${isEffectiveLocked ? "text-primary-red" : "text-pure-white"}`}>
                        {isEffectiveLocked ? "LOCKED" : "OPEN"}
                    </p>
                </div>
                <div>
                  {isSubmitted ? (
                      <span className="text-[10px] md:text-xs font-bold uppercase tracking-wider bg-green-600/80 text-on-primary px-3 py-1 rounded-full shadow-lg shadow-green-900/20">Submitted</span>
                  ) : (
                      <span className="text-[10px] md:text-xs font-bold uppercase tracking-wider glass-pill text-ghost-white px-3 py-1 rounded-full">Unsubmitted</span>
                  )}
                </div>
            </div>
          </div>
        </Tile>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hasExhaustedCategory && (
              <Banner
                tone="warning"
                title="Usage Limits Reached"
                className="lg:col-span-2 rounded-2xl"
                message={<>
                  You've used all available picks for: {Object.entries(exhaustionReport).filter(([_, r]: [string, any]) => r.isExhausted).map(([key]) => {
                     const labels: Record<string, string> = { aTeams: 'Class A Teams', bTeam: 'Class B Team', aDrivers: 'Class A Drivers', bDrivers: 'Class B Drivers' };
                     return labels[key];
                  }).join(', ')}. Empty slots are allowed and will score 0 points.
                </>}
              />
            )}
EOF
python3 .superpowers/glass-v2/splice.py components/PicksForm.tsx \
  '<div className="glass rounded-3xl p-4 flex flex-col md:flex-row justify-between md:items-center gap-4 flex-none relative overflow-hidden">' \
  '<SlotGroup' "$NEW"
rm -f "$NEW"
```

Expected: `splice.py: replaced lines 450-542 of components/PicksForm.tsx with 53 lines`. If it reports another range, stop: the file is not the one this plan was written against.

What changed, for the reviewer: the header is `Tile lens glow` (it brings `g-surface`, the lens and the v2 glow ring), and the `z-10` classes are gone with the watermark they cleared. The countdown and status sections are `glass g-surface rounded-2xl` panels; they were `bg-black/10` and `bg-pure-white/5` on phones and bare columns on desktop. The lock time is `text-tone-danger`. The form's own cancelled watermark, badge, "N/A" countdown and stamp panel are gone. The grid's `isEventCancelled` dimming is gone. The amber panel is a warning `Banner`.

- [ ] **Step 2: The Fastest Lap row**

In `components/PicksForm.tsx`, change

```tsx
        <div className="glass rounded-3xl p-4 md:p-6 flex flex-col md:flex-row items-end gap-4 md:gap-8">
```

to

```tsx
        <div className="glass g-surface rounded-3xl p-4 md:p-6 flex flex-col md:flex-row items-end gap-4 md:gap-8">
```

and replace

```tsx
                    <FastestLapIcon className="w-5 h-5 text-primary-red" />
```

with

```tsx
                    {/* Fastest Lap is the purple category everywhere (DESIGN.md, Scoring Categories). */}
                    <FastestLapIcon className={`w-5 h-5 ${CATEGORY_THEME.fl.text}`} />
```

- [ ] **Step 3: Imports, and the season id the stamp panel read**

In `components/PicksForm.tsx`, make these replacements.

Change

```tsx
import { teamColor } from './ui/tokens.ts';
```

to

```tsx
import { CATEGORY_THEME, teamColor } from './ui/tokens.ts';
```

Replace

```tsx
import { F1CarIcon } from './icons/F1CarIcon.tsx';
import { XCircleIcon } from './icons/XCircleIcon.tsx';
```

with

```tsx
import { F1CarIcon } from './icons/F1CarIcon.tsx';
```

Change

```tsx
import { useScoredEventIds, useSeason } from '../contexts/SeasonContext.tsx';
```

to

```tsx
import { useScoredEventIds } from '../contexts/SeasonContext.tsx';
```

Change

```tsx
import { Countdown, GlassButton } from './ui/index.ts';
```

to

```tsx
import { Banner, Countdown, GlassButton, Tile } from './ui/index.ts';
```

Replace

```tsx
  const scoredEventIds = useScoredEventIds();
  const { seasonId } = useSeason();
```

with

```tsx
  const scoredEventIds = useScoredEventIds();
```

- [ ] **Step 4: The slot group tile**

In `components/picks/SlotGroup.tsx`, change

```tsx
    <div className="glass rounded-3xl p-3 md:p-4">
```

to

```tsx
    <div className="glass g-surface rounded-3xl p-3 md:p-4">
```

and change

```tsx
        <p className="text-[11px] text-amber-400/80 mt-2.5 leading-snug">
```

to

```tsx
        <p className="text-[11px] text-tone-warning mt-2.5 leading-snug">
```

- [ ] **Step 5: The slot card's rim, ink and clear button**

In `components/picks/SlotCard.tsx`, replace

```tsx
        // The team bar, kept alongside the material's specular edge rather than replacing it.
        boxShadow: `inset 3px 0 0 0 ${color}, inset 0 1px 0 var(--g-spec)`,
```

with

```tsx
        // The team bar. An inline shadow replaces the pill's own, so it restates the material's layers, rim first:
        // in v2 the rim is drawn as a shadow.
        boxShadow: `var(--g-rim-inset, 0 0 #0000), inset 3px 0 0 0 ${color}, inset 0 1px 0 var(--g-spec)`,
```

replace

```tsx
${limit - used <= 0 ? 'text-primary-red font-bold' : 'text-highlight-silver/70'}
```

with

```tsx
${limit - used <= 0 ? 'text-tone-danger font-bold' : 'text-highlight-silver/70'}
```

and replace

```tsx
text-highlight-silver/70 hover:text-pure-white hover:bg-pure-white/15 transition-colors
```

with

```tsx
text-highlight-silver/70 hover:text-pure-white transition-colors
```

Outside a v2 page `--g-rim-inset` is unset, so the fallback `0 0 #0000` draws nothing and v1 is unchanged. `SlotCard` and `SlotGroup` are used only by the Picks form.

- [ ] **Step 6: Drop the four fixed entries**

In `utils/glassSweep.test.ts`, delete these four lines:

```ts
  ["components/PicksForm.tsx","<div className=\"flex flex-col items-center justify-center py-2 md:py-0 md:px-6 z-10 border-y md:bord"],
  ["components/PicksForm.tsx","<div className=\"text-center bg-pure-white/5 p-2 rounded-lg md:bg-transparent md:p-0 flex flex-col it"],
  ["components/PicksForm.tsx","<div className=\"lg:col-span-2 bg-amber-900/30 border border-amber-500/50 rounded-lg p-4 flex items-s"],
  ["components/picks/SlotCard.tsx","className=\"absolute top-3 right-4 w-6 h-6 rounded-full flex items-center justify-center text-highlig"],
```

- [ ] **Step 7: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts && grep -c '"components/PicksForm.tsx"' utils/glassSweep.test.ts
grep -nE '(^|[^-])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]' components/PicksForm.tsx components/picks/SlotGroup.tsx components/picks/SlotCard.tsx
grep -c "isEventCancelled" components/PicksForm.tsx
```

Expected: the typecheck passes, `# fail 0`, `77`, `3`; the ink grep prints nothing; `3` (the definition, the lock flag, and the cancelled screen's gate).

- [ ] **Step 8: Commit**

```bash
git add components/PicksForm.tsx components/picks/SlotGroup.tsx components/picks/SlotCard.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the Picks form on glass v2; its header bends, the usage warning is a Banner

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: The confirmation, locked and cancelled screens

Tracker: `[GLASS-21]`.

**Files:**
- Modify: `components/PicksForm.tsx` (the cancelled and locked screens, the confirmation screen, the never-opened modal)
- Modify: `utils/glassSweep.test.ts` (two entries out)

**Interfaces:**
- Consumes: `GlassButton` (already imported), the plain class `g-wash` (`styles/glass.css`: Open hides it with its surface), `splice.py` (Task 1).
- Produces: every screen `PicksForm` can show is in v2.

- [ ] **Step 1: Surfaces and washes**

In `components/PicksForm.tsx`, make these six replacements. Each old text is a single line, matched once.

The cancelled screen's tile: change

```tsx
<div className="max-w-4xl w-full text-center glass rounded-3xl p-8 animate-fade-in-up relative overflow-hidden" style={{ borderColor: 'rgba(218, 41, 28, 0.3)' }}>
```

to

```tsx
<div className="max-w-4xl w-full text-center glass g-surface rounded-3xl p-8 animate-fade-in-up relative overflow-hidden" style={{ borderColor: 'rgba(218, 41, 28, 0.3)' }}>
```

Its watermark: change

```tsx
<div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-10">
```

to

```tsx
<div className="g-wash absolute inset-0 flex items-center justify-center pointer-events-none opacity-10">
```

The locked screen's tile: change

```tsx
<div className="max-w-4xl w-full text-center glass rounded-3xl p-8 relative overflow-hidden" style={{ borderColor: 'rgba(218, 41, 28, 0.5)' }}>
```

to

```tsx
<div className="max-w-4xl w-full text-center glass g-surface rounded-3xl p-8 relative overflow-hidden" style={{ borderColor: 'rgba(218, 41, 28, 0.5)' }}>
```

Its checkered overlay: change

```tsx
<div className="absolute inset-0 bg-checkered-flag opacity-[0.02] pointer-events-none"></div>
```

to

```tsx
<div className="g-wash absolute inset-0 bg-checkered-flag opacity-[0.02] pointer-events-none"></div>
```

The confirmation screen's tile: change

```tsx
<div className="max-w-4xl w-full text-center glass rounded-3xl p-8 animate-fade-in-up relative overflow-hidden">
```

to

```tsx
<div className="max-w-4xl w-full text-center glass g-surface rounded-3xl p-8 animate-fade-in-up relative overflow-hidden">
```

Its countdown panel, nested one radius step smaller: change

```tsx
<div className="mt-6 p-4 glass rounded-3xl inline-block relative z-10">
```

to

```tsx
<div className="mt-6 p-4 glass g-surface rounded-2xl inline-block relative z-10">
```

- [ ] **Step 2: Edit Picks is the CTA**

The button's opening lines carry trailing spaces, so use `splice.py`:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
NEW=$(mktemp)
cat > "$NEW" <<'EOF'
                <div className="mt-8 relative z-10">
                    <GlassButton onClick={() => setIsEditing(true)} disabled={isFormDisabled}>
                        {isFormDisabled ? 'Editing Locked' : 'Edit Picks'}
                    </GlassButton>
EOF
python3 .superpowers/glass-v2/splice.py components/PicksForm.tsx '<div className="mt-8 relative z-10">' '</div>' "$NEW"
rm -f "$NEW"
```

Expected: `splice.py: replaced lines 420-427 of components/PicksForm.tsx with 4 lines`. The region is the `mt-8` wrapper's opening line and the whole `<button>` inside it; the wrapper's closing `</div>` stays. The old button's solid red fill and `disabled:bg-pure-white/10` go; `GlassButton` dims itself when disabled.

- [ ] **Step 3: Delete the modal nothing opens**

`setModalContent` is only ever called with `null`, so the `modalContent` block never renders.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
NEW=$(mktemp)
python3 .superpowers/glass-v2/splice.py components/PicksForm.tsx '{modalContent && (' '</>' "$NEW"
rm -f "$NEW"
```

Expected: `splice.py: replaced lines 621-636 of components/PicksForm.tsx with 0 lines`. Then replace

```tsx
  const [isEditing, setIsEditing] = useState<boolean>(!initialPicksForEvent);
  const [modalContent, setModalContent] = useState<React.ReactNode | null>(null);
```

with

```tsx
  const [isEditing, setIsEditing] = useState<boolean>(!initialPicksForEvent);
```

- [ ] **Step 4: Drop the two fixed entries**

In `utils/glassSweep.test.ts`, delete these two lines:

```ts
  ["components/PicksForm.tsx","className=\"bg-primary-red hover:opacity-90 text-on-primary font-bold py-2 px-6 rounded-lg disabled:b"],
  ["components/PicksForm.tsx","<div className=\"w-12 h-1.5 bg-pure-white/20 rounded-full\"></div>"],
```

The other `w-12 h-1.5 bg-pure-white/20` entry belongs to `components/ResultsForm.tsx` (admin, batch 5) and stays.

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts && grep -c '"components/PicksForm.tsx"' utils/glassSweep.test.ts
grep -c "modalContent" components/PicksForm.tsx; grep -n "glass rounded-3xl" components/PicksForm.tsx
```

Expected: the typecheck passes, `# fail 0`, `75`, `1` (the `SelectorCard` line, batch 5); `0`; the last grep prints nothing.

- [ ] **Step 6: Commit**

```bash
git add components/PicksForm.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Picks confirmation, locked and cancelled screens on glass v2

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: The option sheet and the lineup review

Tracker: `[GLASS-21]`.

**Files:**
- Modify: `components/picks/OptionSheet.tsx`, `components/picks/LineupReview.tsx`
- Modify: `utils/glassSweep.test.ts` (two entries out)

**Interfaces:**
- Consumes: `pickOption` (Task 2, `components/ui/tokens.ts`), `BANNER_TINT` (`components/ui/tokens.ts`: `{ info, success, warning, danger }` solid hues), `withAlpha` (already imported in `LineupReview.tsx`).
- Produces: option cards are glass controls (`glass`, or `glass-dense` when lifted); the review's callouts are glass alerts. None is a `g-surface`, so Open keeps them with their modal.

- [ ] **Step 1: Option cards**

In `components/picks/OptionSheet.tsx`, replace

```tsx
import { Sheet, Meter, Chip, teamColor, withAlpha } from '../ui/index.ts';
```

with

```tsx
import { Sheet, Meter, Chip, teamColor } from '../ui/index.ts';
import { pickOption } from '../ui/tokens.ts';
```

replace

```tsx
          const reason = isTaken ? 'Already picked' : exhausted ? 'Limit reached' : null;
```

with

```tsx
          const reason = isTaken ? 'Already picked' : exhausted ? 'Limit reached' : null;
          // A control, so it stays glass in Open. The option already in the slot is lifted.
          const { lit, style } = pickOption(unavailable ? undefined : color, isCurrent);
```

replace

```tsx
              style={!unavailable && color ? {
                borderColor: withAlpha(color, 0.6),
                backgroundColor: withAlpha(color, 0.12),
              } : undefined}
              className={[
                'rounded-xl border p-3 text-left transition-all duration-200',
                unavailable
                  ? 'border-pure-white/10 bg-pure-white/5 opacity-45 cursor-not-allowed'
                  : 'hover:bg-pure-white/5 hover:scale-[1.02] cursor-pointer',
                isCurrent ? 'ring-2 ring-pure-white/40' : '',
              ].filter(Boolean).join(' ')}
```

with

```tsx
              style={style}
              className={[
                lit ? 'glass-dense' : 'glass',
                'rounded-xl p-3 text-left transition-all duration-200',
                unavailable ? 'opacity-45 cursor-not-allowed' : 'hover:scale-[1.02] cursor-pointer',
              ].join(' ')}
```

and change

```tsx
                <div className="text-[10px] font-bold uppercase tracking-wider text-primary-red mt-1.5">
```

to

```tsx
                <div className="text-[10px] font-bold uppercase tracking-wider text-tone-danger mt-1.5">
```

The material brings the 1px border, so the `border` class goes with the fills. A taken or spent option passes no colour, so it is plain glass, dimmed. The current option is never unavailable, because `isTaken` and `exhausted` both exclude it.

- [ ] **Step 2: The review's callouts**

In `components/picks/LineupReview.tsx`, replace

```tsx
import { Modal, Chip, teamColor, withAlpha, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Modal, Chip, teamColor, withAlpha, NUMERIC } from '../ui/index.ts';
import { BANNER_TINT } from '../ui/tokens.ts';
```

replace

```tsx
      <div aria-live="polite">
```

with

```tsx
      {/* The three callouts are alerts, not surfaces, so Open keeps them. A tone tint nested in glass is modelled
          in batch 5; until then the edge carries the tone. */}
      <div aria-live="polite">
```

replace

```tsx
          <div className="mt-4 rounded-lg border border-primary-red/40 bg-primary-red/10 p-3">
            <p className="text-xs font-bold text-primary-red">Your picks are not locked in.</p>
```

with

```tsx
          <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
            <p className="text-xs font-bold text-tone-danger">Your picks are not locked in.</p>
```

replace

```tsx
        <div className="mt-4 rounded-lg border border-primary-red/40 bg-primary-red/10 p-3">
          <p className="text-xs font-bold text-primary-red">This lineup can no longer be saved:</p>
```

with

```tsx
        <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
          <p className="text-xs font-bold text-tone-danger">This lineup can no longer be saved:</p>
```

replace

```tsx
        <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          <p className="text-xs font-bold text-amber-200">
```

with

```tsx
        <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.warning, 0.5) }}>
          <p className="text-xs font-bold text-tone-warning">
```

and change

```tsx
            <p className="text-[11px] text-amber-300/80 mt-1">
```

to

```tsx
            <p className="text-[11px] text-tone-warning mt-1">
```

The two red callouts share their opening line, so each old text above includes the line below it. The team chips in the review keep their team tints: they are chips, not glass.

- [ ] **Step 3: Drop the two fixed entries**

In `utils/glassSweep.test.ts`, delete these two lines:

```ts
  ["components/picks/OptionSheet.tsx","? 'border-pure-white/10 bg-pure-white/5 opacity-45 cursor-not-allowed'"],
  ["components/picks/OptionSheet.tsx",": 'hover:bg-pure-white/5 hover:scale-[1.02] cursor-pointer',"],
```

- [ ] **Step 4: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts && grep -c '"components/picks/' utils/glassSweep.test.ts
grep -nE '(^|[^-])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]|ring-pure-white' components/picks/*.tsx
grep -n "var(--g-spec)" components/picks/*.tsx components/PicksForm.tsx | grep -v "g-rim-inset"
```

Expected: the typecheck passes, `# fail 0`, `73`, `0`; both greps print nothing.

- [ ] **Step 5: Commit**

```bash
git add components/picks/OptionSheet.tsx components/picks/LineupReview.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): option sheet and lineup review on glass v2; the current pick lifts

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 7: Batch close: the preview, the real pages, the budget, the design note and the user's review

Tracker: `[GLASS-21]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b3/after/`, `b3/si/` (and `b3/si2/` if a second run is needed), `b3/close/`
- Modify: `DESIGN.md` (the `### v2 rollout` note)

**Interfaces:**
- Consumes: everything above; the Task 1 tools.
- Produces: one docs commit, then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `built in`, `check-glass-chunk: ok`, and `git status` showing nothing but `dev-preview.*`.

- [ ] **Step 2: The preview, after**

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b3/after $S/b3-preview.json
$S/si-contrast.sh $S/b3/after | tee $S/b3/after-contrast.txt | awk '$3 < 4.5'
```

Expected: `{"ok":true,"shots":72,"failed":[]}`, then either no line, or only lines whose worst is under about 2:1. Such a point is on text: look at it in the PNG and note it. `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES` or `ERROR` is a failure of the shot, not of the page: open that PNG and find out why before going on.

- [ ] **Step 3: Look at the preview**

Open these (Read tool), each beside its `b3/before/` twin:

| Shot | Must show |
|---|---|
| `p-open-*` (all six) | The Miami GP header as a lens tile: bending in dark and light Clear, flat in Frosted, gone in Open with its two panels; the countdown and status as nested panels; the lock time in the danger ink; slot groups glass in Clear and Frosted, gone in Open, with the dashed empty slot pills kept |
| `p-sheet-dark-clear`, `-light-clear`, `-light-open` | The option sheet over a dimmed page: each card glass with its team tint and edge, no grey fill; the sheet and its cards kept in Open |
| `p-submitted-*` (dark Clear, light Open) | The confirmation tile with a nested countdown panel and Edit Picks as the red glass CTA; in Open the tile and panel are gone, the CTA stays |
| `p-filled-dark-clear`, `-light-clear` | Team-coloured slot cards with the v2 rim (a bright top-left edge) and the team bar; "Submitted" in the status panel |
| `p-filled-low-dark-clear`, `-light-open` | The lower groups, the Fastest Lap icon purple, Lock In Picks; in Open, slot cards and the CTA on the field with no tiles |
| `p-review-dark-clear`, `-light-clear` | The review modal with its team chips |
| `p-review-error-dark-clear`, `-light-open` | The red-edged glass callout "Your picks are not locked in." in the danger ink, and Try Again; kept in Open |
| `p-partial-dark-clear`, `-light-clear`, `-light-open` | "Usage Limits Reached" as a warning Banner (amber tint, amber bottom edge, kept in Open); Class B Drivers with "Limits reached" and its note in the warning ink |
| `p-partial-review-dark-clear`, `-light-clear` | The amber-edged callout "2 empty slots — they score 0 points." in the warning ink |
| `p-locked-dark-clear`, `-light-open` | "Picks Are Locked" with its red edge; in Open the tile and the checkered overlay are gone |
| `p-cancelled-dark-clear`, `-light-open` | "Event Cancelled" with the watermark; in Open the tile and watermark are gone (the lock toast may sit at the top) |
| `p-modal-dark-clear`, `-light-clear` | The Race modal with Race Results selected as a flat glass lens, no red fill; Session Timetable in full-strength muted ink |

- [ ] **Step 4: The signed-in run (sign-in 1 of 2)**

Check the clock first: this sign-in must be at least 15 minutes after 2026-12-11T04:02:56Z, batch 2's last.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b3/si $S/b3-pages.json; kill $APP
date -u +%FT%TZ > $S/b3/si/signed-in-at.txt
```

Expected: one JSON line with `"ok":true`, `"shots":30`, one `perf` entry (`picks`), and `blocked` holding only `WRITE …` entries (check `$S/b3/si/result.json`). If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.
- `reason: "perf budget: picks"`: go on; Step 7 deals with it.
- a `failed` entry naming a click (`sheet` or `event`): the button's name changed, or (for `sheet`) the E2E member's Bahrain lineup is no longer empty. Look at the PNG, fix the regex in `b3-pages.json`, and wait out the 15 minutes before the second run.
- a `failed` entry with `scroll: … did not move the page` (`picks-low`): look at a `picks-*` shot to see whether the page loaded, and carry the page into Step 8.

- [ ] **Step 5: Look at the real pages**

Open these shots. If one shows the sign-in screen, a spinner or a blank page, the run did not reach that page: record it and carry it into Step 8's second run.

| Shot | Must show |
|---|---|
| `picks-*` (all six) | The view switch in v2, with no white wash at its left end; the Bahrain GP header as in `p-open`; Unsubmitted; Class A Teams with empty slots |
| `picks-low-*` (dark Clear, light Open) | The page scrolled: lower groups, Fastest Lap with its purple icon, Lock In Picks; in Open no tiles |
| `sheet-*` (dark Clear, light Clear, light Open) | "Select Class A Team" with the real constructors as glass cards in their colours |
| `weekend-*` (dark Clear, light Clear) | The switch in v2 above the Bahrain hero |
| `event-dark-clear`, `event-light-open` | The timetable modal: Session Timetable selected with the lens, Race Results in full-strength muted ink, no red fill anywhere in the switcher |

- [ ] **Step 6: Contrast on the real pages**

```bash
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b3/si | tee $S/b3/si-contrast.txt | awk '$3 < 4.5'
grep " tab-" $S/b3/si-contrast.txt | sort -k3 -n | head -3
```

Expected as in Step 2. The second command prints the three worst switch readings; record them for the review (decision 2). A real failure is a surface, field or switch-track point under 4.5:1 for muted ink. Look for the same kind of point on another converted page, in `b1/si` or `b2/si`. If the failure is the shared material's (the same values on every v2 page), report it at the review with its figures and do not tune it here. If it is this page's own (an ink or a tint this batch chose), fix it in this batch in the global order and re-check it in the second run.

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 7: The frame-rate budget**

```bash
node -e "const r=require('./.superpowers/glass-v2/b3/si/result.json');for(const p of r.perf)console.log(p.name,p.canvases,p.frames,p.scrolls,p.over50,p.worstMs,p.pass?'PASS':'FAIL')"
```

Expected: one line, `picks`, with `canvases` at least 1, `frames` at least 30, `scrolls` above 0, and `PASS`. The event header is the page's top tile and keeps its lens whatever this says (rollout spec, section 3). A `FAIL` is reported to the user with its figures, not capped.

- [ ] **Step 8: The second run, only if needed (sign-in 2 of 2)**

Run it only if Steps 5–7 changed code or left a page unshot. Wait until 15 minutes have passed since `b3/si/signed-in-at.txt`. Write `.superpowers/glass-v2/b3-pages-2.json` holding only the pages to reshoot (same entries as `b3-pages.json`), and run Step 4's commands with `$S/b3/si2 $S/b3-pages-2.json`. The same stop rules apply. Repeat Steps 5–7 on `b3/si2`.

- [ ] **Step 9: v1 still the same**

```bash
.superpowers/glass-v2/v1-same.sh b3/close
```

Expected: eight `identical` lines.

- [ ] **Step 10: The design note**

In `DESIGN.md`, in `### v2 rollout`, replace

```markdown
applies only its `className`. A page that hosts a view not yet converted passes `glassV2` for its
converted views only (`RacePage`: Weekend and Results, not Picks).
```

with

```markdown
applies only its `className`. A page that hosts a view not yet converted passes `glassV2` for its
converted views only, until the last one converts.
```

Replace

```markdown
  an edge only. Driver result lists keep team colours.
```

with

```markdown
  an edge only. In the pick sheet, `pickOption` lifts the option already in the slot. Driver result
  lists keep team colours.
```

Replace

```markdown
  tint) carries `g-wash`, which Open hides with the surface.
```

with

```markdown
  tint, a locked or cancelled screen's watermark) carries `g-wash`, which Open hides with the surface.
  An alert (a `Banner`, a callout inside a modal) is not a surface: Open keeps it. A segmented choice
  selects with `glass-lens`, in the view switch and the Race modal alike.
```

and replace

```markdown
Converted: Home, Standings, Race (Weekend and Results). Pages without `glassV2` are still v1.
```

with

```markdown
Converted: Home, Standings, Race (Picks, Weekend and Results). Pages without `glassV2` are still v1.
```

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): Race converted whole; pick options, alerts and switches in v2

Refs: [GLASS-21]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 11: Human gate: the user reviews Picks**

Stop. Give the user:
- the worst figures from `b3/after-contrast.txt` and `b3/si-contrast.txt` (and any point read on text);
- the three worst `tab-` readings (the view switch and the modal's tabs);
- the perf line;
- the shot paths for `p-open`, `p-filled`, `p-partial`, `p-review-error` and `picks`, in all six combinations;
- the "Decisions this plan makes" list above;
- and these commands (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh bash -c 'echo "http://localhost:5199/dev-preview.html?picks=submitted&v2"; read -r'
```

The second serves the mock until Enter is pressed, for the states staging cannot show (`?picks=open|submitted|partial|locked|cancelled`, `&fail`, `&theme=light`, `&glass=open`; batch 2's `?race=modal` for the modal's tabs).

Ask them to check Picks on desktop and iPhone in all six combinations (Appearance: Clear · Frosted · Open, dark and light). The checks: the view switch on all three views; the event header bending as they scroll; on desktop, that the form still scrolls inside its panel with the bending header; the option sheet; and switching between Picks, Weekend and Results, with the light field now staying strong. In the preview: Edit Picks, the review, its save error, the usage warning, and the locked and cancelled screens. On Weekend: the timetable modal's two tabs. Ask for "batch 3 is signed off" or what to change. Do not merge, push to `staging`, or start batch 4.

- [ ] **Step 12: Record the outcome**

Update tracker item `[GLASS-21]` (the **🏁 Lights Out League** tracker; its IDs are in `../CLAUDE.md`):
- Commits: the SHAs and subjects of Tasks 2–7.
- Evidence: the test count; the allowlist at 73; the perf line; the contrast worsts for the preview and the real pages, and the `tab-` readings; a summary of the `blocked` list; the user's verdict and anything they asked to change.

Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging. Add a comment to `[GLASS-24]` with the bottom nav's readings: batch 2's `weekend-dark-clear` and `picks-dark-clear` measured 2.0–2.5:1 at the nav's left end, under "Home", where v1's rim gradient washes the bar; probes skip the shell from batch 3 on, and skip the 32px band under the header where its shadow falls.

---

## Next plans

Each is written only after the previous batch is signed off.

- `[GLASS-22]` Batch 4: Profile, League, Auth. It takes over the Team Inspection modal's `ProfilePage` fills and the Hall of Fame page, and `ui/Sheet`'s two allowlist entries (its grab handle and its close button's hover fill), because the League dues sheet (`DuesStatus`) is the last v1 page to open a `Sheet`.
- `[GLASS-23]` Batch 5: Admin. It lifts `EventSelector`'s option rows (seen in the Race modal and the Picks header), converts `SelectorCard` (`PicksForm.tsx`), and models a nested tone tint (the Race cancelled panel's, a nested `Banner`'s, and the lineup review's callouts).
- `[GLASS-24]` Batch 6: Promotion. The shell takes the v2 values, which removes the bottom nav's v1 rim wash (2.0–2.5:1 under "Home"); re-measure the nav, and the band under the header where its shadow falls, with probes that include the shell.
