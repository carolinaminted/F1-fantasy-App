/**
 * What a member sees when Lock In does not save. The reasons are the stable `details.reason`
 * values functions/submit-picks.js throws. Pure, so it is tested without Firebase.
 */
export const OFFLINE_MESSAGE = "You're offline — your picks were NOT saved. Reconnect and tap Lock In again.";
export const NOT_SAVED_MESSAGE = 'Your picks were NOT saved. Check your connection and tap Lock In again.';
// The server gives one answer for a dead session and for a missing App Check token, with no reason
// to tell them apart, so the message has to cover both.
export const NOT_VERIFIED_MESSAGE = 'Your picks were NOT saved. Reload the page and sign in again. If it keeps happening, turn off any content blocker for this site.';

const PRECONDITION_MESSAGES = new Map<string, string>([
  ['season_closed', 'Picks are closed until the new season opens.'],
  ['not_scored', "This race isn't open for picks."],
  ['locked', 'Picks for this race are locked.'],
]);

const codeOf = (err: unknown): string => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code.replace(/^functions\//, '') : '';
};

const reasonOf = (err: unknown): string => {
  const reason = (err as { details?: { reason?: unknown } } | null)?.details?.reason;
  return typeof reason === 'string' ? reason : '';
};

export const isLockedRefusal = (err: unknown): boolean =>
  codeOf(err) === 'failed-precondition' && reasonOf(err) === 'locked';

export const submitPicksErrorMessage = (err: unknown, online: boolean): string => {
  // The SDK reports a request that never left the device as `internal`, the same code as a server
  // crash, so the browser's own offline flag is the only way to tell the two apart.
  if (!online) return OFFLINE_MESSAGE;
  const code = codeOf(err);
  if (code === 'unauthenticated') return NOT_VERIFIED_MESSAGE;
  if (code === 'resource-exhausted') return 'Too many attempts — wait a few minutes.';
  if (code === 'failed-precondition') return PRECONDITION_MESSAGES.get(reasonOf(err)) ?? NOT_SAVED_MESSAGE;
  if (code === 'invalid-argument') {
    const message = (err as { message?: unknown } | null)?.message;
    return typeof message === 'string' && message ? message : NOT_SAVED_MESSAGE;
  }
  if (code === 'deadline-exceeded' || code === 'unavailable') return OFFLINE_MESSAGE;
  return NOT_SAVED_MESSAGE;
};
