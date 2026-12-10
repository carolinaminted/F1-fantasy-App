/**
 * What an invitation allows for a given email. An invite locks to the first email that asks for a
 * verification code with it, so one leaked code cannot be used to send our mail to many
 * addresses ([SEC-03]).
 */
const INVITE_ERROR = 'Invalid or used invitation code.';

// Codes are Firestore document IDs: a slash would address a different document.
const CODE_PATTERN = /^[A-Z0-9-]{1,32}$/;

const isWellFormedCode = (code) => typeof code === 'string' && CODE_PATTERN.test(code);

const isRedeemable = (invite) => !!invite && (invite.status === 'active' || invite.status === 'reserved');

const evaluateInvite = (invite, email) => {
  if (!invite) return 'deny';
  // Codes reserved before [SEC-03] carry no reservedEmail; the first email to use one takes it.
  if (invite.status === 'active' || (invite.status === 'reserved' && !invite.reservedEmail)) return 'lock';
  if (invite.status === 'reserved' && invite.reservedEmail === email) return 'allow';
  return 'deny';
};

const isReservedFor = (invite, email) =>
  !!invite && invite.status === 'reserved' && invite.reservedEmail === email;

module.exports = { INVITE_ERROR, isWellFormedCode, isRedeemable, evaluateInvite, isReservedFor };
