/**
 * Turns compact rule-test rows into Firebase Rules API TestCases ([SEC-02]). The API evaluates a
 * ruleset source server-side; nothing is deployed and no data is touched.
 */
export const PROJECT = 'formula-fantasy-staging';
export const DOCS = '/databases/(default)/documents';
export const REQUEST_TIME = '2026-12-01T12:00:00Z';
export const OTHER_TIME = '2026-11-01T12:00:00Z';

// Sentinels for "the request's own time" (what serverTimestamp() resolves to) and "any other time".
export const NOW = '$REQUEST_TIME';
export const EARLIER = '$OTHER_TIME';

// `mirror` is users/{uid}.isAdmin. isAdmin() needs it as well as the claim ([SEC-30]), so `revoked`
// is an admin whose role was just removed but whose ID token has not expired.
export const ROLES = {
  anon: null,
  member: { uid: 'm1', token: { email: 'member@example.com' }, member: true, mirror: false },
  other: { uid: 'm2', token: { email: 'other@example.com' }, member: true, mirror: false },
  admin: { uid: 'a1', token: { email: 'admin@example.com', admin: true }, member: true, mirror: true },
  revoked: { uid: 'a2', token: { email: 'revoked@example.com', admin: true }, member: true, mirror: false },
  orphan: { uid: 'o1', token: { email: 'orphan@example.com' }, member: false },
};

// How a timestamp value is written inside a test case. Settled by the Task 1 spike: a plain
// RFC 3339 string (spike, 2026-11-30).
export const encodeTime = (iso) => iso;

const substitute = (value) => {
  if (value === NOW) return encodeTime(REQUEST_TIME);
  if (value === EARLIER) return encodeTime(OTHER_TIME);
  if (Array.isArray(value)) return value.map(substitute);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v)]));
  }
  return value;
};

export const validateCases = (rows) => {
  const seen = new Set();
  for (const [name, role, , , , , expect] of rows) {
    if (!(role in ROLES)) throw new Error(`${name}: unknown role ${role}`);
    if (expect !== 'ALLOW' && expect !== 'DENY') throw new Error(`${name}: expect must be ALLOW or DENY`);
    if (seen.has(name)) throw new Error(`duplicate case name: ${name}`);
    seen.add(name);
  }
};

export const expandCase = ([, role, method, path, incoming, existing, expect]) => {
  const who = ROLES[role];
  // A signed-out request has request.auth == null in production; leaving auth out makes it
  // undefined instead, so isSignedIn() errors rather than returning false (seen in the spike).
  const request = { path: `${DOCS}/${path}`, method, time: REQUEST_TIME, auth: who ? { uid: who.uid, token: who.token } : null };
  if (incoming) request.resource = { data: substitute(incoming) };
  const testCase = { expectation: expect, request };
  if (existing) testCase.resource = { data: substitute(existing) };
  if (who) {
    testCase.functionMocks = [{
      function: 'exists',
      args: [{ exactValue: `${DOCS}/users/${who.uid}` }],
      result: { value: who.member },
    }];
    if (who.member) {
      testCase.functionMocks.push({
        function: 'get',
        args: [{ exactValue: `${DOCS}/users/${who.uid}` }],
        result: { value: { data: { isAdmin: who.mirror } } },
      });
    }
  }
  return testCase;
};

export const buildRequestBody = (source, rows) => ({
  source: { files: [{ name: 'firestore.rules', content: source }] },
  testSuite: { testCases: rows.map(expandCase) },
});

// The API reports state SUCCESS for a DENY expectation when evaluation errored, because Firestore
// treats an error as a deny. Only a real evaluation error carries `errorPosition` (and an
// "Error: ..." debug message); a clean allow or deny has neither (probe, 2026-12-02). Such a case
// proves nothing about the rule, so it fails whatever it expected.
const evaluationError = (result) => {
  const messages = (result.debugMessages || []).filter((m) => m.startsWith('Error: ')).map((m) => m.slice('Error: '.length));
  const at = result.errorPosition;
  if (!messages.length && !at) return null;
  return `evaluation error: ${messages.length ? messages.join(' ') : `at line ${at.line}, column ${at.column}`}`;
};

export const compareResults = (rows, response) => {
  const results = response.testResults || [];
  if (results.length !== rows.length) throw new Error(`expected ${rows.length} results, got ${results.length}`);
  return rows.map((row, i) => {
    const error = evaluationError(results[i]);
    if (error) return { name: row[0], expect: row[6], ok: false, error: true, detail: error };
    return {
      name: row[0],
      expect: row[6],
      ok: results[i].state === 'SUCCESS',
      detail: (results[i].debugMessages || []).join(' '),
    };
  });
};
