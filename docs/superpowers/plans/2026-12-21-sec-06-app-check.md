# [SEC-06] App Check on staging — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staging's web client sends reCAPTCHA Enterprise App Check tokens, every callable on `formula-fantasy-staging` refuses a request without one, and the two mail-sending callables refuse a reused token.

**Architecture:** A project-keyed table in `functions/app-check.js` (same shape as `functions/cors-origins.js`) drives `enforceAppCheck` through `setGlobalOptions` and `consumeAppCheckToken` on two callables. The client initialises App Check only when `VITE_APPCHECK_SITE_KEY` is set (staging only); the CSP gains placeholders the `Dockerfile` fills only for that build. The probe and lol-plugins' staging check learn the new answers. Firestore enforcement is a console switch a week after the release.

**Tech Stack:** React 19 + Vite 6, `@firebase/app-check` 0.11.x, firebase-functions 7.4.0, firebase-admin 14.6.0, Node 22 `node:test`, nginx CSP.

**Spec:** `docs/superpowers/specs/2026-12-21-sec-06-app-check-design.md`

## Global Constraints

- Staging only. `lights-out-league-prod` and `formula-fantasy-1` resolve to `enforce: false`, `consumeMailTokens: false`. Production behaviour must not change.
- Provider: `ReCaptchaEnterpriseProvider`. Never `ReCaptchaV3Provider`.
- Replay protection on `sendAuthCode` and `sendPasswordResetLink` only.
- No debug-token value in any repository, handoff, worklog, tracker row or commit message. The site key is public and goes in the versioned `.env.staging`.
- Read Vite env variables by name; never pass `import.meta.env` whole.
- An unlisted project throws at load (same as `cors-origins.js`).
- Work on `feat/sec-06-app-check`, cut from `docs/sec-06-app-check-spec` (which is `staging` plus the spec and this plan). Never commit on `staging` or `prod`.
- Commit messages: conventional and scoped, ending with `Refs: [SEC-06]` (plus `[SEC-13]` where noted) and the `Co-Authored-By` line.
- Out of this plan: the E2E harness (`feat/e2e-harness`, unmerged) sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN` through Playwright's `addInitScript` with its own token. That change lands on the harness branch when it next runs against staging, under [E2E-00].
- Every agent stop for the user (console, gates, pushes to `staging`, deploys) is a stop: hand over the command, do not run it.

## Preconditions (the user; before Task 4 and before the release)

- [ ] **[you]** Enable the reCAPTCHA Enterprise API on `formula-fantasy-staging`.
- [ ] **[you]** Runbook 7a: register the staging web app with reCAPTCHA Enterprise; site key domains `f1.staging.carolinaminted.net` and `localhost`.
- [ ] **[you]** Create four debug tokens (local dev, probe, E2E harness, pen tester). Put the local-dev one in `.env.staging.local` as `VITE_APPCHECK_DEBUG_TOKEN=` and the probe one in `.env.probe.local` as `PROBE_APPCHECK_DEBUG_TOKEN=`.
- [ ] **[you]** Grant the functions' runtime account the App Check Token Verifier role. Replay protection (`consumeAppCheckToken`) verifies each token as the runtime identity, so without the role every `sendAuthCode` and `sendPasswordResetLink` call answers 401 once enforcement is on. Run the check first; run the grant only if `roles/firebaseappcheck.tokenVerifier` is not listed. Both as an account that can edit staging IAM; log them in the worklog's console table (`../worklog/pen-test-readiness.md`).

```bash
gcloud projects get-iam-policy formula-fantasy-staging --flatten='bindings[].members' --filter='bindings.members:serviceAccount:lol-functions-runtime@formula-fantasy-staging.iam.gserviceaccount.com' --format='value(bindings.role)'
gcloud projects add-iam-policy-binding formula-fantasy-staging --member='serviceAccount:lol-functions-runtime@formula-fantasy-staging.iam.gserviceaccount.com' --role='roles/firebaseappcheck.tokenVerifier' --condition=None
```

- [ ] **[you]** Tell the agent the site key (public).

Tasks 1–3 and 5 do not need these; Task 4's site-key step and the release do.

## File map

| File | Change | Responsibility |
|---|---|---|
| `functions/runtime-service-account.js` | modify | adds `resolveServingProjectId` (deploy project, else `FIREBASE_PROJECT_ID`) |
| `functions/cors-origins.js` | modify | uses `resolveServingProjectId` |
| `functions/app-check.js` | create | per-project App Check settings; `refuseConsumedToken` |
| `functions/index.js` | modify | global `enforceAppCheck`; consume + refuse on the two mail callables |
| `functions/test/app-check.test.js` | create | table, refusal, and `index.js` wiring |
| `services/appCheck.ts` | create | `resolveAppCheckSettings`, `withAppCheckOptions` (no Firebase imports, so it is testable) |
| `services/appCheck.test.ts` | create | unit tests for the above |
| `services/firebase.ts` | modify | `initializeAppCheck` when a site key is set |
| `services/callableService.ts` | modify | `getCallable` passes options through `withAppCheckOptions` |
| `vite-env.d.ts` | modify | the two new env variables |
| `package.json` | modify | `@firebase/app-check` dependency |
| `nginx-security-headers.conf` | modify | three `APPCHECK_*` placeholders and `frame-src` |
| `Dockerfile` | modify | fills them when the build env sets the site key |
| `.env.staging` | modify | `VITE_APPCHECK_SITE_KEY` |
| `scripts/security-probe.mjs` | modify | limited-use tokens, pending tags, P-44, P-45 |
| lol-plugins `plugins/lol-agents/scripts/staging-checks.mjs` and its fixture and test | modify | `callables` expects 401 |
| lol-docs `documentation/pen-test-console-runbook.md`, `pen-test-scope-and-rules-of-engagement.md` | modify | Enterprise-only 7a, four tokens, tester token |

---

### Task 1: Functions — App Check settings by project

**Files:**
- Modify: `functions/runtime-service-account.js`
- Modify: `functions/cors-origins.js`
- Create: `functions/app-check.js`
- Create: `functions/test/app-check.test.js`

**Interfaces:**
- Produces: `resolveServingProjectId(environment = process.env): string` in `runtime-service-account.js`.
- Produces: `APP_CHECK_BY_PROJECT: Map<string, {enforce: boolean, consumeMailTokens: boolean}>`, `resolveAppCheck(environment = process.env): {enforce, consumeMailTokens}`, `refuseConsumedToken(request): void` in `app-check.js`.

- [ ] **Step 1: Cut the branch**

```bash
git checkout -b feat/sec-06-app-check docs/sec-06-app-check-spec
```

- [ ] **Step 2: Write the failing tests** — `functions/test/app-check.test.js`

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { HttpsError } = require('firebase-functions/v2/https');
const { APP_CHECK_BY_PROJECT, resolveAppCheck, refuseConsumedToken } = require('../app-check');

test('staging enforces App Check and consumes the mail callables\' tokens', () => {
  assert.deepEqual(resolveAppCheck({ GCLOUD_PROJECT: 'formula-fantasy-staging' }), { enforce: true, consumeMailTokens: true });
});

test('production projects are unchanged', () => {
  for (const projectId of ['lights-out-league-prod', 'formula-fantasy-1']) {
    assert.deepEqual(resolveAppCheck({ GCLOUD_PROJECT: projectId }), { enforce: false, consumeMailTokens: false }, projectId);
  }
});

test('the portal, which gcloud gives no GCLOUD_PROJECT, resolves through its data target', () => {
  assert.deepEqual(resolveAppCheck({ APP_ENV: 'production', FIREBASE_PROJECT_ID: 'formula-fantasy-1' }), { enforce: false, consumeMailTokens: false });
});

test('an unlisted project fails at load', () => {
  assert.throws(() => resolveAppCheck({ GCLOUD_PROJECT: 'some-other-project' }), /some-other-project/);
  assert.throws(() => resolveAppCheck({}), /No App Check settings/);
});

test('every project consumes mail tokens only where it enforces', () => {
  for (const [projectId, settings] of APP_CHECK_BY_PROJECT) {
    assert.ok(!settings.consumeMailTokens || settings.enforce, projectId);
  }
});

test('a token already consumed is refused as unauthenticated', () => {
  assert.throws(
    () => refuseConsumedToken({ app: { alreadyConsumed: true } }),
    (error) => error instanceof HttpsError && error.code === 'unauthenticated',
  );
});

test('a fresh token, or a callable that does not consume, passes', () => {
  refuseConsumedToken({ app: { alreadyConsumed: false } });
  refuseConsumedToken({ app: { appId: 'x' } });
  refuseConsumedToken({});
});
```

- [ ] **Step 3: Run and see it fail**

Run: `npm --prefix functions test`
Expected: FAIL, `Cannot find module '../app-check'`.

- [ ] **Step 4: Add `resolveServingProjectId`** to `functions/runtime-service-account.js`, after `resolveDeployProjectId`, and export it:

```js
/**
 * The project whose callables these are. A Firebase deploy names it (resolveDeployProjectId); the
 * portal is deployed with gcloud, which sets no GCLOUD_PROJECT, so there it is the data target
 * deploy-portal.sh passes as FIREBASE_PROJECT_ID.
 */
const resolveServingProjectId = (environment = process.env) =>
  resolveDeployProjectId(environment) || environment.FIREBASE_PROJECT_ID?.trim() || '';
```

```js
module.exports = {
  SERVICE_ACCOUNT_BY_PROJECT,
  VALID_SERVICE_ACCOUNT,
  resolveDeployProjectId,
  resolveRuntimeServiceAccount,
  resolveServingProjectId,
};
```

- [ ] **Step 5: Use it in `functions/cors-origins.js`.** Replace the import line and the `projectId` line, and drop the now-duplicated first paragraph of the `resolveCorsOrigins` comment:

```js
const { resolveServingProjectId } = require('./runtime-service-account');
```

```js
/**
 * An unlisted project throws rather than resolving to an empty list: the SDK reads an empty list
 * as "CORS off", which would break the app in the browser with nothing in the deploy to say why.
 */
const resolveCorsOrigins = (environment = process.env) => {
  const projectId = resolveServingProjectId(environment);
```

- [ ] **Step 6: Create `functions/app-check.js`**

```js
const { HttpsError } = require('firebase-functions/v2/https');
const { resolveServingProjectId } = require('./runtime-service-account');

/**
 * App Check per project [SEC-06]. Staging only for now: production's client sends no token until
 * the post-pen-test release, and whether the portal (lights-out-league-prod) accepts tokens issued
 * for formula-fantasy-1 is unverified, so both production projects stay off.
 *
 * consumeMailTokens makes sendAuthCode and sendPasswordResetLink single-use per token. It is only
 * meaningful where the client sends limited-use tokens, which is where App Check is enforced.
 */
const APP_CHECK_BY_PROJECT = new Map([
  ['formula-fantasy-staging', Object.freeze({ enforce: true, consumeMailTokens: true })],
  ['lights-out-league-prod', Object.freeze({ enforce: false, consumeMailTokens: false })],
  ['formula-fantasy-1', Object.freeze({ enforce: false, consumeMailTokens: false })],
]);

const resolveAppCheck = (environment = process.env) => {
  const projectId = resolveServingProjectId(environment);
  const settings = APP_CHECK_BY_PROJECT.get(projectId);
  if (!settings) {
    throw new Error(`No App Check settings are listed for project "${projectId}" in functions/app-check.js.`);
  }
  return { ...settings };
};

/**
 * With consumeAppCheckToken the SDK marks the token used and sets request.app.alreadyConsumed, but
 * it does not refuse a reused one: the handler must (firebase-functions 7.4.0).
 */
const refuseConsumedToken = (request) => {
  if (request.app?.alreadyConsumed === true) {
    throw new HttpsError('unauthenticated', 'This App Check token was already used.');
  }
};

module.exports = { APP_CHECK_BY_PROJECT, resolveAppCheck, refuseConsumedToken };
```

- [ ] **Step 7: Run and see it pass**

Run: `npm --prefix functions test`
Expected: PASS, all tests (291 before, plus the new ones). `cors-origins.test.js` still passes.

- [ ] **Step 8: Commit**

```bash
git add functions/runtime-service-account.js functions/cors-origins.js functions/app-check.js functions/test/app-check.test.js
git commit -F - <<'EOF'
feat(functions): App Check settings by project

Staging enforces and consumes the mail callables' tokens; both
production projects stay off. The serving-project lookup moves next to
resolveDeployProjectId so cors-origins.js and app-check.js share it.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 2: Functions — wire enforcement and replay refusal into `index.js`

**Files:**
- Modify: `functions/index.js` (the `setGlobalOptions` block near line 46; `sendAuthCode` near line 368; `sendPasswordResetLink` near line 484)
- Modify: `functions/test/app-check.test.js`

**Interfaces:**
- Consumes: `resolveAppCheck()`, `refuseConsumedToken(request)` from Task 1.

- [ ] **Step 1: Add the failing wiring tests** to the end of `functions/test/app-check.test.js`

```js
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');

// The SDK reads enforceAppCheck when onCall is called, i.e. at definition, so the global must
// already be set. It is not exposed on __endpoint, so the order is pinned in the source.
test('setGlobalOptions runs before the first onCall', () => {
  const globals = indexSource.indexOf('setGlobalOptions({');
  const firstOnCall = indexSource.search(/\bonCall\(/);
  assert.ok(globals > 0, 'setGlobalOptions({ not found');
  assert.ok(globals < firstOnCall, 'setGlobalOptions must come before the first onCall(');
});

test('loading index.js on staging sets enforceAppCheck globally', () => {
  const r = spawnSync(process.execPath, ['-e',
    "require('./index.js'); console.log(JSON.stringify(require('firebase-functions/v2/options').getGlobalOptions()))"], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, GCLOUD_PROJECT: 'formula-fantasy-staging' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const options = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(options.enforceAppCheck, true);
  assert.equal(options.serviceAccount, 'lol-functions-runtime@formula-fantasy-staging.iam.gserviceaccount.com');
});

test('exactly the two mail callables consume their token and refuse a reused one first', () => {
  const pattern = /exports\.(\w+) = onCall\(\{[^}]*consumeAppCheckToken: appCheck\.consumeMailTokens[^}]*\}, async \(request\) => \{\s*refuseConsumedToken\(request\);/g;
  const consuming = [...indexSource.matchAll(pattern)].map((m) => m[1]).sort();
  assert.deepEqual(consuming, ['sendAuthCode', 'sendPasswordResetLink']);
  assert.equal(indexSource.match(/consumeAppCheckToken/g).length, 2);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm --prefix functions test`
Expected: FAIL on all three new tests (`enforceAppCheck` undefined; no `consumeAppCheckToken`).

- [ ] **Step 3: Wire it.** In `functions/index.js`, add after the `cors-origins` require:

```js
const { resolveAppCheck, refuseConsumedToken } = require("./app-check");
```

Replace:

```js
// Run as a dedicated least-privilege account instead of the default compute service account,
// which holds roles/editor. See runtime-service-account.js for which identity lands where.
const runtimeServiceAccount = resolveRuntimeServiceAccount();
if (runtimeServiceAccount) {
  setGlobalOptions({ serviceAccount: runtimeServiceAccount });
}
```

with:

```js
// Run as a dedicated least-privilege account instead of the default compute service account,
// which holds roles/editor. See runtime-service-account.js for which identity lands where.
const runtimeServiceAccount = resolveRuntimeServiceAccount();

// App Check per project (see app-check.js). Set globally, so every callable — including any added
// later — is enforced where the project enforces. Must run before the first onCall: the SDK reads
// enforceAppCheck when a callable is defined.
const appCheck = resolveAppCheck();
setGlobalOptions({
  enforceAppCheck: appCheck.enforce,
  ...(runtimeServiceAccount ? { serviceAccount: runtimeServiceAccount } : {}),
});
```

Change the two mail callables' first lines to:

```js
exports.sendAuthCode = onCall({ cors: corsOrigins, consumeAppCheckToken: appCheck.consumeMailTokens, memory: "512MiB", secrets: emailSecretParams }, async (request) => {
  refuseConsumedToken(request);
  const email = normalizeEmail(request.data.email);
```

```js
exports.sendPasswordResetLink = onCall({ cors: corsOrigins, consumeAppCheckToken: appCheck.consumeMailTokens, memory: "512MiB", secrets: emailSecretParams }, async (request) => {
    refuseConsumedToken(request);
    const email = normalizeEmail(request.data.email);
```

- [ ] **Step 4: Run and see them pass**

Run: `npm --prefix functions test`
Expected: PASS, every test.

- [ ] **Step 5: Check each deploy shape still loads**

```bash
cd functions
for p in formula-fantasy-staging formula-fantasy-1; do GCLOUD_PROJECT=$p node -e "require('./index.js'); console.log('$p', JSON.stringify(require('firebase-functions/v2/options').getGlobalOptions()))"; done
APP_ENV=production FIREBASE_PROJECT_ID=formula-fantasy-1 node -e "require('./index.js'); console.log('portal', JSON.stringify(require('firebase-functions/v2/options').getGlobalOptions()))"
cd ..
```

Expected: staging `"enforceAppCheck":true` with its service account; `formula-fantasy-1` and portal `"enforceAppCheck":false`.

- [ ] **Step 6: Commit**

```bash
git add functions/index.js functions/test/app-check.test.js
git commit -F - <<'EOF'
feat(functions): enforce App Check on staging callables

enforceAppCheck is a global option from app-check.js, set before the
first onCall. sendAuthCode and sendPasswordResetLink consume their token
and refuse a reused one, which the SDK leaves to the handler.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: Web client — App Check initialisation and limited-use tokens

**Files:**
- Create: `services/appCheck.ts`
- Create: `services/appCheck.test.ts`
- Modify: `services/firebase.ts`
- Modify: `services/callableService.ts`
- Modify: `vite-env.d.ts`
- Modify: `package.json`, `package-lock.json`

**Interfaces:**
- Produces: `resolveAppCheckSettings({ siteKey, debugToken }: { siteKey: string | undefined; debugToken: string | undefined }): { siteKey: string; debugToken: string | null } | null`; `LIMITED_USE_CALLABLES: ReadonlySet<string>`; `withAppCheckOptions(name: string, options?: HttpsCallableOptions): HttpsCallableOptions | undefined`.

- [ ] **Step 1: Write the failing tests** — `services/appCheck.test.ts`

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITED_USE_CALLABLES, resolveAppCheckSettings, withAppCheckOptions } from './appCheck.ts';

test('no site key means no App Check (production builds)', () => {
  assert.equal(resolveAppCheckSettings({ siteKey: undefined, debugToken: undefined }), null);
  assert.equal(resolveAppCheckSettings({ siteKey: '  ', debugToken: 'ignored' }), null);
});

test('a site key turns App Check on, with or without a debug token', () => {
  assert.deepEqual(resolveAppCheckSettings({ siteKey: 'key', debugToken: undefined }), { siteKey: 'key', debugToken: null });
  assert.deepEqual(resolveAppCheckSettings({ siteKey: ' key ', debugToken: ' dbg ' }), { siteKey: 'key', debugToken: 'dbg' });
});

test('only the two mail callables ask for limited-use tokens', () => {
  assert.deepEqual([...LIMITED_USE_CALLABLES].sort(), ['sendAuthCode', 'sendPasswordResetLink']);
  assert.deepEqual(withAppCheckOptions('sendAuthCode'), { limitedUseAppCheckTokens: true });
  assert.deepEqual(withAppCheckOptions('sendPasswordResetLink', { timeout: 5 }), { timeout: 5, limitedUseAppCheckTokens: true });
  assert.equal(withAppCheckOptions('submitPicks'), undefined);
  const options = { timeout: 30_000 };
  assert.equal(withAppCheckOptions('submitPicks', options), options);
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npm test`
Expected: FAIL, cannot find `./appCheck.ts`.

- [ ] **Step 3: Create `services/appCheck.ts`**

```ts
import type { HttpsCallableOptions } from '@firebase/functions';

export interface AppCheckSettings {
  siteKey: string;
  debugToken: string | null;
}

/**
 * App Check runs only in a build whose env sets VITE_APPCHECK_SITE_KEY (staging). The caller reads
 * each variable by name and the debug token only in dev builds: passing import.meta.env whole would
 * make Vite inline every VITE_* value, a developer's debug token included, into the bundle.
 */
export const resolveAppCheckSettings = ({ siteKey, debugToken }: {
  siteKey: string | undefined;
  debugToken: string | undefined;
}): AppCheckSettings | null => {
  const key = siteKey?.trim();
  if (!key) return null;
  return { siteKey: key, debugToken: debugToken?.trim() || null };
};

/** These consume their token on the server, so each call needs a fresh limited-use one. */
export const LIMITED_USE_CALLABLES: ReadonlySet<string> = new Set(['sendAuthCode', 'sendPasswordResetLink']);

export const withAppCheckOptions = (
  name: string,
  options?: HttpsCallableOptions,
): HttpsCallableOptions | undefined =>
  LIMITED_USE_CALLABLES.has(name) ? { ...options, limitedUseAppCheckTokens: true } : options;
```

- [ ] **Step 4: Run and see it pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Add the dependency**

```bash
npm install @firebase/app-check@^0.11.1
```

Expected: `package.json` gains `"@firebase/app-check": "^0.11.1"` beside the other `@firebase/*` entries; the lockfile changes little (it is already installed through `firebase`).

- [ ] **Step 6: Declare the env variables** in `vite-env.d.ts`, inside `ImportMetaEnv`, after `VITE_PORTAL_FUNCTIONS_BASE_URL`:

```ts
  readonly VITE_APPCHECK_SITE_KEY?: string;
  readonly VITE_APPCHECK_DEBUG_TOKEN?: string;
```

- [ ] **Step 7: Initialise App Check** in `services/firebase.ts`. Add the imports:

```ts
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "@firebase/app-check";
import { resolveAppCheckSettings } from './appCheck.ts';
```

and directly after `const app = initializeApp(firebaseConfig);`:

```ts
// App Check, staging only (see appCheck.ts). The debug token is read only in dev builds, so
// `vite build` compiles the branch away and no bundle carries it.
const appCheckSettings = resolveAppCheckSettings({
  siteKey: import.meta.env.VITE_APPCHECK_SITE_KEY,
  debugToken: import.meta.env.DEV ? import.meta.env.VITE_APPCHECK_DEBUG_TOKEN : undefined,
});
if (appCheckSettings) {
  if (appCheckSettings.debugToken) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      appCheckSettings.debugToken;
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSettings.siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}
```

- [ ] **Step 8: Limited-use tokens for the mail callables** in `services/callableService.ts`. Add the import:

```ts
import { withAppCheckOptions } from './appCheck.ts';
```

and in `getCallable`, replace the `return` with:

```ts
  const url = callableUrl(name);
  const callableOptions = withAppCheckOptions(name, options);
  return url
    ? httpsCallableFromURL<RequestData, ResponseData>(functions, url, callableOptions)
    : httpsCallable<RequestData, ResponseData>(functions, name, callableOptions);
```

(`components/AuthScreen.tsx:173`, `:315` and `components/profile/usePasswordReset.ts:23` call `getCallable` and need no change.)

- [ ] **Step 9: Typecheck and test**

Run: `npm run lint && npm test`
Expected: both exit 0.

- [ ] **Step 10: Prove a debug token never reaches a bundle**

```bash
VITE_APPCHECK_SITE_KEY=leak-check-site-key VITE_APPCHECK_DEBUG_TOKEN=leak-check-debug-sentinel npm run build -- --mode staging >/dev/null
grep -rl leak-check-debug-sentinel dist/ && echo "LEAK: debug token in bundle" || echo "clean: no debug token in bundle"
grep -rl leak-check-site-key dist/ >/dev/null && echo "site key present (expected)"
```

Expected: `clean: no debug token in bundle` and `site key present (expected)`. A LEAK stops the task.

- [ ] **Step 11: Commit**

```bash
git add services/appCheck.ts services/appCheck.test.ts services/firebase.ts services/callableService.ts vite-env.d.ts package.json package-lock.json
git commit -F - <<'EOF'
feat(app): App Check with reCAPTCHA Enterprise where a site key is set

Only staging sets VITE_APPCHECK_SITE_KEY, so production builds are
unchanged. The debug token is read in dev builds only, and a build check
confirmed it never reaches dist/. sendAuthCode and sendPasswordResetLink
get limited-use tokens through getCallable.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: CSP and the staging site key

**Files:**
- Modify: `nginx-security-headers.conf` (line 23)
- Modify: `Dockerfile` (the CSP `RUN` block, lines 32–54)
- Modify: `.env.staging`

- [ ] **Step 1: Confirm the origins.** Read the reCAPTCHA CSP guidance (https://developers.google.com/recaptcha/docs/faq, the Content Security Policy entry) and the App Check web docs. The expected values are below; if the docs differ, use the docs' values in Step 3 and record the difference in the commit message.

  - script: `https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/`
  - frame: `https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/`
  - connect: `https://content-firebaseappcheck.googleapis.com`

- [ ] **Step 2: Add the placeholders** in `nginx-security-headers.conf` line 23:
  - `script-src 'self' 'sha256-…' ANALYTICS_SCRIPT_SRC;` → `script-src 'self' 'sha256-…' ANALYTICS_SCRIPT_SRC APPCHECK_SCRIPT_SRC;` (keep the hash exactly as it is)
  - after the `img-src …;` directive insert ` frame-src 'self' APPCHECK_FRAME_SRC;`
  - `connect-src … FUNCTIONS_ORIGIN ANALYTICS_CONNECT_SRC;` → `connect-src … FUNCTIONS_ORIGIN ANALYTICS_CONNECT_SRC APPCHECK_CONNECT_SRC;`

- [ ] **Step 3: Fill them in the `Dockerfile`.** After the analytics `if … fi \` block and before `&& rm /tmp/build.env \`, insert:

```dockerfile
    && if grep -q '^VITE_APPCHECK_SITE_KEY=.' /tmp/build.env; then \
         appcheck_script='https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/'; \
         appcheck_frame='https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/'; \
         appcheck_connect='https://content-firebaseappcheck.googleapis.com'; \
       else \
         appcheck_script=''; appcheck_frame=''; appcheck_connect=''; \
       fi \
```

Add three `-e` lines to the `sed -i` after the `ANALYTICS_IMG_SRC` one:

```dockerfile
         -e "/Content-Security-Policy/ s# APPCHECK_SCRIPT_SRC#${appcheck_script:+ $appcheck_script}#" \
         -e "/Content-Security-Policy/ s# APPCHECK_FRAME_SRC#${appcheck_frame:+ $appcheck_frame}#" \
         -e "/Content-Security-Policy/ s# APPCHECK_CONNECT_SRC#${appcheck_connect:+ $appcheck_connect}#" \
```

and extend the unfilled-placeholder check to `grep -qE 'FUNCTIONS_ORIGIN|ANALYTICS_|APPCHECK_'`. Update the comment above the `RUN` to say the App Check origins follow the same rule as Analytics.

- [ ] **Step 4: Check the CSP hash and the placeholders**

```bash
node scripts/csp-hash.mjs
grep -o 'APPCHECK_[A-Z_]*' nginx-security-headers.conf | sort | uniq -c
grep -c 'APPCHECK_' Dockerfile
```

Expected: hashes match; three placeholders, one each; the Dockerfile references them (count ≥ 4). The image build itself runs `nginx -t` in Cloud Build at deploy; the served header is checked after the release (Task 7).

- [ ] **Step 5: [you] Add the site key.** Only after the Preconditions (if they are not done yet, skip this step: Task 7 Step 1 adds and commits it before the verifier runs): append to `.env.staging`

```
VITE_APPCHECK_SITE_KEY=<the site key the user gave>
```

Then `npm run build -- --mode staging` must succeed.

- [ ] **Step 6: Commit**

```bash
git add nginx-security-headers.conf Dockerfile .env.staging
git commit -F - <<'EOF'
feat(web): CSP allows reCAPTCHA and App Check where a site key is set

Three placeholders the Dockerfile fills only when the build env sets
VITE_APPCHECK_SITE_KEY, as it does for Analytics; staging's site key is
public and versioned with the rest of .env.staging.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: Security probe

**Files:**
- Modify: `scripts/security-probe.mjs`

**Interfaces:**
- Produces: `exchangeAppCheck(limitedUse: boolean): Promise<string>`; `call()` sends a fresh limited-use token to the two mail callables.

- [ ] **Step 0: Capture the current listing** (Step 6 diffs against it)

```bash
node scripts/security-probe.mjs --list > /private/tmp/claude-501/s/491884110213/scratchpad/probe-list-before.txt
```

- [ ] **Step 1: Pending items.** Replace line 51 and the header comment's item list (line 10):

```js
const PENDING_ITEMS = ['SEC-03', 'B1', 'B2', 'SEC-14', 'SEC-06', 'SEC-06-FS'];
```

```js
// --pending=SEC-03,B1,B2,SEC-14,SEC-06,SEC-06-FS (or all) names deploys that have not landed yet: a case tagged with
```

(`SEC-06` is the code release; `SEC-06-FS` is runbook 7b, Firestore enforcement.)

- [ ] **Step 2: Token exchange.** Replace `resolveAppCheck` (lines 220–227) with:

```js
// Callables that consume their App Check token on the server: each call needs a fresh
// limited-use token, or the second one is refused as a replay.
const LIMITED_USE_CALLABLES = new Set(['sendAuthCode', 'sendPasswordResetLink']);

async function exchangeAppCheck(limitedUse) {
  const res = await http(`https://firebaseappcheck.googleapis.com/v1/projects/${PROJECT}/apps/${APP_ID}:exchangeDebugToken?key=${API_KEY}`, {
    method: 'POST', body: { debugToken: local.PROBE_APPCHECK_DEBUG_TOKEN, limitedUse }, appCheck: false,
  });
  if (res.status !== 200 || !res.json?.token) throw new Error(`App Check debug token exchange failed: ${describe(res)}`);
  return res.json.token;
}

async function resolveAppCheck() {
  if (!local.PROBE_APPCHECK_DEBUG_TOKEN) return;
  appCheckToken = await exchangeAppCheck(false);
}
```

- [ ] **Step 3: `call` sends limited-use tokens.** Replace line 161:

```js
const call = async (name, data, options = {}) => {
  const limited = LIMITED_USE_CALLABLES.has(name) && options.appCheck !== false && Boolean(local.PROBE_APPCHECK_DEBUG_TOKEN);
  const headers = limited ? { ...options.headers, 'X-Firebase-AppCheck': await exchangeAppCheck(true) } : options.headers;
  return http(`${FUNCTIONS}/${name}`, { method: 'POST', body: { data }, ...options, headers, appCheck: limited ? false : options.appCheck });
};
```

- [ ] **Step 4: Tags on P-09 and P-10** ([SEC-13]). P-09 (`'a callable refuses a request with no App Check token'`) gets `, { pendingUntil: 'SEC-06' }` after its `async () => { … }`. P-10 (`'a callable does not grant CORS to a foreign origin'`) changes its refs from `'SEC-06'` to `'SEC-23'` (it passes since `3b17e53`).

- [ ] **Step 5: New cases**, directly after P-10:

```js
  // The SEC-05 list-of-addresses payload is refused before the rate limit and before any mail.
  await check('SEC-06', 'a reused limited-use App Check token is refused', async () => {
    if (!local.PROBE_APPCHECK_DEBUG_TOKEN) return skip('set PROBE_APPCHECK_DEBUG_TOKEN in .env.probe.local');
    const headers = { 'X-Firebase-AppCheck': await exchangeAppCheck(true) };
    const payload = { email: 'a@example.com, b@example.com' };
    const first = await call('sendPasswordResetLink', payload, { appCheck: false, headers });
    if (first.code !== 'INVALID_ARGUMENT') return inconclusive(`first use: ${describe(first)}`);
    const second = await call('sendPasswordResetLink', payload, { appCheck: false, headers });
    return second.code === 'UNAUTHENTICATED' ? pass(`second use: ${describe(second)}`) : fail(`second use: ${describe(second)}`);
  }, { id: 'P-44', pendingUntil: 'SEC-06' });

  await check('SEC-06', 'a Firestore read without an App Check token is refused', async () => {
    const res = await http(`${DOCS}/app_state/maintenance`, { appCheck: false });
    if (res.status === 403) return pass(describe(res));
    return res.status === 200 ? fail(`${describe(res)}: read served without a token`) : inconclusive(describe(res));
  }, { id: 'P-45', pendingUntil: 'SEC-06-FS' });
```

- [ ] **Step 6: Check the listing**

```bash
node scripts/security-probe.mjs --list | grep -E '^P-(09|10|44|45) '
node scripts/security-probe.mjs --pending=SEC-06 --list >/dev/null && echo "pending flag accepted"
```

Expected: P-09 `pending SEC-06` refs `[SEC-06]`; P-10 refs `[SEC-23]`; P-44 `pending SEC-06`; P-45 `pending SEC-06-FS`; `pending flag accepted`. Then confirm no other case was renumbered:

```bash
node scripts/security-probe.mjs --list > /private/tmp/claude-501/s/491884110213/scratchpad/probe-list-after.txt
diff /private/tmp/claude-501/s/491884110213/scratchpad/probe-list-before.txt /private/tmp/claude-501/s/491884110213/scratchpad/probe-list-after.txt
```

Expected: only the P-09 and P-10 lines change, and the P-44 and P-45 lines are added.

- [ ] **Step 7: Commit**

```bash
git add scripts/security-probe.mjs
git commit -F - <<'EOF'
test(probe): App Check cases and limited-use tokens

The mail callables get a fresh limited-use token per call. P-09 waits on
SEC-06, P-10 is SEC-23's, P-44 checks a reused token is refused, P-45
checks a Firestore read without a token is refused once 7b is on.

Refs: [SEC-06], [SEC-13]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: lol-plugins — the staging `callables` check expects 401

Repository: `/Users/jhh/Codebase/jhh-ai/lol-plugins` (default branch `main`, changes by PR).

**Files:**
- Modify: `plugins/lol-agents/scripts/staging-checks.mjs` (`checkCallable`, around line 197)
- Modify: `plugins/lol-agents/evals/staging-checks/fixture.mjs` (line 44)
- Modify: `plugins/lol-agents/scripts/staging-checks.test.mjs` (around line 165)
- Modify: `plugins/lol-agents/.claude-plugin/plugin.json` (version 1.5.0 → 1.6.0)

- [ ] **Step 1: Branch**

```bash
cd /Users/jhh/Codebase/jhh-ai/lol-plugins && git checkout -b fix/staging-checks-app-check main
```

- [ ] **Step 2: Failing test.** In `staging-checks.test.mjs`, replace the test `'a callable 5xx fails; the expected rejection passes'` with:

```js
test('a callable refuses an anonymous call without App Check; anything else fails', async () => {
  const fx = cleanFixture();
  assert.equal((await checkCallable(fixtureIo(fx))).status, 'pass');
  fx.http[`POST ${CALLABLE_URL}`] = { status: 400, body: '{"error":{"message":"Code required","status":"INVALID_ARGUMENT"}}' };
  const off = await checkCallable(fixtureIo(fx));
  assert.equal(off.status, 'fail');
  assert.match(off.evidence, /App Check is not enforced/);
  fx.http[`POST ${CALLABLE_URL}`] = { status: 500, body: '{"error":{"message":"INTERNAL","status":"INTERNAL"}}' };
  assert.equal((await checkCallable(fixtureIo(fx))).status, 'fail');
});
```

and in `evals/staging-checks/fixture.mjs` line 44:

```js
      [`POST ${CALLABLE_URL}`]: { status: 401, body: '{"error":{"message":"Unauthenticated","status":"UNAUTHENTICATED"}}' },
```

Run: `node --test plugins/lol-agents/scripts/staging-checks.test.mjs`
Expected: FAIL (`checkCallable` still wants 400).

- [ ] **Step 3: Implement.** Replace `checkCallable` and the comment above it:

```js
// Staging enforces App Check ([SEC-06]): an anonymous call carries no token, so the function is up
// and enforcing when it answers 401 UNAUTHENTICATED before any handler code (and so before any
// rate-limit write). A 400 "Code required" means the handler ran: App Check is off.
export async function checkCallable(io) {
  const id = 'callables';
  const url = `${STAGING.functionsBase}/validateInvitationCode`;
  const r = await io.http('POST', url, { data: {} });
  let err = null;
  try {
    err = JSON.parse(r.body).error ?? null;
  } catch {}
  if (r.status === 401 && err?.status === 'UNAUTHENTICATED') {
    return { id, status: 'pass', evidence: `POST ${url} -> 401 UNAUTHENTICATED (App Check enforced)` };
  }
  if (r.status === 400 && err?.status === 'INVALID_ARGUMENT') {
    return { id, status: 'fail', evidence: `POST ${url} -> 400 INVALID_ARGUMENT: the handler ran, so App Check is not enforced` };
  }
  return { id, status: 'fail', evidence: `POST ${url} -> ${r.status} ${String(r.body).slice(0, 200)}` };
}
```

- [ ] **Step 4: Run the plugin's tests**

Run: `node --test plugins/lol-agents/scripts/*.test.mjs`
Expected: PASS. If any eval case under `plugins/lol-agents/evals/` asserts the old 400 evidence string, update it to the 401 one and rerun.

- [ ] **Step 5: Bump and commit**

Set `"version": "1.6.0"` in `plugins/lol-agents/.claude-plugin/plugin.json`, then:

```bash
git add plugins/lol-agents
git commit -F - <<'EOF'
fix(lol-agents): staging callables check expects App Check enforcement (1.6.0)

An anonymous validateInvitationCode now answers 401 UNAUTHENTICATED on
staging; a 400 means the handler ran and App Check is off, so it fails.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git push -u origin fix/staging-checks-app-check
gh pr create --fill --base main
```

- [ ] **Step 6: Do not merge.** The PR merges immediately before the app release (Task 7, Step 4), with no other staging release in between. Reinstall the plugin from the local clone after the merge, as for earlier lol-agents releases.

---

### Task 7: Release, checks, and Firestore enforcement

- [ ] **Step 1: Add the site key and commit it** (Task 4 Step 5; the Preconditions must be done). The release gates apply to the tip commit, so this lands on `feat/sec-06-app-check` before the verifier and `sign local`. Skip the append if Task 4 Step 5 already did it.

```bash
grep -q '^VITE_APPCHECK_SITE_KEY=.' .env.staging || echo 'VITE_APPCHECK_SITE_KEY=<the site key the user gave>' >> .env.staging
npm run build -- --mode staging
git add .env.staging
git commit -F - <<'EOF'
chore(web): staging App Check site key

Public, and versioned with the rest of .env.staging.

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 2:** change-verifier on `feat/sec-06-app-check`. Expected `INCOMPLETE` (the client has no automated browser test); relay every `not_checked` item.
- [ ] **Step 3: [you]** local test with the dev debug token in `.env.staging.local`:

```bash
npm run dev -- --mode staging
```

Open `http://localhost:3000`: sign in with an emailed code, submit picks, open an admin screen, request a password reset. Then one run without the debug token: comment `VITE_APPCHECK_DEBUG_TOKEN` out of `.env.staging.local`, restart the dev server, and reload `http://localhost:3000` (localhost is one of the site key's domains) with DevTools > Network open. A real reCAPTCHA Enterprise token is issued if the network log shows a 200 from `content-firebaseappcheck.googleapis.com` ending `:exchangeRecaptchaEnterpriseToken`; sign-in still works. Restore the debug token, then:

```bash
./scripts/release-gates.sh sign local
```

- [ ] **Step 4: [you]** merge the lol-plugins PR from Task 6, then reinstall the plugin.
- [ ] **Step 5:** `/lol-agents:release-staging feat/sec-06-app-check`. Its `callables` check must report 401.
- [ ] **Step 6: Checks after the deploy**

```bash
curl -sI https://f1.staging.carolinaminted.net/ | grep -i '^content-security-policy' | tr ';' '\n' | grep -E 'script-src|frame-src|connect-src'
node scripts/security-probe.mjs --pending=SEC-06-FS
```

Expected: the App Check origins in all three directives; P-09, P-10 and P-44 pass, P-45 XFAIL. **[you]** in a browser on the staging site, with DevTools open: sign in, submit picks, admin screen, password reset; no CSP violations in the console. App Check console > APIs > Cloud Firestore shows verified requests. If `sendAuthCode` or `sendPasswordResetLink` answers 401 on first use, check `roles/firebaseappcheck.tokenVerifier` on the runtime account first (the Preconditions' first command); adding it fixes it with no code release.

- [ ] **Step 7:** close out: tracker [SEC-06] Released In `staging`, Commits; [SEC-13] row notes the P-09/P-10 tags.
- [ ] **Step 8: [you], about a week later (≈2027-01-05):** runbook 7b (Firestore `ENFORCED`). Then:

```bash
node scripts/security-probe.mjs
```

Expected: P-45 passes, nothing else changes.

**Notes for the handover.**

- The release's automated `callables` check now proves the function is up and enforcing App Check, not that handler code runs. The browser checks in Step 6 are the only handler test.
- `deploy-staging.sh` deploys Functions before the frontend, so for a few minutes the old bundle (no token) is refused. Staging only; expected.
- The sign-in screen shows the server's error text as-is ("Unauthenticated", "This App Check token was already used."). Check it reads acceptably during the browser test.

**Rollback.** Callables: set `formula-fantasy-staging` to `{ enforce: false, consumeMailTokens: false }` in `functions/app-check.js` and release it as a normal fix (a web-only rollback does not change the functions). Only after that may the app be unregistered or the site key deleted (runbook 7a's rollback): while the callables are enforced no client could get a token. Firestore: runbook 7b's PATCH to `UNENFORCED`.

---

### Task 8: lol-docs — runbook and tester pack

Repository: `/Users/jhh/Codebase/jhh-ai/lol-docs` (private; changes by PR).

**Files:**
- Modify: `documentation/pen-test-console-runbook.md` (section 7a)
- Modify: `documentation/pen-test-scope-and-rules-of-engagement.md`

- [ ] **Step 1: Branch** `git checkout -b docs/sec-06-app-check main`.
- [ ] **Step 2: Runbook 7a.** Replace "Choose reCAPTCHA Enterprise (…) or reCAPTCHA v3." through "Match whichever provider [SEC-06]'s client code initialises." with:

```markdown
Choose **reCAPTCHA Enterprise** ([SEC-06] initialises `ReCaptchaEnterpriseProvider`). Staging has
no reCAPTCHA Enterprise config today, so enable the reCAPTCHA Enterprise API when the console asks,
and let it create a website key. Add `f1.staging.carolinaminted.net` and `localhost` to the key's
domains. Not the raw run.app host: CORS ([SEC-23]) refuses it, so callables fail there anyway. The
site key is public; it goes in `.env.staging` as `VITE_APPCHECK_SITE_KEY`.
```

and replace the "Verify" paragraph's last sentence with:

```markdown
Create four debug tokens under the app's *Manage debug tokens*: local dev (`.env.staging.local`,
`VITE_APPCHECK_DEBUG_TOKEN`), the security probe (`.env.probe.local`, `PROBE_APPCHECK_DEBUG_TOKEN`),
the E2E harness (its own local env), and the pen tester (handed over in the tester pack, revoked when
the test ends). Keep every value out of every repository.
```

- [ ] **Step 3: Tester pack.** In `pen-test-scope-and-rules-of-engagement.md`, under the access the tester receives, add:

```markdown
**App Check debug token.** Staging enforces App Check on every callable (and on Firestore from
about 2027-01-05). You receive a debug token so scripted requests reach what is behind App Check;
it bypasses App Check by design, so a finding that depends on holding it is rated with that in
mind. It is revoked when the test ends.
```

- [ ] **Step 4: Commit and PR**

```bash
git add documentation/pen-test-console-runbook.md documentation/pen-test-scope-and-rules-of-engagement.md
git commit -m "docs(pen-test): App Check is reCAPTCHA Enterprise; four debug tokens; tester token

Refs: [SEC-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin docs/sec-06-app-check
gh pr create --fill --base main
```

The user merges it any time before the test.
