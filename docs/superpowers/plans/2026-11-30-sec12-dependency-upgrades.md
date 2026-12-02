# [SEC-12] Dependency Upgrades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm audit` reports nothing at high or critical in either package, so the functions audit step in CI can block. The functions package moves to `nodemailer` 10, `firebase-admin` 14 and `firebase-functions` 7. The Gmail transport behind `sendAuthCode` and `sendPasswordResetLink` resolves exactly as it does today. Both Docker base images are pinned by digest, and the firebase deploy archive stops carrying `functions/scripts` and `functions/test`. This also closes the tracker row "Upgrade firebase-admin v12 → v13 and firebase-functions ^6 → ^7".

**Architecture:** Mostly lockfile and manifest work. There is one code change: `firebase-admin` 14 deletes the namespaced API (`require("firebase-admin")` now exports only `initializeApp`/`getApp`/…, with no `firestore()`, `auth()`, `firestore.FieldValue` or `firestore.v1`). So `functions/index.js` moves to the modular entry points (`firebase-admin/app`, `/firestore`, `/auth`). That migration lands first on `firebase-admin` 12, which already ships those entry points, so the refactor and the version bump are proven separately. `functions/index.js` cannot run under `node:test` against real services, and `npm --prefix functions test` never loads it: the suite passes on `firebase-admin` 14 even with `index.js` broken (checked 2026-11-30). The proof is therefore a **load check plus a manifest diff**. `index.js` is required offline, and each export's `__endpoint` (the manifest firebase-tools reads at discovery: memory, timeout, service account, secrets, trigger) is compared byte for byte with the baseline.

**Tech Stack:** Node 22 (`functions/package.json` `engines.node: "22"`), npm 10. Functions: `firebase-functions` 6.6.0 → 7.4.0, `firebase-admin` 12.7.0 → 14.5.1, `nodemailer` 6.10.1 → 10.6.2. Root: Vite 6.4.1 → 6.4.6, with `firebase` 12.x left where it is. Docker `node:22-alpine` / `nginx:alpine` multi-arch index digests.

**Research record (2026-11-30, npm registry and local only):**

| Package | From → To | Why this version |
|---|---|---|
| `vite` (root, dev) | 6.4.1 → `^6.4.6` | The advisories cover `<=6.4.3`. 6.4.6 is the newest 6.x, so Vite 7 is not needed. |
| `@grpc/grpc-js` (root, transitive) | 1.9.15 → 1.14.7 via `overrides` (Task 1b, optional) | Every `@firebase/firestore` release, 4.20.0 included, pins `~1.9.0`, so no `firebase` version clears it. It is used only by Firestore's Node build. The browser entry `dist/index.esm.js` does not reference it, and the root tests don't import firebase. |
| `nodemailer` | 6.10.1 → `^10.6.2` | The advisories cover `<=10.1.3`. The tracker's 7.0.7 is superseded: 7.x–10.1.3 carry 22 advisories. |
| `firebase-admin` | 12.7.0 → `^14.5.1` | The tracker said `^13`, but 13.x still carries 8 moderate advisories (range `10.2.0 - 14.3.0`, through `@google-cloud/firestore` 7 → `google-gax` 4 → `uuid` <11.1.1). 14.4.0+ is clean. Its `engines.node` is `>=22`, which is satisfied. |
| `firebase-functions` | 6.6.0 → `^7.4.0` | **Coupled to the admin bump:** 6.6.0's peer range stops at `firebase-admin ^13.0.0`, while 7.4.0 accepts `^11 \|\| ^12 \|\| ^13 \|\| ^14`. 7.x also moves its `express` dependency 4 → 5, which clears `qs` and `express` moderates. `engines.node` is `>=18`. |

**Breaking changes that touch this repo's code** (each checked against the installed or packed tarball):

| Change | Where it bites | Handled in |
|---|---|---|
| `firebase-admin` 14 removes the namespaced API: `lib/default-namespace.js` and `firebase-namespace-api.js` are gone, and `lib/index.js` exports only app lifecycle and credential helpers | `functions/index.js:12` (`require("firebase-admin")`), `:61`, `:63` (`admin.initializeApp`), `:65` (`admin.firestore()`), `:244`, `:342`, `:345`, `:385`, `:394`, `:477` (`admin.firestore.FieldValue`), `:267`, `:273` (`admin.firestore.Timestamp`), `:360` (`admin.firestore.v1.FirestoreAdminClient`), `:499` (`admin.auth()`). Fails at load: `TypeError: admin.firestore is not a function`. | Task 4a |
| `firebase-functions` 7: `functions.config()` now throws | Not used (no `functions.config` anywhere in `functions/`) | — |
| `firebase-functions` 7: `express` 4 → 5 | Not used directly. `request.rawRequest` (`index.js:256`, `:278`) comes from the Functions Framework, not from this dependency. | — |
| `nodemailer` 7: legacy SES transport removed | Not used (Gmail SMTP only) | — |
| `nodemailer` 8: error code `NoAuth` renamed `ENOAUTH` | Nothing matches on it. `index.js:561` logs `err.code`, so a missing-credential failure will now log `ENOAUTH`. | — |
| `nodemailer` 9: TLS is validated when fetching remote content | Not used (no attachments, `href` or OAuth2 endpoints) | — |
| `nodemailer` 10: TypeScript rewrite with dual ESM/CJS builds, Node `>=20` | `require("nodemailer")` at `index.js:13` resolves `./dist/cjs/nodemailer.js`. `service: "gmail"` (`index.js:407`, `:546`) still resolves to `smtp.gmail.com:465`, `secure: true`, the same as 6.10.1. | Task 3 test |

Not breaking, but checked: neither `firebase-functions` 7 nor `firebase-admin` 14 drops Node 22. `@google-cloud/firestore` 9.4.1 (pulled by admin 14) still has `bulkWriter`, `runTransaction`, `getAll` and `v1.FirestoreAdminClient#exportDocuments`, and `firebase-admin/firestore` re-exports `v1`, `FieldValue`, `Timestamp`, `FieldPath`. The function manifest with everything upgraded is **identical** to today's for both the staging and the portal project, so default regions and options are unchanged. `deploy-targets.js` still pins `us-central1` / `nodejs22`. The `firebase-functions` discovery bin (`lib/bin/firebase-functions.js`) is unchanged.

## Global Constraints

- **Build-only.** No `./deploy-staging.sh` (dry-run included), no `deploy-portal.sh` / `deploy-data-plane.sh` / `deploy-prod-rules.sh`, no `firebase`, no `gcloud`, no Firestore reads or writes against any project. The `GCLOUD_PROJECT=…` in the load checks below is a local environment variable that `index.js` reads to pick its service account and secret names, and it makes no network call.
- **No push, no merge, no rebase.** Commit only on `feat/sec-12-deps`, in the worktree `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-12-deps`. Run git as `git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-12-deps …`, one command per call, if the session did not start in the worktree. Run every other command from the worktree root.
- **Never `npm audit fix --force`.** Every major bump below is named explicitly.
- **No real mail.** The local SMTP check never sends. It opens a connection only when the user sets `SMTP_VERIFY=1` with real credentials, and that is the user's step, not an agent's. Sending a real staging code happens after the staging deploy, by the user (see "After merge").
- **Never write a credential to `functions/.env*`.** firebase-tools injects those files as plaintext config.
- **Commits** are conventional and scoped and end with:
  ```
  Refs: [SEC-12]

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
- Comments only for a non-obvious "why". No speculative abstractions.
- The audit counts below were taken on 2026-11-30. A new advisory published since then changes them. If a count differs, report the new finding by name instead of forcing a fix.

## Known merge notes (for whoever merges, not for the tasks)

- **Land this branch last**, per the epic's Deploy D. It rewrites `functions/package.json`, `functions/package-lock.json`, the root `package.json` / `package-lock.json` and `Dockerfile`, and edits 14 lines of `functions/index.js`.
- **`feat/sec-07-security-headers`** changes `Dockerfile` (around the build step and the nginx stage, not the two `FROM` lines) and root `package.json`. Expect small textual conflicts. Keep both sides.
- **Every functions branch conflicts on `functions/package-lock.json`.** Resolve by taking this branch's `functions/package.json`, then `npm --prefix functions install` to regenerate the lockfile, rather than hand-merging it.
- **Every functions branch still uses the namespaced Admin API**, and it breaks under `firebase-admin` 14. On 2026-11-30, `functions/index.js` has 15 `admin.` lines on `feat/c1-submit-picks`, `feat/sec-02-*` and `feat/sec-03-register-member`, and 14 on `feat/sec-09-audit-rows` (13 here). After merging this branch into `staging` on top of them, re-run Task 4a Step 1's `sed` and its gates on the merged `functions/index.js`. `grep -n "admin\." functions/index.js` must print nothing before `staging` is deployed. A branch that merges after this one must use the modular imports.

## File Structure

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | Vite floor `^6.4.6`. Transitive fixes via `npm audit fix`. Optional `overrides` for `@grpc/grpc-js`. |
| `functions/package.json`, `functions/package-lock.json` | `nodemailer ^10.6.2`, `firebase-admin ^14.5.1`, `firebase-functions ^7.4.0`, transitive fixes. |
| `functions/index.js` | Namespaced Admin API → modular imports. No behaviour change. |
| `functions/test/email-transport.test.js` (new) | Pins what `service: "gmail"` resolves to. |
| `functions/scripts/smtp-verify.js` (new) | Opt-in `transporter.verify()` with no send, for the user. |
| `Dockerfile` | Lines 1 and 16 pinned by digest. |
| `firebase.json` | `functions[0].ignore` gains `scripts` and `test`. |

---

### Task 0: Baseline (no commit)

**Files:** none changed.

- [ ] **Step 1: Install exactly the locked trees**

Run: `npm ci && npm --prefix functions ci`
Expected: `added 176 packages` (root) and `added 242 packages` (functions). The `uuid@10.0.0` deprecation warning is expected.

- [ ] **Step 2: Suites, typecheck, build**

Run: `npm run lint`
Expected: exit 0, no output after `> tsc --noEmit`.
Run: `npm test`
Expected: `# tests 14`, `# pass 14`, `# fail 0`.
Run: `npm --prefix functions test`
Expected: `# tests 131`, `# pass 131`, `# fail 0`.
Run: `npm run build -- --mode staging`
Expected: ends `✓ built in …`. The chunk-size warning is pre-existing.

- [ ] **Step 3: Audit baselines**

Run: `npm audit --audit-level=high; echo "exit $?"`
Expected: `12 vulnerabilities (1 low, 2 moderate, 7 high, 2 critical)`, `exit 1`. The critical ones are `protobufjs`, `websocket-driver`. The high ones are `vite`, `@grpc/grpc-js`, `postcss`, `nanoid`, `picomatch`, `browserslist`, `source-map-js`.
Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: `15 vulnerabilities (1 low, 9 moderate, 4 high, 1 critical)`, `exit 1`. The critical one is `proxy-addr`. The high ones are `nodemailer`, `node-forge`, `body-parser`, `@grpc/grpc-js`.

- [ ] **Step 4: Capture the function manifests**

Every later functions task diffs against these files.

```bash
GCLOUD_PROJECT=formula-fantasy-staging node -e 'const m=require("./functions/index.js");const o={};for(const k of Object.keys(m).sort())o[k]=m[k].__endpoint;console.log(JSON.stringify(o,null,1))' > "${TMPDIR:-/tmp}/sec12-ep-staging-before.json"
```
```bash
GCLOUD_PROJECT=lights-out-league-prod node -e 'const m=require("./functions/index.js");const o={};for(const k of Object.keys(m).sort())o[k]=m[k].__endpoint;console.log(JSON.stringify(o,null,1))' > "${TMPDIR:-/tmp}/sec12-ep-portal-before.json"
```
Run: `D="${TMPDIR:-/tmp}" node -e 'for(const f of ["staging","portal"])console.log(f,Object.keys(require(process.env.D+"/sec12-ep-"+f+"-before.json")).length)'`
Expected: `staging 12` and `portal 12`.

---

### Task 1: Root transitive fixes and Vite within major 6

**Files:**
- Modify: `package.json` (one line), `package-lock.json`

- [ ] **Step 1: Non-breaking fixes**

Run: `npm audit fix`
Expected: ends with `4 high severity vulnerabilities` and the `npm audit fix --force` hint. **Do not take the hint.** `package.json` is unchanged at this point.

- [ ] **Step 2: Raise the Vite floor past the advisory**

`npm audit fix` already resolves `vite` 6.4.6. The floor makes sure no reinstall can go back to a vulnerable 6.x.

Run: `npm install -D vite@^6.4.6`
Run: `git diff package.json`
Expected: exactly one line changed, `"vite": "^6.2.0"` → `"vite": "^6.4.6"`.
Run: `node -p 'const p=require("./package-lock.json").packages;["vite","protobufjs","websocket-driver","postcss","nanoid","picomatch","browserslist","source-map-js","@grpc/grpc-js","firebase"].map(n=>n+" "+p["node_modules/"+n].version).join("\n")'`
Expected: `vite 6.4.6`, `protobufjs 7.6.6`, `websocket-driver 0.8.2`, `postcss 8.5.34`, `nanoid 3.3.20`, `picomatch 4.0.7`, `browserslist 4.29.6`, `source-map-js 1.3.0`, `@grpc/grpc-js 1.9.16`, `firebase 12.10.0` (unchanged).

- [ ] **Step 3: Verify**

Run: `npm run lint && npm test && npm run build -- --mode staging`
Expected: exit 0, `# pass 14`, `✓ built in …`.
Run: `npm audit --audit-level=high; echo "exit $?"`
Expected: `4 high severity vulnerabilities`, `exit 1`. These are `@grpc/grpc-js <=1.13.5` and the three packages that report it (`@firebase/firestore`, `@firebase/firestore-compat`, `firebase`). No `firebase` release fixes it (see the research record). Task 1b clears it, or it stays as an accepted finding.
Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: unchanged from Task 0 (`15 vulnerabilities`, `exit 1`).

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
```
```bash
git commit -m "chore(deps): clear the root transitive advisories and move Vite to 6.4.6" -m "npm audit fix (no --force) lifts protobufjs, websocket-driver, postcss, nanoid, picomatch, browserslist and source-map-js. The vite floor goes to ^6.4.6, past the dev-server advisories (<=6.4.3), without leaving major 6. @grpc/grpc-js stays at 1.9.x: every @firebase/firestore release pins ~1.9.0." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1b (optional, needs the user's yes): Override `@grpc/grpc-js` in the root tree

Without this, the root audit never reaches zero at high, so the app audit step in CI stays report-only. The override touches only Firestore's Node build: Vite bundles the browser entry, which never imports grpc. If the user declines, skip to Task 2 and record the 4 highs as accepted.

**Files:**
- Modify: `package.json`, `package-lock.json`

- [ ] **Step 1: Add the override**

Add a top-level block to `package.json`, after `devDependencies`:

```json
  "overrides": {
    "@grpc/grpc-js": "^1.14.7"
  }
```

Run: `npm install`
Run: `node -p 'require("./package-lock.json").packages["node_modules/@grpc/grpc-js"].version'`
Expected: `1.14.7`.

- [ ] **Step 2: Verify**

Run: `npm run lint && npm test && npm run build -- --mode staging`
Expected: exit 0, `# pass 14`, `✓ built in …`.
Run: `grep -rl "grpc" dist/assets || echo "no grpc in the bundle"`
Expected: `no grpc in the bundle`.
Run: `npm audit --audit-level=high; echo "exit $?"`
Expected: `found 0 vulnerabilities`, `exit 0`.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
```
```bash
git commit -m "chore(deps): override @grpc/grpc-js to 1.14.7 in the app tree" -m "@firebase/firestore pins ~1.9.0 in every release, which keeps three high advisories open. Only its Node build loads grpc-js; the browser bundle Vite ships never imports it." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Functions transitive fixes

**Files:**
- Modify: `functions/package-lock.json`

- [ ] **Step 1: Non-breaking fixes**

Run: `npm --prefix functions audit fix`
Expected: ends with the `npm audit fix --force` hint. **Do not take it.**
Run: `git diff --stat functions/package.json`
Expected: no output (the manifest is unchanged).
Run: `node -p 'const p=require("./functions/package-lock.json").packages;["proxy-addr","body-parser","node-forge","@grpc/grpc-js","qs","fast-xml-parser"].map(n=>n+" "+p["node_modules/"+n].version).join("\n")'`
Expected: `proxy-addr 2.0.8`, `body-parser 1.20.9`, `node-forge 1.4.4`, `@grpc/grpc-js 1.14.7`, `qs 6.15.4`, `fast-xml-parser 5.12.1`.

- [ ] **Step 2: Verify**

Run: `npm --prefix functions test`
Expected: `# pass 131`, `# fail 0`.
Run: the two manifest commands from Task 0 Step 4, writing `…-after.json` instead of `…-before.json`, then:
```bash
diff "${TMPDIR:-/tmp}/sec12-ep-staging-before.json" "${TMPDIR:-/tmp}/sec12-ep-staging-after.json" && diff "${TMPDIR:-/tmp}/sec12-ep-portal-before.json" "${TMPDIR:-/tmp}/sec12-ep-portal-after.json" && echo IDENTICAL
```
Expected: `IDENTICAL`.
Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: `11 vulnerabilities (10 moderate, 1 high)`, `exit 1`. The high one is `nodemailer` (Task 3). The moderates are the `firebase-admin` 12 / `express` 4 chains (Task 4).

- [ ] **Step 3: Commit**

```bash
git add functions/package-lock.json
```
```bash
git commit -m "chore(functions): clear the transitive advisories that need no major bump" -m "npm audit fix (no --force) lifts proxy-addr (critical), body-parser, node-forge, @grpc/grpc-js, qs and fast-xml-parser within their current ranges." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: nodemailer 6 → 10

**Files:**
- Create: `functions/test/email-transport.test.js`
- Create: `functions/scripts/smtp-verify.js`
- Modify: `functions/package.json`, `functions/package-lock.json`

- [ ] **Step 1: Pin today's transport behaviour in a test**

`functions/test/email-transport.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

// sendAuthCode and sendPasswordResetLink build exactly this transport (functions/index.js). A
// nodemailer upgrade must keep `service: "gmail"` resolving to implicit TLS on 465 ([SEC-12]).
// Constructing a transport opens no connection.
test('the gmail service resolves to smtp.gmail.com over implicit TLS', () => {
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: 'bot@example.com', pass: 'unused' } });
  const { host, port, secure } = transporter.transporter.options;
  assert.deepEqual({ host, port, secure }, { host: 'smtp.gmail.com', port: 465, secure: true });
  assert.equal(typeof transporter.verify, 'function');
  transporter.close();
});
```

Run: `node --test functions/test/email-transport.test.js`
Expected: PASS, 1 test, on 6.10.1. The test pins current behaviour, so it passes before the bump and must still pass after it.

- [ ] **Step 2: The opt-in SMTP login check (never sends)**

`functions/scripts/smtp-verify.js`:

```js
/**
 * Logs in to Gmail SMTP with the transport sendAuthCode and sendPasswordResetLink build, and
 * sends nothing. It opens a connection only when SMTP_VERIFY=1, so an accidental run is inert.
 *
 *   SMTP_VERIFY=1 EMAIL_USER=... EMAIL_PASS=... node functions/scripts/smtp-verify.js
 */
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});
const { host, port, secure } = transporter.transporter.options;
console.log(`nodemailer ${require('nodemailer/package.json').version}: ${host}:${port} secure=${secure}`);

if (process.env.SMTP_VERIFY !== '1') {
  console.log('SMTP_VERIFY is not 1: no connection opened.');
  process.exit(0);
}
if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
  console.error('EMAIL_USER and EMAIL_PASS must both be set.');
  process.exit(1);
}
transporter.verify().then(
  () => { console.log('verify(): Gmail accepted the login. No mail was sent.'); transporter.close(); },
  (err) => { console.error(`verify() failed: ${err.code || ''} ${err.message}`); process.exit(1); },
);
```

Run: `node functions/scripts/smtp-verify.js`
Expected, on 6.10.1:
```
nodemailer 6.10.1: smtp.gmail.com:465 secure=true
SMTP_VERIFY is not 1: no connection opened.
```

- [ ] **Step 3: Bump**

Run: `npm --prefix functions install nodemailer@^10.6.2`
Run: `git diff functions/package.json`
Expected: one line, `"nodemailer": "^6.9.13"` → `"nodemailer": "^10.6.2"`.
Run: `node -p 'require("./functions/node_modules/nodemailer/package.json").version'`
Expected: `10.6.2`.

- [ ] **Step 4: Verify**

Run: `node --test functions/test/email-transport.test.js`
Expected: PASS, 1 test.
Run: `node functions/scripts/smtp-verify.js`
Expected: `nodemailer 10.6.2: smtp.gmail.com:465 secure=true`, then `SMTP_VERIFY is not 1: no connection opened.`
Run: `npm --prefix functions test`
Expected: `# tests 132`, `# pass 132`, `# fail 0`.
Run: the Task 2 Step 2 manifest diff (regenerate the `…-after.json` files first).
Expected: `IDENTICAL`.
Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: `10 moderate severity vulnerabilities`, `exit 0`.

- [ ] **Step 5 (user only, optional): A real login, still no send**

For the user, at their own terminal. Export the staging Gmail address and app password from wherever they keep them. Never put them in a file under `functions/`.

```bash
SMTP_VERIFY=1 EMAIL_USER="$EMAIL_USER" EMAIL_PASS="$EMAIL_PASS" node functions/scripts/smtp-verify.js
```
Expected: `verify(): Gmail accepted the login. No mail was sent.` An agent does not run this step.

- [ ] **Step 6: Commit**

```bash
git add functions/package.json functions/package-lock.json functions/test/email-transport.test.js functions/scripts/smtp-verify.js
```
```bash
git commit -m "chore(functions): move nodemailer to 10.6.2" -m "6.10.1 is inside 22 advisories (<=10.1.3), including the address-parsing and SMTP command-injection fixes. Nothing this repo uses broke across 7-10: no SES transport, no NoAuth matching, no remote-content fetches, and the CommonJS entry stays. The new test pins what service: 'gmail' resolves to; smtp-verify.js logs in without sending, only when SMTP_VERIFY=1." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4a: Modular Admin SDK imports (still on firebase-admin 12)

**Files:**
- Modify: `functions/index.js`

- [ ] **Step 1: Rewrite the namespaced calls**

| Before | After |
|---|---|
| `const admin = require("firebase-admin");` (line 12) | `const { initializeApp } = require("firebase-admin/app");`<br>`const { getFirestore, FieldValue, Timestamp, v1: firestoreAdminV1 } = require("firebase-admin/firestore");`<br>`const { getAuth } = require("firebase-admin/auth");` |
| `admin.initializeApp(` | `initializeApp(` |
| `admin.firestore()` | `getFirestore()` |
| `{ seasonId, FieldValue: admin.firestore.FieldValue }` | `{ seasonId, FieldValue }` |
| `admin.firestore.FieldValue` | `FieldValue` |
| `admin.firestore.Timestamp` | `Timestamp` |
| `new admin.firestore.v1.FirestoreAdminClient()` | `new firestoreAdminV1.FirestoreAdminClient()` |
| `admin.auth()` | `getAuth()` |

The same table as one re-runnable command (BSD `sed`, as on this Mac). Use it again after merges, per the merge notes:

```bash
sed -i '' \
  -e 's|^const admin = require("firebase-admin");|const { initializeApp } = require("firebase-admin/app");\
const { getFirestore, FieldValue, Timestamp, v1: firestoreAdminV1 } = require("firebase-admin/firestore");\
const { getAuth } = require("firebase-admin/auth");|' \
  -e 's|admin\.initializeApp(|initializeApp(|g' \
  -e 's|admin\.firestore()|getFirestore()|g' \
  -e 's|FieldValue: admin\.firestore\.FieldValue|FieldValue|g' \
  -e 's|admin\.firestore\.FieldValue|FieldValue|g' \
  -e 's|admin\.firestore\.Timestamp|Timestamp|g' \
  -e 's|new admin\.firestore\.v1\.FirestoreAdminClient()|new firestoreAdminV1.FirestoreAdminClient()|g' \
  -e 's|admin\.auth()|getAuth()|g' \
  functions/index.js
```

- [ ] **Step 2: Gates**

Run: `grep -n "admin\." functions/index.js`
Expected: no output.
Run: `grep -n "require(\"firebase-admin" functions/index.js`
Expected: three lines (`/app`, `/firestore`, `/auth`), with no bare `require("firebase-admin")`.
Run: `git diff --stat functions/index.js`
Expected: `1 file changed, 16 insertions(+), 14 deletions(-)` (13 call sites plus the require, which becomes 3 lines).
Run: `GCLOUD_PROJECT=formula-fantasy-staging node -e 'console.log(Object.keys(require("./functions/index.js")).length)'`
Expected: `12`.
Run: the Task 2 Step 2 manifest diff (regenerate the `…-after.json` files first).
Expected: `IDENTICAL`.
Run: `npm --prefix functions test`
Expected: `# pass 132`, `# fail 0`.

- [ ] **Step 3: Commit**

```bash
git add functions/index.js
```
```bash
git commit -m "refactor(functions): use the modular firebase-admin entry points" -m "firebase-admin 14 deletes the namespaced API (admin.firestore(), admin.auth(), admin.firestore.FieldValue/Timestamp/v1). The modular imports exist on 12 already, so this lands before the bump and is checked on its own: index.js loads, and every function's discovery manifest is byte-identical." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4b: firebase-admin 14 and firebase-functions 7 together

They move in one install: `firebase-functions` 6.6.0's peer range stops at `firebase-admin ^13`.

**Files:**
- Modify: `functions/package.json`, `functions/package-lock.json`

- [ ] **Step 1: Bump**

Run: `npm --prefix functions install firebase-admin@^14.5.1 firebase-functions@^7.4.0`
Expected: no `ERESOLVE`.
Run: `git diff functions/package.json`
Expected: exactly `"firebase-admin": "^12.0.0"` → `"^14.5.1"` and `"firebase-functions": "^6.0.0"` → `"^7.4.0"`. `engines.node` stays `"22"`.
Run: `node -p 'const p=require("./functions/package-lock.json").packages;["firebase-admin","firebase-functions","nodemailer","@google-cloud/firestore","express","@grpc/grpc-js"].map(n=>n+" "+p["node_modules/"+n].version).join("\n")'`
Expected: `firebase-admin 14.5.1`, `firebase-functions 7.4.0`, `nodemailer 10.6.2`, `@google-cloud/firestore 9.4.1`, `express 5.3.0`, `@grpc/grpc-js 1.14.7`.

- [ ] **Step 2: Verify**

Run: `npm --prefix functions test`
Expected: `# tests 132`, `# pass 132`, `# fail 0`.
Run: `GCLOUD_PROJECT=formula-fantasy-staging node -e 'const m=require("./functions/index.js");console.log(Object.keys(m).length, typeof require("./functions/node_modules/firebase-functions").logger.info)'`
Expected: `12 function`.
Run: the Task 2 Step 2 manifest diff (regenerate the `…-after.json` files first).
Expected: `IDENTICAL` for staging and portal. Confirmed on 2026-11-30 with the full upgrade applied to a scratch copy.
Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: `found 0 vulnerabilities`, `exit 0`.
Run: `npm run lint && npm test`
Expected: exit 0, `# pass 14`. These are unaffected but cheap to confirm.

- [ ] **Step 3: Commit**

```bash
git add functions/package.json functions/package-lock.json
```
```bash
git commit -m "chore(functions): move to firebase-admin 14.5.1 and firebase-functions 7.4.0" -m "firebase-admin 13 still carries the uuid/google-gax moderates (range 10.2.0-14.3.0); 14.4.0+ is the first clean line and needs Node >=22, which engines already pins. firebase-functions 6.6.0 caps its admin peer at ^13, so both move together; 7.x also brings express 5, which clears qs. functions.config(), removed in v7, is not used. The discovery manifest of every function is unchanged." -m "Closes the 'Upgrade firebase-admin v12 -> v13 and firebase-functions ^6 -> ^7' row." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Pin the Docker base images by digest

**Files:**
- Modify: `Dockerfile:1`, `Dockerfile:16`

- [ ] **Step 1: Resolve the current digests (metadata only, no pull)**

```bash
docker buildx imagetools inspect docker.io/library/node:22-alpine | grep -m1 '^Digest'
```
```bash
docker buildx imagetools inspect docker.io/library/nginx:alpine | grep -m1 '^Digest'
```
Expected as of 2026-11-30:
- `node:22-alpine` → `sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a` (Node 22.23.5 on Alpine 3.24, also tagged `22.23.5-alpine3.24`)
- `nginx:alpine` → `sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae` (nginx 1.31.10, also tagged `1.31.10-alpine`)

If either digest differs, the tag has moved since. Use the new digest and look up its version with `docker buildx imagetools inspect <image> --format '{{json .Image}}'` (the `NODE_VERSION` / `NGINX_VERSION` env). These are multi-arch **index** digests, so Cloud Build (amd64) and an Apple-silicon build both resolve the right platform.

- [ ] **Step 2: Pin**

Line 1:
```dockerfile
FROM node:22.23.5-alpine3.24@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
```
Line 16:
```dockerfile
FROM nginx:1.31.10-alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae
```
With both a tag and a digest present, Docker uses the digest. The tag is there so a reader can see the version. To refresh later, re-run Step 1 and replace both parts.

Run: `grep -n '^FROM' Dockerfile`
Expected: the two lines above, at 1 and 16.

- [ ] **Step 3: Local image build (only if Docker is running; it pulls about 60 MB once)**

```bash
docker build --build-arg BUILD_MODE=staging -t lol-sec12-check .
```
Expected: both `FROM` steps resolve `@sha256:…` and the build ends `naming to docker.io/library/lol-sec12-check`.
```bash
docker run --rm lol-sec12-check nginx -t
```
Expected: `nginx: configuration file /etc/nginx/nginx.conf test is successful`.
```bash
docker image rm lol-sec12-check
```
If Docker is not running, skip this step and say so in the report. The next staging deploy's Cloud Build runs this Dockerfile.

- [ ] **Step 4: Commit**

```bash
git add Dockerfile
```
```bash
git commit -m "build(docker): pin the node and nginx base images by digest" -m "node:22-alpine and nginx:alpine were pulled by moving tag, so two builds of one commit could ship different bases. Each FROM now names the version tag and its multi-arch index digest; refresh with docker buildx imagetools inspect." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6 (optional): Keep seed scripts and tests out of the firebase deploy archive

`firebase deploy` (staging, and the data plane's two triggers) uploads `functions/` minus `ignore`. Nothing at runtime requires `functions/scripts/` or `functions/test/`. Both deploy scripts run the functions tests on a local checkout *before* deploying, so ignoring them only changes what gets uploaded. `seed-season.js` and the other seeders still run locally as before.

**Files:**
- Modify: `firebase.json`

- [ ] **Step 1: Add the entries**

```json
      "ignore": [
        "node_modules",
        ".git",
        "firebase-debug.log",
        "firebase-debug.*.log",
        "scripts",
        "test"
      ]
```

- [ ] **Step 2: Verify**

Run: `node -p 'require("./firebase.json").functions[0].ignore.join(",")'`
Expected: `node_modules,.git,firebase-debug.log,firebase-debug.*.log,scripts,test`.
Run: `grep -rnE "require\(['\"]\.\.?/(scripts|test)" functions --include='*.js' --exclude-dir=node_modules --exclude-dir=test --exclude-dir=scripts`
Expected: no output (no runtime module reaches into either directory).
Run: `npm --prefix functions test`
Expected: `# pass 132`.

This cannot be proven without firebase-tools. The next staging deploy's `functions: packaged … (N KB)` line should shrink by roughly the 168 KB of `scripts/` + `test/`. The portal is unaffected: `deploy-portal.sh` builds from `git archive … functions`, which ignores `firebase.json`. Trimming the portal archive is a separate change and is not in scope here.

- [ ] **Step 3: Commit**

```bash
git add firebase.json
```
```bash
git commit -m "chore(firebase): leave functions/scripts and functions/test out of the deploy archive" -m "No runtime module requires either directory; the deploy scripts run the tests from the local checkout before uploading. Seeders keep running locally." -m "Refs: [SEC-12]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Whole-branch verification

**Files:** none changed unless a check fails.

- [ ] **Step 1: Every suite, the typecheck and the build**

Run: `npm ci && npm --prefix functions ci`
Expected: clean installs from the committed lockfiles.
Run: `npm run lint && npm test && npm --prefix functions test && npm run build -- --mode staging`
Expected: exit 0, `# pass 14`, `# pass 132`, `✓ built in …`.

- [ ] **Step 2: Audits**

Run: `npm --prefix functions audit --audit-level=high; echo "exit $?"`
Expected: `found 0 vulnerabilities`, `exit 0`.
Run: `npm audit --audit-level=high; echo "exit $?"`
Expected: `found 0 vulnerabilities`, `exit 0` with Task 1b. Without it: `4 high severity vulnerabilities`, `exit 1`, all of them the `@grpc/grpc-js` chain.

- [ ] **Step 3: Manifest and load gates, one last time**

Run: `grep -n "admin\." functions/index.js`
Expected: no output.
Run: the Task 2 Step 2 manifest diff (regenerate the `…-after.json` files first).
Expected: `IDENTICAL`.

- [ ] **Step 4: Trailers and scope**

Run: `git log --format='%h %s%n%b' 212454d..HEAD | grep -c "Refs: \[SEC-12\]"`
Expected: `7` (8 with Task 1b, 6 without Task 6).
Run: `git diff --stat 212454d..HEAD`
Expected: only `package.json`, `package-lock.json`, `functions/package.json`, `functions/package-lock.json`, `functions/index.js`, `functions/test/email-transport.test.js`, `functions/scripts/smtp-verify.js`, `Dockerfile`, `firebase.json`, and this plan.

- [ ] **Step 5: Report.** List the commits, test counts and final audit lines, plus anything a reviewer must know before staging: the merge notes at the top, whether Task 1b and Task 6 were taken, whether the Docker build ran, and the user steps below.

---

## After merge (the user, not an agent)

1. **Staging deploy.** This happens after the branch lands last on `staging` and the Task 4a gate has been re-run on the merged `functions/index.js`. Run `./deploy-staging.sh`. Its post-deploy checks still confirm that the email secrets attached and that no function is serving a stale build.
2. **Real mail on staging.** Starting sign-up on the staging site makes `sendAuthCode` send a code to the E2E bot address. Confirm it arrives and that the sender is `"Lights Out League"`. Then run **Forgot password** for the bot's account (`sendPasswordResetLink`) and confirm the reset mail arrives. Either failure shows in the function logs as `STEP 2 FAILED - Nodemailer SMTP` or as an `HttpsError`. Under nodemailer 8+, a missing credential logs `code: 'ENOAUTH'` rather than `NoAuth`.
3. **Production** reaches the data plane through `deploy-data-plane.sh` and the portal through `deploy-portal.sh`, in a normal release. Both run `npm ci` and the tests from `prod`, so nothing here changes their procedure. `formula-fantasy-1` still reads `EMAIL_USER` / `EMAIL_PASS` from its environment through the same transport.
4. **[SEC-17]:** once this is on `staging`, make the functions audit blocking. In `.github/workflows/ci.yml` (on `feat/sec-17-ci`), delete `continue-on-error: true` from the step `Audit functions dependencies (report-only)` and drop `(report-only)` from its name. If Task 1b was taken, the app audit step (`Audit app dependencies (report-only)`) can be made blocking the same way.
5. **Tracker:** close `[SEC-12]` and the "Upgrade firebase-admin v12 → v13 and firebase-functions ^6 → ^7" row, recording the shipped versions (admin 14.5.1, not 13) and the SHAs.
