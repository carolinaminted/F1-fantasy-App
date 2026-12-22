# [SEC-06] App Check on staging — design

Date: 2026-12-21. Status: approved in session, awaiting spec review.
Tracker: [SEC-06]. Depends on [SEC-23] (CORS allowlist, on staging since `3b17e53`).

## Goal and scope

Staging (`formula-fantasy-staging`) gets App Check with reCAPTCHA Enterprise before the mid-January
gray-box pen test: the web client sends tokens, every callable refuses a request without a valid
token, and Cloud Firestore enforcement follows a week later.

**Production is out of scope.** `lights-out-league-prod` and `formula-fantasy-1` stay exactly as
they are; production gets its own design later. Two reasons it is not simply "the same, later":
production's client sends no token until the post-pen-test release, and the portal runs in
`lights-out-league-prod` while its tokens would be issued for `formula-fantasy-1` — whether the
portal's callables accept them is unverified.

App Check is a hygiene layer, not a security boundary. A debug token bypasses it by design.

## Decisions

| Decision | Choice |
|---|---|
| Scope | Staging only |
| Provider | reCAPTCHA Enterprise (`ReCaptchaEnterpriseProvider`) |
| Rollout | One code release sends tokens **and** enforces the callables; Firestore enforcement (console) about a week later |
| Pen tester | Gets a dedicated debug token through the SEC-19 tester pack, revoked when the test ends |
| Replay protection | `sendAuthCode` and `sendPasswordResetLink` only |

**Cost.** Both reCAPTCHA providers bill as assessments: the first 10,000 a month are free (counted
per organization), 10,001–100,000 is an $8 flat fee. Staging is in the hundreds a month. App Check
itself is believed free (unverified).

## 1. Web client

**Configuration.** New `VITE_APPCHECK_SITE_KEY` in `.env.staging` only. A site key is public by
design, and `.env.staging` is versioned on purpose. `.env.production` and `.env.prod-staging` do not
set it.

**Initialisation** (`services/firebase.ts`), directly after `initializeApp`:

- When `VITE_APPCHECK_SITE_KEY` is set: `initializeAppCheck(app, { provider: new
  ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true })`. When it is not set, nothing
  happens, so production builds are unchanged.
- Add `@firebase/app-check` to `package.json` explicitly, matching the other scoped imports. It is
  installed today only as a dependency of `firebase`.
- The SDK attaches the token itself. Confirmed in the installed `@firebase/functions`:
  `httpsCallableFromURL` goes through `callAtURL` → the context provider → `X-Firebase-AppCheck`, so
  `getCallable` in `services/callableService.ts` needs no change. Firestore attaches it the same way.

**Debug token, dev builds only.** Read each variable by name
(`import.meta.env.VITE_APPCHECK_SITE_KEY`, and `import.meta.env.DEV ?
import.meta.env.VITE_APPCHECK_DEBUG_TOKEN : undefined`), never by passing `import.meta.env` whole:
Vite inlines a whole-object reference with every `VITE_*` value in it, which would put a debug token
from a developer's `.env.staging.local` into a `vite build --mode staging` bundle. When `import.meta.env.DEV` and `VITE_APPCHECK_DEBUG_TOKEN` is set,
assign `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck`. The value lives in a
gitignored `.env.staging.local` (`*.local` is ignored). Production bundles never contain it, because
`import.meta.env.DEV` is false in `vite build`. Local dev without a debug token keeps working until
the callables are enforced, then gets `unauthenticated`; that is documented, not coded around.

The E2E harness (`feat/e2e-harness`, unmerged) sets the same global with Playwright's
`addInitScript` and its own token, so headless runs never depend on a reCAPTCHA score.

**Replay protection.** `sendAuthCode` and `sendPasswordResetLink` are called with
`{ limitedUseAppCheckTokens: true }` (the option exists in the installed SDK and calls
`appCheck.getLimitedUseToken()`). Every other call uses the normal session token.

**CSP.** `nginx-security-headers.conf` gets three placeholders, filled by the `Dockerfile` only when
the build's env file sets `VITE_APPCHECK_SITE_KEY` — the same pattern as `ANALYTICS_*`:

- `APPCHECK_SCRIPT_SRC` in `script-src`
- a new `frame-src 'self' APPCHECK_FRAME_SRC` (there is no `frame-src` today; frames fall back to
  `default-src 'self'`, so the empty case is unchanged)
- `APPCHECK_CONNECT_SRC` in `connect-src`

The Dockerfile's "Unfilled CSP placeholder" check is extended to them. Expected origins (unverified;
confirm from the reCAPTCHA Enterprise docs as the first implementation step, and on staging from the
browser console after the deploy): `https://www.google.com/recaptcha/` and
`https://www.gstatic.com/recaptcha/` for script and frame, and
`https://content-firebaseappcheck.googleapis.com` for connect. `scripts/csp-hash.mjs` is unaffected
(it hashes the inline script only).

**Failure.** If a token cannot be fetched, requests go out without one and enforced callables fail
with `unauthenticated`. The existing callable error handling surfaces it; check the messages read
sensibly. No new UI.

## 2. Functions

**`functions/app-check.js`**, same shape as `functions/cors-origins.js`: a project-keyed table,
resolved with `resolveDeployProjectId(environment) || environment.FIREBASE_PROJECT_ID`.

| Project | `enforceAppCheck` | replay protection on the two mail callables |
|---|---|---|
| `formula-fantasy-staging` | `true` | `true` |
| `lights-out-league-prod` | `false` | `false` |
| `formula-fantasy-1` | `false` | `false` |

An unlisted project throws at load.

**Wiring in `functions/index.js`.**

- `enforceAppCheck` goes into `setGlobalOptions`, beside `serviceAccount`. Today that call sits
  inside `if (runtimeServiceAccount)`, so it becomes one unconditional call that sets
  `enforceAppCheck` always and `serviceAccount` only when resolved. The installed SDK
  (firebase-functions 7.4.0) reads `opts.enforceAppCheck ?? getGlobalOptions().enforceAppCheck`
  **when `onCall` is called**, i.e. at definition. So `setGlobalOptions` must run before the first
  `onCall` — it does today, and a test pins that order. All callables, including the five built by
  `seasonOpCallable`, are covered, and future callables are enforced by default. Triggers ignore it.
- `consumeAppCheckToken` from the table on `sendAuthCode` and `sendPasswordResetLink` only.
- **Both handlers refuse a reused token themselves.** The SDK does not: with `consumeAppCheckToken`
  it calls `verifyToken(token, { consume: true })` and sets `request.app.alreadyConsumed`, and the
  handler decides (read in firebase-functions 7.4.0, `common/providers/https.js`). So the first line
  of each is `refuseConsumedToken(request)`, which throws `unauthenticated` when
  `request.app?.alreadyConsumed === true`. firebase-admin is 14.6.0, which supports `consume`.

**What callers see.** No token or an invalid one: 401 `UNAUTHENTICATED` before any handler runs, so
no rate-limit record is written. A replayed limited-use token passes App Check and is then refused by `refuseConsumedToken`, also
401 `UNAUTHENTICATED`, before the rate limit. A normal
(session) token sent to a consuming callable is consumed, so a non-browser caller must use a fresh
limited-use token for every call to those two.

**Tests** (`functions/test/app-check.test.js`):

- each project resolves to the table's values; an unknown project throws;
- `index.js` calls `setGlobalOptions` before its first `onCall` (source order; `enforceAppCheck` is
  not exposed on `__endpoint`, so the wiring is pinned by source, as `admin-sdk-imports.test.js`
  does for imports);
- `consumeAppCheckToken` appears on exactly the two mail callables.

## 3. Non-browser callers and console

**Debug tokens.** Created by the user in the Firebase console (`formula-fantasy-staging` > App Check
> the web app > Manage debug tokens) as `carolinaminted@gmail.com`. No value goes in any repository,
handoff, worklog or tracker row.

| Token | Lives in | Lifetime |
|---|---|---|
| Local dev | `.env.staging.local` as `VITE_APPCHECK_DEBUG_TOKEN` | kept |
| Security probe | `.env.probe.local` as `PROBE_APPCHECK_DEBUG_TOKEN` (already read by the probe) | kept |
| E2E harness | the harness's local env file | kept |
| Pen tester | SEC-19 tester pack | revoked when the test ends |

**Probe** (`scripts/security-probe.mjs`):

- For `sendAuthCode` and `sendPasswordResetLink`, exchange the debug token per call with
  `limitedUse: true` (a documented field of `exchangeDebugToken`) and send that token.
- Add the `SEC-06` pending tag to P-09 and P-10 ([SEC-13]).
- New case: a reused limited-use token is refused. Send `sendPasswordResetLink` the SEC-05
  list-of-addresses payload (refused before the rate limit and before any mail) twice with one
  limited-use token: first 400 `INVALID_ARGUMENT`, second 401 `UNAUTHENTICATED`.
- New case, pending until runbook 7b: a Firestore read without a token is refused.

**Console steps** (the user; before the code release, in this order):

1. Enable the reCAPTCHA Enterprise API on `formula-fantasy-staging`.
2. Runbook 7a: register the web app with reCAPTCHA Enterprise; the site key's domains are
   `f1.staging.carolinaminted.net` and `localhost` (not the raw run.app host: CORS refuses it, so
   callables would fail there anyway). Token time-to-live stays at the default (believed one hour,
   unverified).
3. Create the four debug tokens.
4. Grant `roles/firebaseappcheck.tokenVerifier` on `formula-fantasy-staging` to
   `lol-functions-runtime@formula-fantasy-staging.iam.gserviceaccount.com` (replay protection
   verifies tokens as the runtime identity), or confirm it is already held.
5. The site key goes into `.env.staging` (committed by the agent on the feature branch).

Without steps 1–5 the release would ship a client with no key against enforced callables, and every
callable on staging would refuse; without the grant in step 4, `sendAuthCode` and
`sendPasswordResetLink` would answer 401 even to a valid token.

**Docs** (`lol-docs` PR): runbook 7a becomes Enterprise-only, drops the run.app host and lists the
four tokens; the tester pack gets the debug token and its caveat (it bypasses App Check, so findings
that depend on it are rated with that in mind).

## 4. Rollout, checks, rollback

**Order.**

1. Console steps 1–5.
2. Branch `feat/sec-06-app-check` from `staging`: client, CSP, `functions/app-check.js`, probe,
   tests. change-verifier (expected `INCOMPLETE`: the client has no automated test), local test with
   the dev debug token, `sign local`.
3. lol-plugins PR: `staging-checks.mjs`'s `callables` check expects 401 `UNAUTHENTICATED` from an
   anonymous `validateInvitationCode`, and treats 400 "Code required" as **fail** (enforcement off).
   Merged **immediately before** step 4, with no other staging release in between.
4. `/release-staging feat/sec-06-app-check`.
5. About a week later: runbook 7b, Firestore enforcement (around 2027-01-05 if step 4 lands by
   2026-12-29).
6. `lol-docs` PR, any time before the test.

**Checks after step 4.**

- The release's `callables` check: 401 `UNAUTHENTICATED`.
- The served CSP contains the App Check origins (read-only `curl -I` of the staging site), and the
  browser console on staging shows no CSP violations.
- In a browser on `https://f1.staging.carolinaminted.net`: sign in with an emailed code, submit
  picks, open an admin screen, send a password reset to yourself.
- `node scripts/security-probe.mjs` with its debug token: P-09, P-10 and the replay case pass.
- App Check console > APIs > Cloud Firestore shows verified requests.

**Checks after step 5.** The 7b check reads `ENFORCED`; the site still works; the probe's Firestore
case, now active, passes.

**Rollback.**

- Callables: set staging to `false` in `functions/app-check.js` and release it as a normal fix. A
  web-only rollback to the previous revision does not help, because the functions stay enforced —
  the release skill's rollback options cover the web revision only.
- Firestore: runbook 7b's PATCH back to `UNENFORCED`, effective within minutes.
- Client alone refuses nothing; without enforcement a failed token fetch is harmless.

## Unverified, to settle during implementation

- The exact CSP origins for reCAPTCHA Enterprise and the App Check token endpoint.
- Resolved: replay protection (`consumeAppCheckToken` / limited-use tokens) is still beta per
  Firebase's Cloud Functions App Check page (Replay protection (beta)), checked 2026-12-21, and it
  needs the App Check Token Verifier role on the function's service account (console step 4).
- The default App Check token time-to-live.
- That Firebase recommends reCAPTCHA Enterprise over v3 for new web integrations, and that App
  Check itself has no charge.

## References

- reCAPTCHA billing: https://docs.cloud.google.com/recaptcha/docs/billing-information
- reCAPTCHA tiers: https://docs.cloud.google.com/recaptcha/docs/compare-tiers
- App Check with reCAPTCHA Enterprise (web): https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider
- `exchangeDebugToken` (v1): https://firebase.google.com/docs/reference/appcheck/rest/v1/projects.apps/exchangeDebugToken
- Runbook: `lol-docs/documentation/pen-test-console-runbook.md`, section 7
