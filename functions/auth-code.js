const crypto = require('node:crypto');

const MAX_FAILED_ATTEMPTS = 5;

// How long a verified email stays good for registerMember ([SEC-03]).
const REGISTRATION_WINDOW_MS = 30 * 60 * 1000;

/**
 * Decides the outcome of one guess against a stored email verification code. A 6-digit code
 * has only 900,000 values, so the cap on wrong guesses per code — not the IP rate limit, which
 * rotating IPs defeat — is what makes brute-forcing it impractical.
 *
 * `action` tells the caller what to do with the stored record: `delete` it, `verify` it (mark it
 * verified and open the registration window), `reissue` its token (already verified; the window
 * is not extended), `increment` its failure count, or leave it alone (`none`).
 */
const evaluateCodeAttempt = (record, code, nowMs) => {
  if (!record) return { valid: false, message: 'Code not found', action: 'none' };
  if (nowMs > record.expiresAt) return { valid: false, message: 'Code expired', action: 'delete' };
  if (record.code === code) return { valid: true, action: record.verified === true ? 'reissue' : 'verify' };

  const failedAttempts = (record.failedAttempts || 0) + 1;
  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      valid: false,
      message: 'Too many incorrect attempts. Please request a new code.',
      action: 'delete',
    };
  }
  return { valid: false, message: 'Invalid code', action: 'increment', failedAttempts };
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * The proof verifyAuthCode hands to the browser that entered the code. Without it, anyone holding
 * the invite code and the email could call registerMember during the window and set the password.
 */
const newVerificationToken = () => {
  const token = crypto.randomBytes(16).toString('hex');
  return { token, tokenHash: hashToken(token) };
};

const tokenMatches = (tokenHash, token) => {
  if (typeof token !== 'string' || !token || typeof tokenHash !== 'string') return false;
  const expected = Buffer.from(tokenHash, 'hex');
  const actual = Buffer.from(hashToken(token), 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const isVerifiedForRegistration = (record, token, nowMs) =>
  !!record && record.verified === true && nowMs <= record.expiresAt && tokenMatches(record.tokenHash, token);

module.exports = {
  MAX_FAILED_ATTEMPTS, REGISTRATION_WINDOW_MS, evaluateCodeAttempt, isVerifiedForRegistration,
  newVerificationToken, hashToken,
};
