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
    // The server says how long: a minute for this address, ten for this network, tomorrow for the daily cap.
    return message || 'Too many requests. Please wait a moment before trying again.';
  }
  if (code === 'not-found' || code === 'functions/not-found') return INVITE_TIED_MESSAGE;
  return message || 'Failed to process request. Please check your connection.';
};

/**
 * Whether a refused registration may follow one that went through. registerMember deletes the
 * verification record when it commits, so a second tap after a reply that never arrived is
 * refused as an expired verification although the account exists.
 */
export const mayAlreadyBeRegistered = (err: unknown): boolean => {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  return code === 'failed-precondition' || code === 'functions/failed-precondition';
};
