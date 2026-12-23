# Staging security alerts ([SEC-10])

> **Staging only (`formula-fantasy-staging`).** A production version is [SEC-20]'s job. Nothing
> here may be pointed at `formula-fantasy-1`, `lights-out-league-prod` or
> `gen-lang-client-0034225567`.

Two log-based metrics, one email notification channel and two alert policies, plus Firestore delete
protection on the staging database. A person runs every command, from the root of an app-repo
checkout, signed in to gcloud as `carolinaminted@gmail.com`. Each command names its project and
account itself, so a different gcloud default cannot redirect it.

| Alert | Metric | Fires when |
|---|---|---|
| `unauthorized-admin-policy.json` | `lol_unauthorized_admin` | more than 0 `unauthorized_admin_attempt` lines in 5 minutes |
| `rate-limited-policy.json` | `lol_rate_limited` | more than 20 `rate_limited` lines in 10 minutes |

Point-in-time recovery stays **off** on staging, for cost. Production already has it. The tracker
expects all of this to stay within the free tier: the volume is a handful of log lines a month.
Cloud Monitoring pricing has changed before, so check the current pricing page if that matters.

## What the metrics key on

The functions log through `firebase-functions`'s `logger`, which writes one JSON line per call.
Cloud Logging parses that line into `jsonPayload`, so the `event` field becomes `jsonPayload.event`.

| `jsonPayload.event` | Level | Other fields | Logged by | On staging? |
|---|---|---|---|---|
| `rate_limited` | warn | `operation`, `ip`, `xForwardedFor` | `checkRateLimit` in `functions/index.js` ([SEC-05]) | Yes, already on `staging` |
| `unauthorized_admin_attempt` | warn | `action`, `uid` | `requireAdmin` in `functions/auth-guards.js` ([SEC-01]) | **Not yet.** It arrives with `feat/sec-01-admin-claim`. Until then staging's `requireAdmin` logs a plain-text error with no `event` field, and this metric stays at zero |
| `admin_action` | info | `action`, `uid`, plus the action's own fields | `auditAdminAction` ([SEC-09]) | Not yet. A record, not an alert |
| `admin_audit_write_failed` | error | `action`, `uid`, `error` | `auditAdminAction` ([SEC-09]) | Not yet |
| `registration_orphan` | error | `uid` | `registerMember` ([SEC-03], designed) | Not yet |
| `member_registered` | info | `uid` | `registerMember` ([SEC-03], designed) | Not yet. A record, not an alert |

`admin_audit_write_failed` and `registration_orphan` each deserve their own metric and policy: the
first means an admin action left no in-app record, the second means an Auth user exists with no
profile. Ready-made policies are in `optional/`; see "Optional: two more alerts" below. They are not
part of the core [SEC-10] setup.

### Assumption: Gen 2 functions log as `cloud_run_revision`

All twelve staging functions are Gen 2, and a Gen 2 function is a Cloud Run service underneath,
named with the function name lowercased (`deploy-staging.sh` relies on that). Cloud Run writes its
container output under the monitored resource `cloud_run_revision`, with the service in
`resource.labels.service_name`. The older `cloud_function` resource belongs to 1st-gen functions.
So both the metric filters and the policy filters use `resource.type="cloud_run_revision"`.

Step 0 checks this against a real log line before anything is created. If it prints anything else,
stop and change `cloud_run_revision` in the metric filters (step 1) and in each policy file's
`conditionThreshold.filter`.

The staging frontend (`lights-out-league-staging`) is also a Cloud Run service, but nginx never
writes a `jsonPayload.event` field, so it cannot match.

---

## 0. Before you start (read-only)

Confirm gcloud can act as the staging account.

```bash
gcloud auth list --filter-account=carolinaminted@gmail.com --format='value(account)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `carolinaminted@gmail.com`. If it is empty, sign in first:

```bash
gcloud auth login carolinaminted@gmail.com
```

Expected: a browser sign-in, then `You are now logged in as [carolinaminted@gmail.com].`

The policy commands are in gcloud's `alpha` component and the channel commands in `beta`. If either
is missing, gcloud offers to install it on first use; accept.

```bash
gcloud components list --filter='id:(alpha beta)' --format='table(id,state.name)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `alpha` and `beta`, both `Installed`.

Check what resource type a Gen 2 function's log lines carry. This reads one recent line from the
`sendAuthCode` function under either resource type and prints only the type.

```bash
gcloud logging read 'resource.labels.service_name="sendauthcode" OR resource.labels.function_name="sendAuthCode"' --freshness=30d --limit=1 --format='value(resource.type)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `cloud_run_revision`. Empty means `sendAuthCode` logged nothing in 30 days; try
`validateinvitationcode` / `validateInvitationCode` instead.

Check that nothing from an earlier attempt is already there.

```bash
gcloud logging metrics list --filter='name:lol_' --format='value(name)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: no output.

## 1. Create the two log-based metrics

Both are counter metrics: each matching log line adds 1.

```bash
gcloud logging metrics create lol_unauthorized_admin --description='[SEC-10] Admin callable refused for a caller without the admin claim' --log-filter='resource.type="cloud_run_revision" AND jsonPayload.event="unauthorized_admin_attempt"' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created [lol_unauthorized_admin].`

```bash
gcloud logging metrics create lol_rate_limited --description='[SEC-10] Callable refused by checkRateLimit' --log-filter='resource.type="cloud_run_revision" AND jsonPayload.event="rate_limited"' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created [lol_rate_limited].`

Verify:

```bash
gcloud logging metrics describe lol_unauthorized_admin --format='yaml(name,filter,metricDescriptor.metricKind,metricDescriptor.valueType)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: the filter above, `metricKind: DELTA`, `valueType: INT64`.

```bash
gcloud logging metrics describe lol_rate_limited --format='yaml(name,filter,metricDescriptor.metricKind,metricDescriptor.valueType)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: the same shape, with `jsonPayload.event="rate_limited"`.

A log-based metric counts only lines written after it exists. It does not backfill.

## 2. Create the email notification channel

Type the real address **at the terminal only**, in place of `you@example.com`. This repository is
public: never commit an address into this file or a policy file.

```bash
gcloud beta monitoring channels create --display-name='LOL staging alerts' --description='[SEC-10] staging security alerts' --type=email --channel-labels=email_address=you@example.com --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created notification channel [projects/formula-fantasy-staging/notificationChannels/<number>].`

Capture the channel's full name for step 3:

```bash
CHANNEL=$(gcloud beta monitoring channels list --filter='displayName="LOL staging alerts"' --format='value(name)' --project formula-fantasy-staging --account carolinaminted@gmail.com); echo "$CHANNEL"
```

Expected: exactly one line, `projects/formula-fantasy-staging/notificationChannels/<number>`. Two
lines means the channel was created twice; delete the extra one (see Rollback) before going on.

Verify:

```bash
gcloud beta monitoring channels describe "$CHANNEL" --format='yaml(displayName,type,enabled)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `type: email`, `enabled: true`.

## 3. Create the two alert policies

The committed policy files carry the placeholder `notificationChannels/CHANNEL_ID`. Fill it in a
scratch copy outside the repo, so the real channel number never lands in a tracked file.

```bash
WORK=$(mktemp -d); echo "$WORK"
```

Expected: a path under your temp directory.

```bash
sed "s#projects/formula-fantasy-staging/notificationChannels/CHANNEL_ID#$CHANNEL#" monitoring/unauthorized-admin-policy.json > "$WORK/unauthorized-admin-policy.json"
```

Expected: no output.

```bash
sed "s#projects/formula-fantasy-staging/notificationChannels/CHANNEL_ID#$CHANNEL#" monitoring/rate-limited-policy.json > "$WORK/rate-limited-policy.json"
```

Expected: no output.

```bash
grep -h 'notificationChannels/' "$WORK"/*.json
```

Expected: two lines, each with the channel number from step 2 and neither with `CHANNEL_ID`.

```bash
gcloud alpha monitoring policies create --policy-from-file="$WORK/unauthorized-admin-policy.json" --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created alert policy [projects/formula-fantasy-staging/alertPolicies/<number>].`

```bash
gcloud alpha monitoring policies create --policy-from-file="$WORK/rate-limited-policy.json" --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created alert policy [projects/formula-fantasy-staging/alertPolicies/<number>].`

If a create is rejected over the condition's filter, the likeliest cause is that a metric created
seconds ago has not propagated to Cloud Monitoring yet. Wait a few minutes after step 1 and retry.

The policies deliberately leave out `evaluationMissingData`. With `duration: 0s` (alert on the first
match) Cloud Monitoring rejects it: `evaluation_missing_data ... must have a non-zero duration`
(seen on 2026-12-10). `autoClose` closes the incident instead.

Verify:

```bash
gcloud alpha monitoring policies list --filter='displayName:"LOL staging"' --format='table(name.basename(),displayName,enabled,notificationChannels.len():label=CHANNELS)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: two rows, `LOL staging: unauthorized admin attempt` and `LOL staging: rate limit tripped
more than 20 times`, both `True`, each with 1 channel.

## 4. Turn on Firestore delete protection

This only blocks deleting the `(default)` database itself. Reads, writes, deploys and re-seeding are
unaffected. It reverses the earlier "off on purpose" choice recorded in
`lol-docs/STAGING_ENVIRONMENT_SUMMARY.md`; update that line once this is done.

Current state first:

```bash
gcloud firestore databases describe --database='(default)' --format='value(deleteProtectionState,pointInTimeRecoveryEnablement)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected now: `DELETE_PROTECTION_DISABLED` and `POINT_IN_TIME_RECOVERY_DISABLED`.

```bash
gcloud firestore databases update --database='(default)' --delete-protection --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: the updated database printed, including `deleteProtectionState: DELETE_PROTECTION_ENABLED`.

Verify:

```bash
gcloud firestore databases describe --database='(default)' --format='value(deleteProtectionState,pointInTimeRecoveryEnablement)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `DELETE_PROTECTION_ENABLED` and `POINT_IN_TIME_RECOVERY_DISABLED`. PITR stays off.

## 5. Read-only check of the whole setup

```bash
gcloud logging metrics list --filter='name:lol_' --format='table(name,filter)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `lol_rate_limited` and `lol_unauthorized_admin`.

```bash
gcloud alpha monitoring policies list --filter='displayName:"LOL staging"' --format='value(displayName,conditions[0].conditionThreshold.filter)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: two policies, each filter naming its `logging.googleapis.com/user/lol_...` metric.

```bash
gcloud beta monitoring channels list --format='table(name.basename(),displayName,type,enabled)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: one `LOL staging alerts` email channel, enabled.

## 6. Fire a test alert, then clean up

Both tests run against staging callables from your own terminal. They change no league data.

### 6a. Rate-limited test (works today)

`validateInvitationCode` allows 5 calls per IP per 10 minutes. Call it 26 times with a code that
does not exist: 5 come back `404` (not found), 21 come back `429` (rate limited), and 21 is more
than the threshold of 20.

Side effect: your IP cannot validate an invitation code on staging for the next 10 minutes. The
limiter's counter document (`rate_limits_ip/validate_invitation_<ip>`) expires by itself.

```bash
for i in $(seq 1 26); do curl -s -o /dev/null -w '%{http_code}\n' -X POST 'https://us-central1-formula-fantasy-staging.cloudfunctions.net/validateInvitationCode' -H 'Content-Type: application/json' -d '{"data":{"code":"SEC10-ALERT-TEST"}}'; done | sort | uniq -c
```

Expected: `5 404` and `21 429`. If [SEC-06] App Check enforcement is already on for this callable,
every call fails earlier (`401`) and nothing is logged; run the test before enforcing, or with an
App Check debug token.

Confirm the lines reached Logging:

```bash
gcloud logging read 'jsonPayload.event="rate_limited"' --freshness=15m --limit=30 --format='value(timestamp,resource.type,jsonPayload.operation)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: 21 lines, `cloud_run_revision`, operation `validate_invitation`.

Then wait. Log-based metrics lag by a minute or two and the condition evaluates over its window, so
allow up to about 10 minutes. Expected: an email titled from the policy's subject, and an open
incident in the console under Monitoring > Alerting > Incidents.

### 6b. Unauthorized-admin test (needs [SEC-01] on staging)

Until `feat/sec-01-admin-claim` is deployed to staging, this produces no `unauthorized_admin_attempt`
line and the alert cannot fire. Run it after that deploy.

You need a staging test account that is **not** an admin. If it were one, `manualLeaderboardSync`
would actually run a full recalculation on staging (harmless, but not the test).

```bash
API_KEY=$(grep '^VITE_FIREBASE_API_KEY=' .env.staging | cut -d= -f2-); echo "${API_KEY:0:6}..."
```

Expected: the first characters of staging's public web API key.

```bash
printf 'Test member email: '; read -r TEST_EMAIL; printf 'Password: '; read -rs TEST_PASSWORD; echo
```

Expected: the prompts; the password is not echoed.

```bash
ID_TOKEN=$(TEST_EMAIL="$TEST_EMAIL" TEST_PASSWORD="$TEST_PASSWORD" python3 -c 'import json,os; print(json.dumps({"email":os.environ["TEST_EMAIL"],"password":os.environ["TEST_PASSWORD"],"returnSecureToken":True}))' | curl -s "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$API_KEY" -H 'Content-Type: application/json' -H 'Referer: https://f1.staging.carolinaminted.net/' --data-binary @- | python3 -c 'import json,sys; print(json.load(sys.stdin)["idToken"])'); echo "${#ID_TOKEN} chars"
```

Expected: a length in the high hundreds. A Python `KeyError` means sign-in failed; the `Referer`
header is there so this still works once [SEC-14] restricts the API key to the staging origin.

```bash
curl -s -X POST 'https://us-central1-formula-fantasy-staging.cloudfunctions.net/manualLeaderboardSync' -H "Authorization: Bearer $ID_TOKEN" -H 'Content-Type: application/json' -d '{"data":{}}'; echo
```

Expected: `{"error":{"message":"Only admins can do this.","status":"PERMISSION_DENIED"}}`.

```bash
gcloud logging read 'jsonPayload.event="unauthorized_admin_attempt"' --freshness=15m --limit=5 --format='value(timestamp,resource.type,jsonPayload.action)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: one line, `cloud_run_revision`, action `manual_leaderboard_sync`. Then, within about 5 minutes, the
email and an open incident.

### 6c. Clean up after the tests

```bash
unset ID_TOKEN TEST_PASSWORD TEST_EMAIL API_KEY
```

Expected: no output.

The incidents close themselves 30 minutes after the condition clears (`autoClose: 1800s`); nothing
else to remove. To close one sooner, use the console's Incidents page.

## Optional: two more alerts

Create these once the code that logs them is on staging: [SEC-09] for `admin_audit_write_failed`,
[SEC-03] for `registration_orphan`. Either one firing means a real inconsistency to repair by hand,
so both alert on any occurrence and are marked `ERROR`.

```bash
gcloud logging metrics create lol_admin_audit_write_failed --description='[SEC-10] Admin action ran but its admin_logs row was not written' --log-filter='resource.type="cloud_run_revision" AND jsonPayload.event="admin_audit_write_failed"' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created [lol_admin_audit_write_failed].`

```bash
gcloud logging metrics create lol_registration_orphan --description='[SEC-10] registerMember left an Auth user with no profile' --log-filter='resource.type="cloud_run_revision" AND jsonPayload.event="registration_orphan"' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created [lol_registration_orphan].`

Fill the channel the same way as step 3 (`$CHANNEL` and `$WORK` must still be set, or set them again):

```bash
sed "s#projects/formula-fantasy-staging/notificationChannels/CHANNEL_ID#$CHANNEL#" monitoring/optional/admin-audit-write-failed-policy.json > "$WORK/admin-audit-write-failed-policy.json"
```

```bash
sed "s#projects/formula-fantasy-staging/notificationChannels/CHANNEL_ID#$CHANNEL#" monitoring/optional/registration-orphan-policy.json > "$WORK/registration-orphan-policy.json"
```

```bash
gcloud alpha monitoring policies create --policy-from-file="$WORK/admin-audit-write-failed-policy.json" --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created alert policy [...]`.

```bash
gcloud alpha monitoring policies create --policy-from-file="$WORK/registration-orphan-policy.json" --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Created alert policy [...]`.

No safe synthetic trigger exists for either: both need a Firestore write to fail mid-flight. Verify
them with the step 5 list commands only.

## 7. Rollback

Delete in this order: policies, then the channel (a channel still referenced by a policy will not
delete), then the metrics. Each delete asks for confirmation; answer `y`.

List the policies to delete:

```bash
gcloud alpha monitoring policies list --filter='displayName:"LOL staging"' --format='value(name)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: one `projects/formula-fantasy-staging/alertPolicies/<number>` per policy created.

Delete each one, pasting a name from that list:

```bash
gcloud alpha monitoring policies delete projects/formula-fantasy-staging/alertPolicies/POLICY_NUMBER --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Deleted [projects/formula-fantasy-staging/alertPolicies/POLICY_NUMBER].`

```bash
gcloud beta monitoring channels delete "$CHANNEL" --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Deleted [projects/formula-fantasy-staging/notificationChannels/<number>].` If `$CHANNEL`
is no longer set, rerun the capture command from step 2 first.

```bash
gcloud logging metrics delete lol_unauthorized_admin --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Deleted [lol_unauthorized_admin].`

```bash
gcloud logging metrics delete lol_rate_limited --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: `Deleted [lol_rate_limited].` Repeat for `lol_admin_audit_write_failed` and
`lol_registration_orphan` if you created them.

```bash
gcloud firestore databases update --database='(default)' --no-delete-protection --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: the updated database printed, including `deleteProtectionState: DELETE_PROTECTION_DISABLED`.

```bash
rm -r "$WORK"
```

Expected: no output. The scratch copies hold only the channel number, but there is no reason to keep them.

Confirm nothing is left:

```bash
gcloud logging metrics list --filter='name:lol_' --format='value(name)' --project formula-fantasy-staging --account carolinaminted@gmail.com
```

Expected: no output.
