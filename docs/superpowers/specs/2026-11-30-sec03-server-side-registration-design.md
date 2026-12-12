# [SEC-03] Server-side registration — design

Date: 2026-11-30. Status: approved in brainstorming, awaiting written-spec review.
Branch: `feat/sec-03-register-member`, cut from `feat/sec-01-admin-claim` (`5c26bf7`).
Tracker: `[SEC-03]`, child of `[SEC-00]` (pen-test readiness). Covers `[S2B-01]` code side and `[M-7]`.

## Problem

Account creation happens in the browser. `components/AuthScreen.tsx` calls
`createUserWithEmailAndPassword`, then `createUserProfileDocument` writes `users/{uid}`,
`public_users/{uid}` and marks `invitation_codes/{code}` used under a rule that lets any signed-in
user flip any code to `used`. The invitation and email-code callables only return `{valid: true}`;
nothing on the server ties an account to a valid invite or a verified email, so anyone with the
public web config can create an account directly against Firebase Auth. Invitation codes are
generated client-side with `Math.random`. `validateInvitationCode` moves a code to `reserved` for
whoever asks, and `sendAuthCode` will email a code to any address.

## Decisions (user, 2026-11-30)

1. **Proof of a verified email** carries to the final step by marking the verification record
   `verified` with a 30-minute window, not by deleting it on a match. The sign-up screens are
   unchanged.
2. **Invitations lock to the first email** that requests a code with them. One invite cannot be
   used to send verification email to many addresses. An admin fixes a mistyped email by deleting
   the code and issuing a new one; there is no automatic expiry.
3. **`registerMember` creates the Auth user with the Admin SDK**, and the client then signs in with
   the password. No custom tokens (they would need a `signBlob` IAM grant) and no blocking
   functions (they would need an Identity Platform upgrade).

## Server

All callables keep their existing per-IP `checkRateLimit` and return one generic message for
anything invitation- or code-related, so a caller cannot tell "does not exist" from "used" from
"locked to someone else".

### `validateInvitationCode {code}` — now read-only

- `active` or `reserved` → `{ valid: true }`. Anything else → `HttpsError('not-found', 'Invalid or used invitation code.')`.
- Writes nothing. (Today it sets `status: 'reserved'`, which lets any holder of a code burn it.)

### `sendAuthCode {email, invitationCode}`

- Email normalised with `normalizeEmail` (as today). Missing or invalid invitation → the generic
  invitation error.
- One transaction on `invitation_codes/{invitationCode}`, decided by `invite-state.js` (below):
  - `active`, or `reserved` with no `reservedEmail` (legacy) → lock: `status: 'reserved'`,
    `reservedEmail: email`, `reservedAt: serverTimestamp()`.
  - `reserved` with `reservedEmail === email` → allow, no write.
  - anything else → the generic invitation error.
- The existing per-email 60-second throttle and IP rate limit stay.
- The code is `crypto.randomInt(100000, 1000000).toString()`.
- The demo-mode branch that returns the code (`ENABLE_DEMO_MODE`) is deleted.

### `verifyAuthCode {email, code}`

`functions/auth-code.js` `evaluateCodeAttempt` changes:

- Match → `{ valid: true, action: 'verify' }`; the caller writes `verified: true`,
  `verifiedAt: serverTimestamp()`, `expiresAt: now + 30 min` (the registration window), clears
  `failedAttempts` and stores `tokenHash` (see below).
- Record already `verified`, unexpired, right code → `{ valid: true, action: 'reissue' }` (a repeat
  check, e.g. after a double tap): a fresh `tokenHash` replaces the old one; the window is not
  extended.
- Expired (verified or not) → delete, `Code expired`.
- Wrong code, verified or not → increment, delete at `MAX_FAILED_ATTEMPTS` (5). A verified record
  counts misses too, because each right code mints a token.

**Verification token** (user decision, 2026-12-04). Without it, anyone holding the invite code and
the email could call `registerMember` during the 30-minute window and set the password. On
`verify` and `reissue`, `verifyAuthCode` mints 128 random bits, stores only their SHA-256 as
`tokenHash` on the record, and returns the token as `{ valid: true, verificationToken }`. The
sign-up form keeps it in memory and sends it to `registerMember`, which compares hashes with
`crypto.timingSafeEqual`. The 6-digit code is not re-checked at registration.

### `registerMember` (new) `{email, invitationCode, password, firstName, lastName, displayName, verificationToken}`

Unauthenticated. Own rate-limit bucket `register_member`, 5 per 600 s per IP.

1. **Validate** with `functions/registration-validation.js`, a server copy of the rules in
   `services/validation.ts`, values trimmed first:
   - `displayName`: 3–20 characters, `/^[a-zA-Z0-9 _\-\.]+$/`, and the same `BLOCKED_SUBSTRINGS`,
     `BLOCKED_WORDS` and camel-case `toWords` split as `validateDisplayName`.
   - `firstName`, `lastName`: 1–50 characters, `/^[a-zA-ZÀ-ÿ '.\-]+$/` (`validateRealName`).
   - `password`: a string of length ≥ 6 (Firebase's minimum; the project password policy still
     applies inside `createUser`).

   The lists and regexes are copied, not shared (the client is TypeScript under Vite, functions are
   CommonJS); a test asserts the server copy rejects the same sample names the client rejects.
   Failure → `invalid-argument` naming the field. Store the trimmed values.
2. **Check** (reads): `email_verifications/{email}` is `verified`, unexpired and its `tokenHash`
   matches `verificationToken`, else
   `failed-precondition` "Your verification expired. Request a new code."; the invite is `reserved`
   with `reservedEmail === email`, else the generic invitation error.
3. **Create** `admin.auth().createUser({ email, password, displayName, emailVerified: true })`.
   `auth/email-already-exists` → `already-exists` "This email is already registered. Sign in
   instead." (Shown only after the email was proven, so it reveals nothing to a non-owner.)
4. **Commit** one transaction: re-read the invite and require it still `reserved` for this email;
   write `users/{uid}` and `public_users/{uid}` in today's shape (see below); set the invite
   `status: 'used'`, `usedBy: uid`, `usedByEmail: email`, `usedAt`; delete
   `email_verifications/{email}`.
5. If step 4 throws: `admin.auth().deleteUser(uid)`. If that also throws, log
   `logger.error('registration_orphan', { event: 'registration_orphan', uid })` and still return
   `internal`.
6. Return `{ ok: true }`. Log `logger.info('member_registered', { event, uid })`.

Document shapes (unchanged from `createUserProfileDocument`):

- `users/{uid}`: `displayName`, `email`, `firstName`, `lastName`, `duesPaidStatus: 'Unpaid'`, `createdAt`.
- `public_users/{uid}`: `displayName`, `totalPoints: 0`, `rank: 999`,
  `breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 }`.

**Race safety without a "claiming" state:** an invite can be locked to only one email, and Firebase
Auth refuses a duplicate email, so two concurrent registrations cannot both succeed. The
transaction in step 4 is the final guard.

### `createInvitationCodes` (new, admin) `{count}`

- `requireAdmin(request, 'create_invitation_codes')`. `count` an integer 1–50, else `invalid-argument`.
- Codes `LOL-XXXX-XXXX`, each `X` from `A–Z0–9` via `crypto.randomInt` (same format admins see today).
- Each written with `docRef.create({ code, status: 'active', createdAt, createdBy: uid })`;
  `create()` refuses an existing ID, so a collision retries with a new code (bounded, 5 tries).
- Audit with SEC-01's `logAdminActionServer` and `logger.info('admin_action', …)`, action
  `create_invitation_codes`. When `[SEC-09]` merges, switch to its `auditAdminAction` helper (one line).
- Returns `{ codes: string[] }`.

### New modules

| File | Purpose |
|---|---|
| `functions/registration-validation.js` | Field rules for `registerMember`. Pure. |
| `functions/invite-state.js` | `evaluateInvite(inviteDocData, email)` → `{ action: 'lock' \| 'allow' \| 'deny' }`. Pure. Used by `sendAuthCode`; `registerMember` checks the stricter "reserved for this email". |
| `functions/invitation-codes.js` | Code generator and the `create()`-with-retry writer. |

`functions/index.js` wires the callables. `functions/deploy-targets.js` adds `registerMember` and
`createInvitationCodes` to the callable lists (the `[SEC-15]` remainder for this item).

## Client

### `components/AuthScreen.tsx`

Same four steps and look.

- **Invitation step:** unchanged (the server check is now read-only).
- **Email step:** remove the `fetchSignInMethodsForEmail` "account already exists" pre-check — with
  email enumeration protection on it always returns empty, and without it it is an enumeration
  leak. Send `{ email, invitationCode }` to `sendAuthCode`.
- **Code step:** unchanged.
- **Details step:** replace `createUserWithEmailAndPassword` + `createUserProfileDocument` +
  `deleteUser` rollback with `registerMember(...)`, then `signInWithEmailAndPassword(auth, email,
  password)` and the existing `SESSION_STORAGE_KEY` prime. `already-exists` switches to the login
  view with the email prefilled. Drop now-unused imports.
- Remove the `VITE_API_BASE_URL` branches in these three handlers (the REST API is retired; the
  variable is set nowhere).

### `services/firestoreService.ts`

- Delete `createUserProfileDocument` (no other caller).
- `createInvitationCode` and `createBulkInvitationCodes` become wrappers over the
  `createInvitationCodes` callable via `getCallable`. Keep their signatures if the admin page's
  calls allow; otherwise adjust the page.
- `deleteInvitationCode`, `reserveInvitationCode` (the admin's free-text `reservedFor` label) and
  `clearReservation` stay direct admin writes. `reservedFor` is unrelated to `reservedEmail`.
- `types.ts` `InvitationCode` gains `reservedEmail?: string` and `reservedAt?`.

### `App.tsx`

The profile listener's comment (around line 542) says a new signup reaches it before
`createUserProfileDocument` has written the document. With `registerMember` the documents exist
before the client signs in; update the comment. Keep the listener and its grace period, which still
cover a slow first snapshot.

### `components/AdminInvitationPage.tsx`

Same buttons, now on the wrappers. Show `reservedEmail` on locked codes so an admin can see who
holds a code and reissue it after a typo.

## Errors

| Situation | Response |
|---|---|
| Invite missing, used, or locked to another email | generic "Invalid or used invitation code." |
| Email code wrong / expired / too many attempts | unchanged messages from `evaluateCodeAttempt` |
| Field fails validation | `invalid-argument` naming the field |
| Verification window expired at `registerMember` | `failed-precondition`, "request a new code" |
| Email already registered | `already-exists`, "sign in instead" |
| Anything else | `internal`; cause in the server log |

## Out of scope

- Rules changes. Closing the loose `invitation_codes` update rule and the `users` create rule is
  `[SEC-02]`/`[SEC-08]`; this item makes the client stop needing them.
- Console toggles (sign-up off, email enumeration protection) — `[SEC-14]`, a human step.
- App Check on these callables — `[SEC-06]`.
- Cleaning stale `reserved` codes or adding expiry (decision 2).

## Rollout

1. Nothing merges to `staging` before the HO-2 release ships; merge order with the other SEC
   branches is decided then (this branch carries SEC-01).
2. Staging: one `./deploy-staging.sh` ships functions and client together. A browser on the old
   client calling `sendAuthCode` without an invite gets the generic error; off-season sign-ups are
   about zero, accepted.
3. `[SEC-14]` (user, console): Auth → Settings → User actions → turn off sign-up; turn on email
   enumeration protection. The Admin SDK `createUser` ignores the sign-up toggle.
4. Existing `reserved` codes have no `reservedEmail` and count as `active`; no data migration.
5. Production rides with SEC-01 and `[C-1]`; `createInvitationCodes` needs the admin claim, so
   `[SEC-20]`'s production claims bootstrap comes first.

## Testing

No emulators (user decision).

- `functions/test/`: `registration-validation`, `invite-state`, `evaluateCodeAttempt` changes
  (verify window, repeat check, expiry of a verified record), `invitation-codes` (format,
  alphabet, collision retry), and the callable wiring with Firestore and Auth stubbed as SEC-01's
  tests do.
- `npm run lint` (tsc) and `npm test` at the root; `npm --prefix functions test`.
- Probe additions on `feat/sec-13-security-probe`: `sendAuthCode` without an invite is refused;
  `validateInvitationCode` does not change state; a second email cannot use a locked invite;
  browser `signUp` is refused once the console toggle is off.
- Manual on staging after deploy: fresh-invite sign-up end to end; typo'd email then admin
  reissue; duplicate email; expired verification window.
