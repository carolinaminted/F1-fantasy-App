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
