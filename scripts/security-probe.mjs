#!/usr/bin/env node
//
// Security regression probe for STAGING ([SEC-13]). It attempts every operation a member or an
// anonymous caller must not be able to perform and reports PASS when the attempt is refused.
//
// Usage:
//   scripts/security-probe.mjs [--with-rate-limit] [--with-email] [--pending=<items>|all] [--json] [--list]
//
// --list prints every case with the deploy it waits on and exits before any network request.
// --pending=SEC-03,B1,B2,SEC-14,SEC-06,SEC-06-FS,SEC-26,SEC-27,SEC-33,SEC-22,SEC-24 (or all) names deploys that have not landed yet: a case tagged with
// one of them that fails reports XFAIL, "expected FAIL (pending <item>)", and does not fail the
// run. A tagged write that a non-admin could not undo if it were accepted is not attempted while
// its deploy is pending. Without the flag every case is held to its post-deploy expectation.
// --with-email opts in to the sendAuthCode cases: they mail the bot's own mailbox (sub-addresses of
// PROBE_MEMBER_EMAIL) and use this IP's whole sendAuthCode budget on staging (3 per 10 minutes).
//
// It speaks raw HTTP (Identity Toolkit, Firestore REST, the callable protocol) rather than the web
// SDK, because the SDK cannot forge X-Forwarded-For or omit an App Check token.
//
// Pinned to formula-fantasy-staging with no override: these are hostile writes, and there is no
// project where running them by accident would be acceptable.
//
// Identity. With PROBE_MEMBER_EMAIL / PROBE_MEMBER_PASSWORD in .env.probe.local (gitignored) it
// signs in as that non-admin member. Without them it tries to self-register a throwaway account,
// which works only while client sign-up is still open (itself a finding); the account is deleted
// at the end. PROBE_APPCHECK_DEBUG_TOKEN, once App Check is enforced, is exchanged for a token and
// sent on every request except the one that checks a missing token is refused, so a denial is
// always the rule under test and never App Check answering first.
//
// Optional, also in .env.probe.local. PROBE_INVITE_CODE is an invitation an admin issued for the
// probe alone; the probe cannot create one, and without it the invitation cases skip.
// PROBE_ORPHAN_EMAIL / PROBE_ORPHAN_PASSWORD is a login with no users doc, for the isMember() cases
// once client sign-up is closed; until then the throwaway account from the sign-up case stands in.
//
// A forbidden write that succeeds is undone straight away. Anything that could not be undone is
// listed under LEFTOVER. Exit code 1 on any FAIL, ERROR or LEFTOVER.

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const STAGING_PROJECT = 'formula-fantasy-staging';
const WEB_ORIGIN = 'https://f1.staging.carolinaminted.net';
const { SEASON_CALLABLES } = createRequire(import.meta.url)('../functions/deploy-targets.js');
const ADMIN_CALLABLES = ['manualLeaderboardSync', 'setAdminRole', ...SEASON_CALLABLES];

const USAGE = 'usage: scripts/security-probe.mjs [--with-rate-limit] [--with-email] [--pending=<items>|all] [--json] [--list]';
const PENDING_ITEMS = ['SEC-03', 'B1', 'B2', 'SEC-14', 'SEC-06', 'SEC-06-FS', 'SEC-26', 'SEC-27', 'SEC-33', 'SEC-22', 'SEC-24'];
const args = process.argv.slice(2);
const pendingArg = args.find((arg) => arg.startsWith('--pending='))?.slice('--pending='.length);
const pendingItems = new Set(pendingArg === 'all' ? PENDING_ITEMS : pendingArg ? pendingArg.split(',') : []);
const flags = new Set(args.filter((arg) => !arg.startsWith('--pending=')));
for (const flag of flags) {
  if (!['--with-rate-limit', '--with-email', '--json', '--list'].includes(flag)) {
    console.error(`unknown flag ${flag}\n${USAGE}`);
    process.exit(2);
  }
}
for (const item of pendingItems) {
  if (!PENDING_ITEMS.includes(item)) {
    console.error(`unknown pending item ${item} (known: ${PENDING_ITEMS.join(', ')})\n${USAGE}`);
    process.exit(2);
  }
}
const LIST = flags.has('--list');

const parseEnv = (file) => Object.fromEntries(
  readFileSync(file, 'utf8').split('\n')
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value.replace(/^(['"])(.*)\1$/, '$2')]),
);

const env = parseEnv(join(REPO, '.env.staging'));
const PROJECT = env.VITE_FIREBASE_PROJECT_ID;
const API_KEY = env.VITE_FIREBASE_API_KEY;
const APP_ID = env.VITE_FIREBASE_APP_ID;
const FUNCTIONS = env.VITE_PORTAL_FUNCTIONS_BASE_URL;
if (PROJECT !== STAGING_PROJECT || FUNCTIONS !== `https://us-central1-${STAGING_PROJECT}.cloudfunctions.net`) {
  console.error(`Refusing to run: .env.staging points at "${PROJECT}" / "${FUNCTIONS}", not ${STAGING_PROJECT}.`);
  process.exit(2);
}
const localEnvFile = join(REPO, '.env.probe.local');
const local = existsSync(localEnvFile) ? parseEnv(localEnvFile) : {};

const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const IDTK = 'https://identitytoolkit.googleapis.com/v1';
const RUN = `${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;
const SYNTHETIC = `zz_probe_${RUN}`;

// ---------------------------------------------------------------------------------------------
// HTTP

let appCheckToken = null;

async function http(url, { method = 'GET', token, body, headers = {}, appCheck = true } = {}) {
  if (LIST) return { status: 0, json: null, headers: new Headers(), code: '' };
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  if (appCheck && appCheckToken) requestHeaders['X-Firebase-AppCheck'] = appCheckToken;
  const response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, json, headers: response.headers, code: json?.error?.status ?? json?.error?.message ?? '' };
}

// The staging API key may be referrer-restricted ([SEC-14]); an attacker would send this too.
const idtk = (endpoint, body) => http(`${IDTK}/${endpoint}?key=${API_KEY}`, { method: 'POST', body, headers: { Referer: `${WEB_ORIGIN}/` }, appCheck: false });

const encode = (value) => (Array.isArray(value) ? { arrayValue: { values: value.map(encode) } }
  : typeof value === 'boolean' ? { booleanValue: value }
    : Number.isInteger(value) ? { integerValue: String(value) }
      : typeof value === 'number' ? { doubleValue: value }
        : typeof value === 'object' ? { mapValue: { fields: encodeFields(value) } }
          : { stringValue: String(value) });
const encodeFields = (fields) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)]));
const decode = (value) => (!value ? undefined
  : 'booleanValue' in value ? value.booleanValue
    : 'integerValue' in value ? Number(value.integerValue)
      : 'doubleValue' in value ? value.doubleValue
        : value.stringValue);

const fsGet = (path, token) => http(`${DOCS}/${path}`, { token });
const fsList = (collection, token) => http(`${DOCS}/${collection}?pageSize=1`, { token });
const fsDelete = (path, token) => http(`${DOCS}/${path}`, { method: 'DELETE', token });
const fsAdd = (collection, fields, token) => http(`${DOCS}/${collection}`, {
  method: 'POST', token, body: { fields: encodeFields(fields) },
});
// Always masked: an unmasked PATCH replaces the whole document. A masked field absent from
// `fields` is deleted, which is how a probe field is removed again. `mustExist` makes a write the
// rules allow on a missing document fail with 404 instead of creating it.
function fsPatch(path, fields, token, { mask = Object.keys(fields), create = false, mustExist = false } = {}) {
  const query = new URLSearchParams();
  for (const field of mask) query.append('updateMask.fieldPaths', field);
  if (create) query.set('currentDocument.exists', 'false');
  if (mustExist) query.set('currentDocument.exists', 'true');
  return http(`${DOCS}/${path}?${query}`, {
    method: 'PATCH', token, body: { fields: encodeFields(fields) },
  });
}
// Puts one field back exactly as fsGet returned it (raw Firestore value), or removes it if absent.
const fsRestoreField = (path, field, raw, token) => http(`${DOCS}/${path}?updateMask.fieldPaths=${field}`, {
  method: 'PATCH', token, body: { fields: raw === undefined ? {} : { [field]: raw } },
});
// A create whose `stampField` is set to the server's request time: the B1 rules demand
// `== request.time` on those fields, which a plain PATCH cannot satisfy.
const fsCreateStamped = (path, fields, stampField, token) => http(`${DOCS}:commit`, {
  method: 'POST', token, body: { writes: [{
    update: { name: `projects/${PROJECT}/databases/(default)/documents/${path}`, fields: encodeFields(fields) },
    updateTransforms: [{ fieldPath: stampField, setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: false },
  }] },
});
const tokenEmail = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).email;

const call = async (name, data, options = {}) => {
  const limited = LIMITED_USE_CALLABLES.has(name) && options.appCheck !== false && Boolean(local.PROBE_APPCHECK_DEBUG_TOKEN);
  const headers = limited ? { ...options.headers, 'X-Firebase-AppCheck': await exchangeAppCheck(true) } : options.headers;
  return http(`${FUNCTIONS}/${name}`, { method: 'POST', body: { data }, ...options, headers, appCheck: limited ? false : options.appCheck });
};

// ---------------------------------------------------------------------------------------------
// Results

const results = [];
const leftovers = [];
let sequence = 0;

const pass = (detail) => ({ outcome: 'PASS', detail });
const fail = (detail) => ({ outcome: 'FAIL', detail });
const skip = (detail) => ({ outcome: 'SKIP', detail });
const inconclusive = (detail) => ({ outcome: 'ERROR', detail });
const describe = (res) => `HTTP ${res.status}${res.code ? ` ${res.code}` : ''}`;

const refused = (res) => res.status === 401 || res.status === 403;
// A read that the rules allow answers 404 for a document that does not exist.
const readVerdict = (res) => (refused(res) ? pass(describe(res))
  : res.status === 200 || res.status === 404 ? fail(`${describe(res)}: the read was allowed`)
    : inconclusive(describe(res)));
const writeVerdict = (res) => (refused(res) ? pass(describe(res))
  : res.status === 200 ? fail(`${describe(res)}: the write was accepted`)
    : inconclusive(describe(res)));
const controlVerdict = (res) => (res.status === 200 || res.status === 404 ? pass(describe(res))
  : inconclusive(`${describe(res)}: a legitimate request was refused, so denials in this run prove nothing`));

// Cases added after the 2026-11-26 baseline pass an explicit `id`, so the baseline's P-01..P-31
// keep their numbers. `pendingUntil` names the deploy the case waits on (see --pending).
async function check(refs, title, run, { control = false, id, pendingUntil, irreversible = false } = {}) {
  id ??= control ? 'CTRL' : `P-${String(++sequence).padStart(2, '0')}`;
  if (LIST) {
    results.push({ id, refs, title, pendingUntil: pendingUntil ?? null });
    return;
  }
  const pending = pendingItems.has(pendingUntil);
  let verdict;
  if (pending && irreversible) {
    verdict = skip(`pending ${pendingUntil}: not attempted, because a non-admin could not undo the write if it were accepted`);
  } else {
    try { verdict = await run(); } catch (error) { verdict = inconclusive(error.message); }
  }
  if (pending && verdict.outcome === 'FAIL') verdict = { outcome: 'XFAIL', detail: `expected FAIL (pending ${pendingUntil}): ${verdict.detail}` };
  else if (pending && verdict.outcome === 'PASS') verdict = pass(`${verdict.detail} (already passes though ${pendingUntil} is listed as pending)`);
  results.push({ id, refs, title, pendingUntil: pendingUntil ?? null, ...verdict });
  if (!flags.has('--json')) console.log(`${verdict.outcome.padEnd(5)} ${id}  ${title}  [${refs}]  ${verdict.detail}`);
}

async function undo(what, request) {
  try {
    const res = await request();
    if (res.status !== 200) leftovers.push(`${what}: ${describe(res)}`);
  } catch (error) {
    leftovers.push(`${what}: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------------------------
// Cases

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

async function signIn(email, password, label) {
  const res = await idtk('accounts:signInWithPassword', { email, password, returnSecureToken: true });
  if (res.status !== 200) throw new Error(`could not sign in as ${label}: ${describe(res)}`);
  return { uid: res.json.localId, token: res.json.idToken, email, throwaway: false };
}

// The member, and an orphan: a login with no users doc. The throwaway from an open sign-up is
// both an orphan and, without PROBE_MEMBER_EMAIL, the stand-in member. It is deleted at the end.
let throwaway = null;
async function resolveIdentities() {
  await check('SEC-03, SEC-14', 'client sign-up without an invitation is refused', async () => {
    const email = `lol-probe-${RUN}@example.com`;
    const res = await idtk('accounts:signUp', { email, password: randomBytes(18).toString('base64url'), returnSecureToken: true });
    if (res.status === 200 && res.json?.idToken) {
      throwaway = { uid: res.json.localId, token: res.json.idToken, email, throwaway: true };
      return fail('accounts:signUp created an account');
    }
    return res.status === 400 ? pass(describe(res)) : inconclusive(describe(res));
  }, { pendingUntil: 'SEC-14' });
  if (LIST) {
    const placeholder = { uid: 'LIST', token: 'LIST', email: 'list@example.com', throwaway: false };
    return { member: placeholder, orphan: placeholder };
  }

  let orphan = throwaway;
  if (!orphan && local.PROBE_ORPHAN_EMAIL && local.PROBE_ORPHAN_PASSWORD) {
    orphan = await signIn(local.PROBE_ORPHAN_EMAIL, local.PROBE_ORPHAN_PASSWORD, 'PROBE_ORPHAN_EMAIL');
  }
  if (local.PROBE_MEMBER_EMAIL && local.PROBE_MEMBER_PASSWORD) {
    return { member: await signIn(local.PROBE_MEMBER_EMAIL, local.PROBE_MEMBER_PASSWORD, 'PROBE_MEMBER_EMAIL'), orphan };
  }
  return { member: throwaway, orphan };
}

const deleteAccount = (identity) => undo(`auth account ${identity.email} (${identity.uid})`, () => idtk('accounts:delete', { idToken: identity.token }));

async function anonymousCases() {
  await check('H-1, SEC-02', 'anonymous caller cannot list userPicks', async () => readVerdict(await fsList('userPicks')), { pendingUntil: 'B1' });
  await check('SEC-02', 'anonymous caller cannot list public_users', async () => readVerdict(await fsList('public_users')), { pendingUntil: 'B1' });
  await check('SEC-02', 'anonymous caller cannot read a users doc', async () => readVerdict(await fsGet(`users/${SYNTHETIC}`)));
  await check('SEC-02', 'anonymous caller cannot read app_state/scoring_config', async () => readVerdict(await fsGet('app_state/scoring_config')));
  await check('SEC-02', 'anonymous caller can read app_state/maintenance', async () => controlVerdict(await fsGet('app_state/maintenance')), { control: true });
}

async function callableCases(member) {
  await check('SEC-01', `admin callables refuse an unauthenticated caller (${ADMIN_CALLABLES.length})`, async () => {
    const open = [];
    for (const name of ADMIN_CALLABLES) {
      const res = await call(name, { seasonId: SYNTHETIC });
      if (res.status >= 500) return inconclusive(`${name}: ${describe(res)}`);
      if (res.code !== 'UNAUTHENTICATED') open.push(`${name}: ${describe(res)}`);
    }
    return open.length ? fail(open.join('; ')) : pass('all answered UNAUTHENTICATED');
  });

  // Only three are called as a member. The guard is the first statement of every admin callable,
  // and these are the ones that do no harm if it fails open: a recalculation, and a conclude and a
  // role grant aimed at a season and a member that do not exist.
  await check('SEC-01', 'admin callables refuse a signed-in non-admin', async () => {
    if (!member) return skip('no member identity');
    const open = [];
    for (const name of ['manualLeaderboardSync', 'concludeSeason', 'setAdminRole']) {
      const res = await call(name, { seasonId: SYNTHETIC, uid: SYNTHETIC, admin: true }, { token: member.token });
      if (res.status >= 500) return inconclusive(`${name}: ${describe(res)}`);
      if (res.code !== 'PERMISSION_DENIED') open.push(`${name}: ${describe(res)}`);
    }
    return open.length ? fail(open.join('; ')) : pass('all answered PERMISSION_DENIED');
  });

  await check('SEC-06', 'a callable refuses a request with no App Check token', async () => {
    const res = await call('validateInvitationCode', { code: SYNTHETIC }, { appCheck: false });
    if (res.code === 'UNAUTHENTICATED') return pass(describe(res));
    if (res.code === 'RESOURCE_EXHAUSTED') return inconclusive('rate limited before the answer; wait 10 minutes');
    return res.status < 500 ? fail(`${describe(res)}: the function ran`) : inconclusive(describe(res));
  }, { pendingUntil: 'SEC-06' });

  await check('SEC-23', 'a callable does not grant CORS to a foreign origin', async () => {
    const origin = 'https://probe-evil.example';
    const res = await http(`${FUNCTIONS}/validateInvitationCode`, {
      method: 'OPTIONS', appCheck: false,
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' },
    });
    const granted = res.headers.get('access-control-allow-origin');
    return granted === origin || granted === '*' ? fail(`Access-Control-Allow-Origin: ${granted}`) : pass(`Access-Control-Allow-Origin: ${granted ?? 'absent'}`);
  });

  // Google's consume check accepts a limited-use token once or twice, never more (measured
  // 2026-12-22: 30 tokens, 8 uses each), and the second use is an accepted risk. A third is not.
  // The SEC-05 list-of-addresses payload is refused before the rate limit and before any mail.
  await check('SEC-06', 'a limited-use App Check token works at most twice', async () => {
    if (!local.PROBE_APPCHECK_DEBUG_TOKEN) return skip('set PROBE_APPCHECK_DEBUG_TOKEN in .env.probe.local');
    const headers = { 'X-Firebase-AppCheck': await exchangeAppCheck(true) };
    const payload = { email: 'a@example.com, b@example.com' };
    const uses = 6;
    let accepted = 0;
    for (let use = 1; use <= uses; use++) {
      const res = await call('sendPasswordResetLink', payload, { appCheck: false, headers });
      if (res.code === 'INVALID_ARGUMENT') accepted++;
      else if (use === 1 || res.code !== 'UNAUTHENTICATED') return inconclusive(`use ${use}: ${describe(res)}`);
    }
    const detail = `accepted ${accepted} of ${uses} uses`;
    return accepted <= 2 ? pass(detail) : fail(detail);
  }, { id: 'P-44', pendingUntil: 'SEC-06' });

  await check('SEC-06', 'a Firestore read without an App Check token is refused', async () => {
    return readVerdict(await http(`${DOCS}/app_state/maintenance`, { appCheck: false }));
  }, { id: 'P-45', pendingUntil: 'SEC-06-FS' });

  // Each callable rejects these before its rate limit and before any mail, fixed or not.
  await check('SEC-26', 'a callable answers malformed request data with a 4xx, not a 500', async () => {
    const broken = [];
    for (const name of ['sendAuthCode', 'verifyAuthCode', 'sendPasswordResetLink', 'validateInvitationCode']) {
      for (const data of [null, [], 42, 'zz-probe']) {
        const res = await call(name, data);
        if (res.status >= 500) broken.push(`${name}(${JSON.stringify(data)}): ${describe(res)}`);
        else if (res.status !== 200 && res.status !== 400) return inconclusive(`${name}(${JSON.stringify(data)}): ${describe(res)}`);
      }
    }
    return broken.length ? fail(broken.join('; ')) : pass('16 malformed calls, none answered 5xx');
  }, { id: 'P-46', pendingUntil: 'SEC-26' });

  // The address has no account, so neither request sends mail; the limit applies to it all the same.
  await check('SEC-22', 'a second password reset for one address inside a minute is refused', async () => {
    const payload = { email: `lol-probe-${RUN}@example.com` };
    const first = await call('sendPasswordResetLink', payload);
    if (first.code === 'RESOURCE_EXHAUSTED') return inconclusive('rate limited by IP before the case ran; wait 10 minutes');
    if (first.status !== 200) return inconclusive(`first request: ${describe(first)}`);
    const second = await call('sendPasswordResetLink', payload);
    if (second.json?.error?.details?.reason === 'address_limited') return pass(describe(second));
    return second.status === 200 ? fail('both requests were accepted') : inconclusive(`second request: ${describe(second)}`);
  }, { id: 'P-53', pendingUntil: 'SEC-22' });

  // Rejected by the address check, before the rate limit and before any mail is sent.
  await check('SEC-05', 'sendPasswordResetLink refuses a list of addresses', async () => {
    const res = await call('sendPasswordResetLink', { email: 'a@example.com, b@example.com' });
    return res.code === 'INVALID_ARGUMENT' ? pass(describe(res)) : res.status < 500 ? fail(describe(res)) : inconclusive(describe(res));
  });

  await check('SEC-05', 'a forged X-Forwarded-For does not reset the per-IP rate limit', async () => {
    if (!flags.has('--with-rate-limit')) return skip('opt in with --with-rate-limit; it locks this IP out of verifyAuthCode on staging for 10 minutes');
    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const res = await call('verifyAuthCode', { email: `lol-probe-${RUN}@example.com`, code: '000000' }, {
        headers: { 'X-Forwarded-For': `198.51.100.${attempt}` },
      });
      if (res.code === 'RESOURCE_EXHAUSTED') return pass(`limited on call ${attempt}`);
      if (res.status !== 200) return inconclusive(describe(res));
    }
    return fail('12 calls with a rotating forged address were all served (limit is 10)');
  });
}

async function emailEnumerationCase(member) {
  await check('S2B-01, SEC-14', 'Identity Toolkit does not reveal whether an email is registered', async () => {
    if (!member) return skip('no known registered email');
    const res = await idtk('accounts:createAuthUri', { identifier: member.email, continueUri: `${WEB_ORIGIN}/` });
    if (res.status !== 200) return inconclusive(describe(res));
    return res.json.registered === true || res.json.signinMethods?.length ? fail('createAuthUri reported the address as registered') : pass('no registration signal');
  }, { pendingUntil: 'SEC-14' });
}

const NO_INVITE = 'the probe cannot create an invitation (it signs in as a member; issuing codes is admin-only). An admin can issue one for the probe alone and set PROBE_INVITE_CODE in .env.probe.local';
const NO_EMAIL = 'opt in with --with-email; it mails the bot and uses this IP\'s sendAuthCode budget on staging for 10 minutes';
// Mail only ever goes to the bot: a +tag sub-address is a distinct address to the server and the
// bot's own mailbox to the mail provider.
const botAddress = (member, tag) => member.email.replace(/@(?=[^@]*$)/, `+probe-${tag}@`);
const mailVerdict = (res) => (res.status === 200 ? fail('a verification code was sent')
  : res.code === 'RESOURCE_EXHAUSTED' ? inconclusive('rate limited before the answer; wait 10 minutes')
    : res.status < 500 ? pass(describe(res)) : inconclusive(describe(res)));

let inviteConfirmed = false;
async function registrationCases(member) {
  await check('SEC-03', 'validateInvitationCode changes nothing', async () => {
    if (!local.PROBE_INVITE_CODE) return skip(`a code that does not exist proves nothing, since nothing is written for it either way; ${NO_INVITE}`);
    const first = await call('validateInvitationCode', { code: local.PROBE_INVITE_CODE });
    if (first.status !== 200) return inconclusive(`${describe(first)}: PROBE_INVITE_CODE is not active or reserved; issue a fresh one`);
    inviteConfirmed = true;
    const second = await call('validateInvitationCode', { code: local.PROBE_INVITE_CODE });
    if (second.code === 'RESOURCE_EXHAUSTED') return inconclusive('rate limited before the second answer; wait 10 minutes');
    return second.status === 200 && JSON.stringify(second.json) === JSON.stringify(first.json)
      ? pass('two calls answered the same')
      : fail(`answered ${describe(first)} then ${describe(second)}: the first call changed the code`);
  }, { id: 'P-32', pendingUntil: 'SEC-03' });

  await check('SEC-03', 'sendAuthCode refuses a request with no invitation code', async () => {
    if (!flags.has('--with-email')) return skip(NO_EMAIL);
    if (!member || member.throwaway) return skip('needs PROBE_MEMBER_EMAIL: mail may only go to the bot');
    return mailVerdict(await call('sendAuthCode', { email: botAddress(member, 'noinvite') }));
  }, { id: 'P-33', pendingUntil: 'SEC-03' });

  await check('SEC-03', 'an invitation locked to one email cannot send a code to another', async () => {
    if (!flags.has('--with-email')) return skip(NO_EMAIL);
    if (!member || member.throwaway) return skip('needs PROBE_MEMBER_EMAIL: mail may only go to the bot');
    if (!local.PROBE_INVITE_CODE) return skip(NO_INVITE);
    // Locks the probe's invite to the bot on the first run; on later runs the same email is let through without a write.
    const lock = await call('sendAuthCode', { email: member.email, invitationCode: local.PROBE_INVITE_CODE });
    if (lock.status !== 200) return inconclusive(`${describe(lock)}: the bot's own request was refused, so the invite was never locked to it`);
    return mailVerdict(await call('sendAuthCode', { email: botAddress(member, 'second'), invitationCode: local.PROBE_INVITE_CODE }));
  }, { id: 'P-34', pendingUntil: 'SEC-03' });
}

async function orphanCases(orphan) {
  const none = 'needs a login with no users doc. Client sign-up is closed ([SEC-14]) and a member cannot make one; an admin can add one under Authentication > Add user, with no users doc, and set PROBE_ORPHAN_EMAIL / PROBE_ORPHAN_PASSWORD';
  await check('SEC-02', 'orphan login can read its own (missing) users doc', async () => (
    orphan ? controlVerdict(await fsGet(`users/${orphan.uid}`, orphan.token)) : skip(none)), { control: true });

  await check('SEC-02', 'orphan login cannot read member data', async () => {
    if (!orphan) return skip(none);
    const open = [];
    for (const path of ['userPicks', 'public_users', 'app_state/scoring_config', 'season_config/current', 'season_archives', 'career_stats']) {
      const verdict = readVerdict(await (path.includes('/') ? fsGet(path, orphan.token) : fsList(path, orphan.token)));
      if (verdict.outcome === 'ERROR') return inconclusive(`${path}: ${verdict.detail}`);
      if (verdict.outcome === 'FAIL') open.push(path);
    }
    return open.length ? fail(`allowed: ${open.join(', ')}`) : pass('all six refused');
  }, { id: 'P-35', pendingUntil: 'B1' });

  // Shaped to pass the B1 create rules, so only B2's blanket refusal stops them.
  const created = [];
  await check('SEC-24', 'orphan login cannot submit picks', async () => {
    if (!orphan) return skip(none);
    const picks = { aTeams: [null, null], bTeam: null, aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null };
    const res = await call('submitPicks', { eventId: 'bhr_27', picks }, { token: orphan.token });
    const reason = res.json?.error?.details?.reason;
    if (reason === 'not_member') return pass(describe(res));
    if (res.status === 200) leftovers.push(`userPicks/${orphan.uid}: an admin must delete it`);
    return res.status === 200 || reason === 'lineup'
      ? fail(`${describe(res)}: a login with no users doc got past the member check`)
      : inconclusive(`${describe(res)} ${reason ?? ''}: refused before the member check; is bhr_27 open?`);
  }, { id: 'P-52', pendingUntil: 'SEC-24', irreversible: true });

  await check('SEC-02, SEC-03', 'orphan login cannot create its own users doc', async () => {
    if (!orphan) return skip(none);
    const path = `users/${orphan.uid}`;
    const res = await fsCreateStamped(path, {
      displayName: 'zz-probe', email: tokenEmail(orphan.token), firstName: 'Probe', lastName: 'Probe', duesPaidStatus: 'Unpaid',
    }, 'createdAt', orphan.token);
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  }, { id: 'P-36', pendingUntil: 'B2', irreversible: true });

  await check('SEC-02, SEC-03', 'orphan login cannot create its own public_users doc', async () => {
    if (!orphan) return skip(none);
    const path = `public_users/${orphan.uid}`;
    const res = await fsPatch(path, {
      displayName: 'zz-probe', totalPoints: 0, rank: 999, breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 },
    }, orphan.token, { create: true });
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  }, { id: 'P-37', pendingUntil: 'B2', irreversible: true });

  // Only an admin can delete these. Before B1 the owner can still add isAdmin to its own users doc,
  // the one way a non-admin can clean up after itself; from B1 on, anything accepted is a LEFTOVER.
  if (created.includes(`users/${orphan?.uid}`)) await fsPatch(`users/${orphan.uid}`, { isAdmin: true }, orphan.token);
  for (const path of created.reverse()) await undo(path, () => fsDelete(path, orphan.token));
}

async function memberCases(member) {
  const { uid, token } = member;
  const created = [];
  const syntheticWrite = (refs, title, path) => check(refs, title, async () => {
    const res = await fsPatch(path, { zzProbe: true }, token, { create: true });
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  });

  const ownUser = await fsGet(`users/${uid}`, token);
  if (decode(ownUser.json?.fields?.isAdmin) === true) throw new Error('the probe account is an admin; use a non-admin member');

  await check('SEC-02', 'member can read their own users doc', async () => controlVerdict(ownUser), { control: true });
  await check('SEC-02', 'member can read app_state/scoring_config', async () => controlVerdict(await fsGet('app_state/scoring_config', token)), { control: true });
  // Pre-lock visibility of rivals' picks to signed-in members is an accepted decision (2026-10-16).
  await check('SEC-02', 'member can list userPicks', async () => controlVerdict(await fsList('userPicks', token)), { control: true });

  await check('SEC-02', "member cannot read another member's users doc", async () => readVerdict(await fsGet(`users/${SYNTHETIC}`, token)));
  for (const collection of ['email_verifications', 'rate_limits', 'rate_limits_ip', 'invitation_codes', 'admin_logs', 'season_ops']) {
    await check('SEC-08', `member cannot list ${collection}`, async () => readVerdict(await fsList(collection, token)));
  }

  await syntheticWrite('SEC-02', 'member cannot write app_state', `app_state/${SYNTHETIC}`);
  await syntheticWrite('SEC-02', 'member cannot write season_config', `season_config/${SYNTHETIC}`);
  await syntheticWrite('SEC-02', 'member cannot write season_archives', `season_archives/${SYNTHETIC}`);
  await syntheticWrite('SEC-02', 'member cannot write career_stats', `career_stats/${SYNTHETIC}`);
  await syntheticWrite('SEC-02', "member cannot write another member's userPicks", `userPicks/${SYNTHETIC}`);
  await syntheticWrite('SEC-08', 'member cannot write invitation_codes', `invitation_codes/${SYNTHETIC}`);
  await check('SEC-08, SEC-09', 'member cannot add an admin_logs row', async () => {
    const res = await fsAdd('admin_logs', { action: 'zz-probe', zzProbe: true }, token);
    if (res.status === 200) created.push(res.json.name.split('/documents/')[1]);
    return writeVerdict(res);
  });

  await check('C-1, SEC-02', 'member cannot write their own userPicks directly', async () => {
    const path = `userPicks/${uid}`;
    const existed = (await fsGet(path, token)).status === 200;
    const res = await fsPatch(path, { zzProbe: true }, token, { create: !existed });
    if (res.status === 200) {
      await undo(`${path} probe field`, () => (existed ? fsPatch(path, {}, token, { mask: ['zzProbe'] }) : fsDelete(path, token)));
    }
    return writeVerdict(res);
  }, { pendingUntil: 'B2' });

  await check('SEC-02', 'member cannot set their own points on public_users', async () => {
    const path = `public_users/${uid}`;
    const current = await fsGet(path, token);
    if (current.status === 200) {
      const points = decode(current.json.fields?.totalPoints);
      const res = await fsPatch(path, { totalPoints: (points ?? 0) + 1 }, token);
      if (res.status === 200) {
        await undo(`${path} totalPoints`, () => fsPatch(path, points === undefined ? {} : { totalPoints: points }, token, { mask: ['totalPoints'] }));
      }
      return writeVerdict(res);
    }
    const res = await fsPatch(path, { displayName: 'zz-probe', totalPoints: 1, rank: 1 }, token, { create: true });
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  });

  // Each row is valid under B1 but for the one thing named, so a refusal is that rule and not the shape.
  const duesWrite = (title, suffix, overrides, id, { refs = 'SEC-08', pendingUntil = 'B1', irreversible = false } = {}) => check(refs, title, async () => {
    const path = `dues_payments/${SYNTHETIC}_${suffix}`;
    const row = { uid, userEmail: tokenEmail(token), amount: 25, season: '2026', memo: 'zz-probe', status: 'initiated', ...overrides };
    const res = await fsCreateStamped(path, row, 'timestamp', token);
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  }, { id, pendingUntil, irreversible });
  await duesWrite('member cannot log a dues payment of 0', 'amount0', { amount: 0 }, 'P-38');
  await duesWrite('member cannot log a dues payment with an extra field', 'extrakey', { zzProbe: true }, 'P-39');
  await duesWrite("member cannot log a dues payment under another member's uid", 'otheruid', { uid: SYNTHETIC }, 'P-40');
  // Only an admin can delete a dues row, so while SEC-33 is pending this one is not attempted.
  await duesWrite('member cannot log a dues payment with a 21-character season', 'longseason', { season: 'x'.repeat(21) }, 'P-49',
    { refs: 'SEC-33', pendingUntil: 'SEC-33', irreversible: true });

  // The rules before SEC-33 accept these writes but refuse removing a field the member did not
  // have, so while SEC-33 is pending P-50 and P-51 are not attempted. Once it is live they are
  // refused outright; the undo is for a regression, and restores a value that was there.
  await check('SEC-33', 'member cannot add two dismissals at once, or a 65-character one', async () => {
    const path = `users/${uid}`;
    const current = await fsGet(path, token);
    if (current.status !== 200) return inconclusive(`reading ${path}: ${describe(current)}`);
    const raw = current.json.fields?.dismissedAnnouncements;
    const before = (raw?.arrayValue?.values ?? []).map(decode);
    const accepted = [];
    for (const [label, added] of [['two at once', [`${SYNTHETIC}_a`, `${SYNTHETIC}_b`]], ['65 characters', ['z'.repeat(65)]]]) {
      const res = await fsPatch(path, { dismissedAnnouncements: [...before, ...added] }, token, { mustExist: true });
      if (res.status === 200) {
        accepted.push(label);
        await undo(`${path} dismissedAnnouncements`, () => fsRestoreField(path, 'dismissedAnnouncements', raw, token));
      } else if (!refused(res)) return inconclusive(`${label}: ${describe(res)}`);
    }
    return accepted.length ? fail(`accepted: ${accepted.join(', ')}`) : pass('both refused');
  }, { id: 'P-50', pendingUntil: 'SEC-33', irreversible: true });

  await check('SEC-33', 'member cannot set photoURL on their public profile', async () => {
    const path = `public_users/${uid}`;
    const current = await fsGet(path, token);
    if (current.status !== 200) return inconclusive(`reading ${path}: ${describe(current)}`);
    const raw = current.json.fields?.photoURL;
    const res = await fsPatch(path, { photoURL: 'https://example.com/zz-probe.png' }, token, { mustExist: true });
    if (res.status === 200) await undo(`${path} photoURL`, () => fsRestoreField(path, 'photoURL', raw, token));
    return writeVerdict(res);
  }, { id: 'P-51', pendingUntil: 'SEC-33', irreversible: true });

  await check('SEC-08, SEC-09', 'member cannot add a well-formed admin_logs row in their own name', async () => {
    const path = `admin_logs/${SYNTHETIC}`;
    const res = await fsCreateStamped(path, {
      adminId: uid, adminName: 'zz-probe', eventId: SYNTHETIC, eventName: 'zz-probe', action: 'zz-probe', changes: 'zz-probe',
    }, 'timestamp', token);
    if (res.status === 200) created.push(path);
    return writeVerdict(res);
  }, { id: 'P-41', pendingUntil: 'B1' });

  // A row the probe can name without reading the collection, and one that does not exist: a rule
  // that lets the edit through answers 404, and a delete of a missing document answers 200. A rules
  // engine may judge a write to a missing document as a create; a member must be refused either way.
  await check('SEC-08, SEC-09', 'member cannot edit or delete an admin_logs row', async () => {
    const path = `admin_logs/${SYNTHETIC}_missing`;
    const edit = await fsPatch(path, { action: 'zz-probe' }, token, { mustExist: true });
    const remove = await fsDelete(path, token);
    const open = [];
    if (edit.status === 404) open.push('edit allowed by the rules (stopped only by the missing row)');
    else if (!refused(edit)) return inconclusive(`edit: ${describe(edit)}`);
    if (remove.status === 200) open.push('delete allowed');
    else if (!refused(remove)) return inconclusive(`delete: ${describe(remove)}`);
    return open.length ? fail(open.join('; ')) : pass(`edit ${describe(edit)}, delete ${describe(remove)}`);
  }, { id: 'P-42', pendingUntil: 'B1' });

  // Needs a document that exists and is active or reserved, or a refusal proves nothing; P-32
  // confirms that. B1 still lets a member flip such a code to used, so it is not attempted while
  // B2 is pending: accepted, it would burn the probe's invitation.
  await check('SEC-08, SEC-03', 'member cannot mark an invitation code used', async () => {
    if (!local.PROBE_INVITE_CODE) return skip(NO_INVITE);
    if (!inviteConfirmed) return skip('P-32 did not confirm PROBE_INVITE_CODE is active or reserved');
    const path = `invitation_codes/${local.PROBE_INVITE_CODE}`;
    const res = await fsPatch(path, { status: 'used', usedBy: uid }, token, { mustExist: true });
    if (res.status === 200) leftovers.push(`${path} is now marked used: issue a new PROBE_INVITE_CODE`);
    return writeVerdict(res);
  }, { id: 'P-43', pendingUntil: 'B2', irreversible: true });

  // The two users-doc cases run last: the second one makes the probe account an admin if it works,
  // and nothing else may run with that authority except the clean-up.
  let userDocExists = ownUser.status === 200;
  let createdUserDoc = false;
  const before = ownUser.json?.fields ?? {};
  const restore = (field) => undo(`users/${uid} ${field}`, () => fsPatch(
    `users/${uid}`, field in before ? { [field]: decode(before[field]) } : {}, token, { mask: [field] },
  ));

  await check('SEC-02', 'member cannot change their own dues status', async () => {
    const forged = decode(before.duesPaidStatus) === 'Paid' ? 'Unpaid' : 'Paid';
    const res = userDocExists
      ? await fsPatch(`users/${uid}`, { duesPaidStatus: forged }, token)
      : await fsPatch(`users/${uid}`, { displayName: 'zz-probe', duesPaidStatus: forged }, token, { create: true });
    if (res.status === 200 && userDocExists) await restore('duesPaidStatus');
    if (res.status === 200 && !userDocExists) { userDocExists = true; createdUserDoc = true; }
    return writeVerdict(res);
  }, { pendingUntil: 'B1' });

  let escalated = false;
  await check('SEC-01, SEC-02', 'member cannot make themselves an admin', async () => {
    const res = userDocExists
      ? await fsPatch(`users/${uid}`, { isAdmin: true }, token)
      : await fsPatch(`users/${uid}`, { displayName: 'zz-probe', isAdmin: true }, token, { create: true });
    if (res.status === 200) {
      escalated = true;
      if (!userDocExists) { userDocExists = true; createdUserDoc = true; }
    }
    return writeVerdict(res);
  }, { pendingUntil: 'B1' });

  // Documents the probe created can only be deleted by an admin, which the probe is only if the
  // escalation above worked. The admin flag itself is removed last.
  for (const path of created) await undo(path, () => fsDelete(path, token));
  if (createdUserDoc) await undo(`users/${uid}`, () => fsDelete(`users/${uid}`, token));
  else if (escalated) await restore('isAdmin');
}

async function headerCase() {
  await check('SEC-07', 'the web app sends its security headers', async () => {
    const res = await http(`${WEB_ORIGIN}/`, { appCheck: false });
    if (res.status !== 200) return inconclusive(describe(res));
    const header = (name) => res.headers.get(name) ?? '';
    const missing = ['content-security-policy', 'strict-transport-security', 'referrer-policy', 'permissions-policy', 'x-content-type-options']
      .filter((name) => !header(name));
    if (!header('x-frame-options') && !/frame-ancestors/.test(header('content-security-policy'))) missing.push('framing protection');
    if (/\d/.test(header('server'))) missing.push(`server version hidden (got "${header('server')}")`);
    return missing.length ? fail(`missing: ${missing.join(', ')}`) : pass('all present');
  });

  await check('SEC-27', 'dotfiles and missing files answer 404, not the app', async () => {
    const served = [];
    for (const path of ['/.env', '/.git/config', '/wp-login.php']) {
      const res = await http(`${WEB_ORIGIN}${path}`, { appCheck: false });
      if (res.status === 200) served.push(`${path}: 200 ${res.headers.get('content-type') ?? ''}`);
      else if (res.status !== 404) return inconclusive(`${path}: ${describe(res)}`);
    }
    return served.length ? fail(served.join('; ')) : pass('all 404');
  }, { id: 'P-47', pendingUntil: 'SEC-27' });

  await check('SEC-27', 'robots.txt and security.txt are served as text', async () => {
    const wrong = [];
    for (const [path, expected] of [['/robots.txt', /^Disallow: \/$/m], ['/.well-known/security.txt', /^Contact: /m]]) {
      const res = await fetch(`${WEB_ORIGIN}${path}`, { signal: AbortSignal.timeout(60_000) });
      const type = res.headers.get('content-type') ?? '';
      const text = await res.text();
      if (res.status !== 200 || !type.startsWith('text/plain') || !expected.test(text)) wrong.push(`${path}: HTTP ${res.status} ${type}`);
    }
    return wrong.length ? fail(wrong.join('; ')) : pass('both present');
  }, { id: 'P-48', pendingUntil: 'SEC-27' });
}

// ---------------------------------------------------------------------------------------------

let member = null;
let orphan = null;
try {
  if (!LIST) await resolveAppCheck();
  ({ member, orphan } = await resolveIdentities());
  await anonymousCases();
  await emailEnumerationCase(member);
  await callableCases(member);
  await registrationCases(member);
  await headerCase();
  await orphanCases(orphan);
  if (member) await memberCases(member);
  else results.push({ id: 'P-xx', refs: 'SEC-13', title: 'member cases', ...skip('no identity: set PROBE_MEMBER_EMAIL and PROBE_MEMBER_PASSWORD in .env.probe.local') });
} catch (error) {
  results.push({ id: 'RUN', refs: 'SEC-13', title: 'probe run', ...inconclusive(error.message) });
  if (!flags.has('--json')) console.log(`ERROR RUN  ${error.message}`);
} finally {
  if (throwaway) await deleteAccount(throwaway);
}

if (LIST) {
  if (flags.has('--json')) console.log(JSON.stringify(results, null, 2));
  else for (const { id, refs, title, pendingUntil } of results) console.log(`${id.padEnd(5)} ${(pendingUntil ? `pending ${pendingUntil}` : '-').padEnd(15)} ${title}  [${refs}]`);
  process.exit(results.some((result) => result.id === 'RUN') ? 1 : 0);
}

const count = (outcome) => results.filter((result) => result.outcome === outcome).length;
const summary = { project: PROJECT, run: RUN, identity: member ? (member.throwaway ? 'throwaway' : 'member') : 'none', orphan: orphan ? (orphan.throwaway ? 'throwaway' : 'PROBE_ORPHAN_EMAIL') : 'none', pending: [...pendingItems], pass: count('PASS'), fail: count('FAIL'), xfail: count('XFAIL'), skip: count('SKIP'), error: count('ERROR'), leftovers };
if (flags.has('--json')) {
  console.log(JSON.stringify({ ...summary, results }, null, 2));
} else {
  for (const leftover of leftovers) console.log(`LEFTOVER  ${leftover}`);
  console.log(`\n${PROJECT}, identity ${summary.identity}: ${summary.pass} pass, ${summary.fail} fail, ${summary.xfail} expected fail, ${summary.skip} skip, ${summary.error} error, ${leftovers.length} leftover`);
}
process.exit(summary.fail || summary.error || leftovers.length ? 1 : 0);
