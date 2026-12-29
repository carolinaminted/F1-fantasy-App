/** What a member sees when signing in or asking for a password reset fails. Pure, so it is tested without Firebase. */

const codeOf = (err: unknown): string => {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' ? code : '';
};

export const signInErrorMessage = (err: unknown): string => {
  const code = codeOf(err);
  if (code === 'auth/network-request-failed') return "Couldn't reach the server. Check your connection and try again.";
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes, or reset your password.';
  return 'Invalid email or password. Please try again.';
};

/**
 * The server answers a reset request the same whether or not the address has an account, so a
 * failure that reaches the browser says nothing about the account and can be shown as one.
 */
export const resetFailureMessage = (err: unknown): string => {
  const code = codeOf(err);
  if (code === 'functions/resource-exhausted' || code === 'resource-exhausted' || code === 'rate_limited') {
    return 'Too many attempts. Please wait a few minutes.';
  }
  return 'The reset link was not sent. Check your connection and try again.';
};
