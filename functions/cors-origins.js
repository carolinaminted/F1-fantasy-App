const { resolveServingProjectId } = require('./runtime-service-account');

const STAGING_ORIGINS = Object.freeze([
  'https://f1.staging.carolinaminted.net',
  'http://localhost:3000',
]);

const PRODUCTION_ORIGINS = Object.freeze([
  'https://f1.carolinaminted.net',
  // The zero-traffic candidate deploy-production.sh tags p<sha>; its smoke test (the
  // candidate-verified gate) signs in and writes through these callables from this origin.
  // The sha is `git rev-parse --short`, which git lengthens past 7 as the repository grows.
  /^https:\/\/p[0-9a-f]{7,40}---lights-out-league-web-lhnygdejra-uw\.a\.run\.app$/,
]);

/**
 * The browser origins each project's callables answer [SEC-23]. With `cors: true` any site could
 * drive a signed-in member's session against them; a foreign origin now gets no
 * Access-Control-Allow-Origin header and the browser refuses the response.
 *
 * formula-fantasy-1 is listed because its idle callables load from the same index.js as its
 * scoring triggers, and because the portal resolves to it (below).
 */
const CORS_ORIGINS_BY_PROJECT = new Map([
  ['formula-fantasy-staging', STAGING_ORIGINS],
  ['lights-out-league-prod', PRODUCTION_ORIGINS],
  ['formula-fantasy-1', PRODUCTION_ORIGINS],
]);

/**
 * An unlisted project throws rather than resolving to an empty list: the SDK reads an empty list
 * as "CORS off", which would break the app in the browser with nothing in the deploy to say why.
 */
const resolveCorsOrigins = (environment = process.env) => {
  const projectId = resolveServingProjectId(environment);
  const origins = CORS_ORIGINS_BY_PROJECT.get(projectId);
  if (!origins) {
    throw new Error(`No CORS origins are listed for project "${projectId}" in functions/cors-origins.js.`);
  }
  return [...origins];
};

module.exports = { CORS_ORIGINS_BY_PROJECT, resolveCorsOrigins };
