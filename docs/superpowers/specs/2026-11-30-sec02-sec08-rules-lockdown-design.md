# [SEC-02] + [SEC-08] Firestore rules lockdown — design

Date: 2026-11-30. Status: approved in brainstorming, awaiting written-spec review.
Branch: `feat/sec-02-rules`, cut from `feat/sec-01-admin-claim` (`5c26bf7`).
Tracker: `[SEC-02]` (P0) and `[SEC-08]` (P1), children of `[SEC-00]`. Also closes `[L-5]` (the
`rank == 999` sentinel).

## Problem

On `5c26bf7`, `firestore.rules`:

- `isAdmin()` reads `users/{uid}.isAdmin` with `get()`. The `users` create rule never checks that
  field and the owner update guard uses `changedKeys()`, which ignores an *added* key, so any member
  can make themselves an admin (Critical C1, rules side).
- `userPicks` and `public_users` are world-readable; `userPicks` takes unconstrained owner writes
  that the scorer trusts (C2, rules side; `[C-1]` moves member writes to `submitPicks`).
- "Signed in" means any Firebase Auth account, including the leftover login of a purged member
  (`purgeUserData` deletes documents, not the Auth user) or a registration orphan.
- `dues_payments`, `admin_logs`, `invitation_codes` and the system collections are looser than the
  code that writes them needs (`[SEC-08]`).

## Decisions (user, 2026-11-30)

1. **Testing:** the Firebase Rules API `test` method (`projects.test`), driven by a repo script.
   It evaluates a ruleset source against test cases server-side: nothing is deployed, no data is
   read or written. No emulators.
2. **Member gate:** `isMember()` = signed in **and** `users/{uid}` exists, used wherever the rules
   now say `isSignedIn()` for member reads.
3. **Two phases:** B1 needs only SEC-01 and ships with it; B2 follows once `[C-1]` and `[SEC-03]`
   are live on staging. Both are commits on this branch.

## Helpers (both phases)

```
isSignedIn()   request.auth != null
isAdmin()      isSignedIn() && request.auth.token.admin == true          // no get()
isMember()     isSignedIn() && exists(/databases/$(database)/documents/users/$(request.auth.uid))
isOwner(uid)   isSignedIn() && request.auth.uid == uid
validDisplayName(v)
               v is string && v.size() >= 3 && v.size() <= 20
               && v.matches('^[a-zA-Z0-9 _.-]+$')
               && !v.lower().matches('.*(fuck|shit|cunt|bitch|asshole|pussy|nigger|faggot|whore).*')
               && !v.lower().matches('(.*[^a-z0-9])?(admin|administrator|mod|moderator|system|root|support|piss|dick|cock|slut)([^a-z0-9].*)?')
validRealName(v)
               v is string && v.size() >= 1 && v.size() <= 50
               && v.matches('^[a-zA-Z\\x{00C0}-\\x{00FF} \'.-]+$')
```

The lists match `services/validation.ts` (`BLOCKED_SUBSTRINGS`, `BLOCKED_WORDS`). **Known gap,
accepted:** rules cannot split camel case, so `SysAdmin` passes the rules though the client's
`toWords` refuses it. The client trims names before writing; the rules do not trim (spaces are in
the allowed charset), so a direct write can store a name with leading or trailing spaces inside the
length bounds — cosmetic, accepted. The regex escapes (`\\x{00C0}`, `\'`) are written for the rules
string syntax and are proven by the Rules API cases, not by inspection.

`users/{uid}.isAdmin` stays as a display-only mirror written by `setAdminRole` (Admin SDK); no rule
reads it.

## Phase B1

| Path | Read | Write |
|---|---|---|
| `users/{uid}` | `isOwner(uid) \|\| isAdmin()` | **create** (until B2): `isOwner(uid)`, `keys().hasOnly([displayName, email, firstName, lastName, duesPaidStatus, createdAt])`, `duesPaidStatus == 'Unpaid'`, `email == request.auth.token.email`, `createdAt == request.time`, `validDisplayName`, `validRealName` ×2. **update, owner:** `diff(resource.data).affectedKeys().hasOnly([displayName, firstName, lastName, dismissedAnnouncements])`, each changed name valid, `dismissedAnnouncements is list`. **update, admin:** `!affectedKeys().hasAny([isAdmin, email, createdAt])`. **delete:** admin. |
| `users/{uid}/donations/{id}` | owner or admin | `false` (no client writer) |
| `public_users/{uid}` | `isMember()` | **create** (until B2): `isOwner(uid)`, `keys().hasOnly([displayName, totalPoints, rank, breakdown])`, `totalPoints == 0`, `rank == 999`, `breakdown is map`, `validDisplayName`; or `isAdmin()`. **update, owner:** `affectedKeys().hasOnly([displayName, photoURL])`, `validDisplayName` if changed, `photoURL` string ≤ 500 if changed. **update/delete, admin:** allowed. |
| `userPicks/{uid}` | `isMember()` | `isOwner(uid) \|\| isAdmin()` (until B2) |
| `app_state/{document=**}` | `isMember()` | admin |
| `app_state/maintenance` | `true` | admin |
| `season_config/{doc}` | `isMember()` | `false` |
| `season_archives/{seasonId}` and `/{document=**}` | `isMember()` | `false` |
| `career_stats/{uid}` | `isMember()` | create/update `false`; delete admin |
| `season_ops/{seasonId}` | admin | `false` |
| `dues_payments/{id}` | `isAdmin() \|\| resource.data.uid == request.auth.uid` (signed in) | **create:** `isSignedIn()`, `uid == request.auth.uid`, `userEmail == request.auth.token.email`, `keys().hasOnly([uid, userEmail, amount, season, memo, status, timestamp])`, `amount is number && amount > 0 && amount <= 1000`, `status == 'initiated'`, `memo is string && memo.size() <= 120`, `season is string`, `timestamp == request.time`. **update/delete:** admin. (B2 tightens create from `isSignedIn()` to `isMember()`.) |
| `admin_logs/{id}` | admin | **create:** `isAdmin()`, `adminId == request.auth.uid`, `keys().hasOnly([adminId, adminName, eventId, eventName, action, changes, timestamp])`, `timestamp == request.time`. **update/delete:** `false`. (Server rows from `logAdminActionServer` bypass rules.) |
| `invitation_codes/{code}` | admin | **admin:** create/update/delete (the client still generates codes until `[SEC-03]`). **member used-update** (until B2): `isSignedIn()`, `resource.data.status in ['active', 'reserved']`, `affectedKeys().hasOnly([status, usedBy, usedByEmail, usedAt])`, `request.resource.data.status == 'used'`, `usedBy == request.auth.uid`. |
| `email_verifications/{id}`, `rate_limits/{id}`, `rate_limits_ip/{id}` | admin | create/update `false`; **delete admin** (the Database Manager is how an admin clears a member's lockout; user accepted 2026-11-30) |

No catch-all match: anything unlisted stays denied.

B1 closes: self-made admin (rules no longer trust the field, and the field cannot be added), public
reads of picks and the leaderboard, every `[SEC-08]` loophole, and orphan reads from the stock
client (a login with no `users` doc). B1 does not close self-enrollment: B1's `users` create needs
no invite, so a stranger or a leftover login can still create a `users` doc and read as a member.
B2 closes it, after which leftover logins and strangers cannot become members.

## Phase B2

- `users` create: `false` (`registerMember` writes it).
- `public_users` create: `false` for clients, admin included (server only); the `rank == 999`
  sentinel is gone (`[L-5]`).
- `userPicks` write: `isAdmin()` only. Members write through `submitPicks`; admin on-behalf edits
  (`AdminUserProfileView`) keep their direct write.
- `invitation_codes`: create `false` (`createInvitationCodes` callable); the member used-update
  rule is deleted. Admin read/update/delete stay (reserve label, delete, reissue).
- `dues_payments` create: `isMember()` in place of `isSignedIn()`, so a self-created Auth account
  with no `users` doc cannot add `initiated` rows.

## Client facts the rules rely on (verified 2026-11-30 on `5c26bf7`)

- Owner writes to `users`: `updateUserProfile` (`EditProfileForm`: `displayName`, `firstName`,
  `lastName`, and an unchanged `email`, which `affectedKeys()` ignores) and
  `dismissAnnouncementForUser` (`arrayUnion` on `dismissedAnnouncements`). `updateUserProfile` also
  updates `public_users.displayName`.
- `photoURL` has no client writer today; the rule keeps the owner able to set it.
- `logDuesPaymentInitiation` writes exactly the `dues_payments` keys above with
  `serverTimestamp()`.
- `logAdminAction` call sites (`AdminUserProfileView`, `ResultsManagerPage` ×3) send `adminId`,
  `adminName`, `eventId`, `eventName`, `action`, `changes`; the service adds `timestamp`. One
  fallback, `adminId: adminUser?.uid || 'unknown_admin'`, would now be refused; `logAdminAction`
  already swallows errors, so the admin action still completes and only that row is lost.
- `setAdminRole` (callable) sets the claim and the `isAdmin` mirror; the client no longer writes
  `isAdmin`.
- Only `app_state/maintenance` must be readable signed-out.

## Test harness

- `scripts/rules-cases.mjs`: rows of `[name, role, method, path, incoming, existing, expect]`.
  Roles: `anon`; `member` (uid `m1`, token email); `other` (uid `m2`); `admin` (uid `a1`, claim
  `admin: true`); `orphan` (signed in as `o1`, no `users` doc). `exists()` on `users/{uid}` is
  mocked true for `member`, `other`, `admin`, false for `orphan`.
- `scripts/rules-test.mjs`: reads `firestore.rules`, expands the cases into Rules API
  `TestCase`s, POSTs to `https://firebaserules.googleapis.com/v1/projects/formula-fantasy-staging:test`
  with a token from `gcloud auth print-access-token --account <account>`, prints a pass/fail table,
  exits 1 on any mismatch. Project hardcoded (used for quota and permission only). `--account`
  required; the user runs it as `carolinaminted@gmail.com` (`jhh@carolinaminted.net` lacks
  `serviceusage.services.use` on staging).
- The exact `TestCase` JSON shape — where `request.resource` goes, how `request.time` and
  timestamp values are written, the `functionMocks` form — is **unverified**; the plan's first task
  is a two-case spike against the real API before any case list is written.
- Coverage: every row of the B1 table, allow and deny, including the C1 attacks (owner adds
  `isAdmin` on create and on update), orphan reads, cross-member writes, and the SEC-08 schema
  edges. B2's commit flips the affected cases.
- Not in CI: it needs a Google credential, which `[SEC-17]` keeps out of CI.

## Rollout

1. **B1, staging:** with SEC-01's merge, in the same `./deploy-staging.sh` (it deploys rules,
   indexes, functions and frontend together). Staging already has the admin claim bootstrapped.
   Before deploying, confirm the E2E bot and probe accounts have `users` documents (`isMember()`).
   After: the security probe (the self-made-admin and public-read cases should flip to pass), the
   E2E journeys, and the manual checks below.
2. **B1, production:** `[SEC-20]`'s production admin-claims bootstrap must run **before**
   `./deploy-prod-rules.sh`, or every production admin loses admin in the rules at once.
   `deploy-prod-rules.sh` already refuses a ruleset staging is not serving.
3. **B2, staging:** after `[C-1]` and `[SEC-03]` are deployed and verified on staging.
4. **B2, production:** only once the `submitPicks` / `registerMember` client is what members load.
   An old cached client's direct pick write would be refused; off-season this is accepted.

Manual checks after each staging deploy:

- Admin: results entry; cancel and restore an event; dues toggle; invitation create, reserve,
  delete; on-behalf picks; a Database Manager edit.
- Member: edit profile; dismiss an announcement; log a dues payment; view leaderboard, picks
  history, Hall of Fame (archives).

## Out of scope

- Deleting the Auth user on purge (decision 2 chose the rules gate instead).
- App Check enforcement on Firestore (`[SEC-06]`).
- Changes to the client beyond what `[C-1]` and `[SEC-03]` already make.
