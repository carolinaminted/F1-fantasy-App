/** What an invitee sees when a verification code cannot be sent. Pure, so it is tested without Firebase. */

/**
 * An invitation locks to the first address that asks for a code with it ([SEC-03]). The server
 * answers every refusal alike; by this step the code has already been accepted, so a refusal here
 * means it is locked to another address, most often a mistyped one.
 */
export const INVITE_TIED_MESSAGE =
  "This invitation can't be used with this email address. If you entered a different address before, use that one, or ask the league admin to unlock your code.";

export const sendCodeErrorMessage = (err: unknown): string => {
  const { code, message } = (err ?? {}) as { code?: string; message?: string };
  if (code === 'resource-exhausted' || code === 'functions/resource-exhausted' || code === 'rate_limited') {
    return 'Too many requests. Please wait a moment before trying again.';
  }
  if (code === 'not-found' || code === 'functions/not-found') return INVITE_TIED_MESSAGE;
  return message || 'Failed to process request. Please check your connection.';
};
