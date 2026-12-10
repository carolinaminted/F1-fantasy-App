const { normalizeEmail } = require('./email-address');
const { INVITE_ERROR, isWellFormedCode } = require('./invite-state');

// A copy of services/validation.ts: the client is TypeScript under Vite and functions are
// CommonJS, so the rules cannot be shared. services/registrationValidationParity.test.ts keeps
// the two in step.
const BLOCKED_SUBSTRINGS = [
  'fuck', 'shit', 'cunt', 'bitch', 'asshole', 'pussy', 'nigger', 'faggot', 'whore',
];
const BLOCKED_WORDS = [
  'admin', 'administrator', 'mod', 'moderator', 'system', 'root', 'support',
  'piss', 'dick', 'cock', 'slut',
];
const DISPLAY_NAME = /^[a-zA-Z0-9 _\-\.]+$/;
const REAL_NAME = /^[a-zA-ZÀ-ÿ '.\-]+$/;
const MIN_PASSWORD = 8;

const toWords = (name) =>
  name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

const displayNameError = (name) => {
  const value = trimmed(name);
  if (!value) return 'Display name cannot be empty.';
  if (value.length > 20) return 'Display name must be 20 characters or less.';
  if (value.length < 3) return 'Display name must be at least 3 characters.';
  if (!DISPLAY_NAME.test(value)) return 'Display name contains invalid characters.';
  const lower = value.toLowerCase();
  if (BLOCKED_SUBSTRINGS.some((s) => lower.includes(s)) || toWords(value).some((w) => BLOCKED_WORDS.includes(w))) {
    return 'Display name contains restricted words.';
  }
  return null;
};

const realNameError = (name, label) => {
  const value = trimmed(name);
  if (!value) return `${label} cannot be empty.`;
  if (value.length > 50) return `${label} must be 50 characters or less.`;
  if (!REAL_NAME.test(value)) return `${label} contains invalid characters.`;
  return null;
};

const fail = (field, message) => ({ ok: false, field, message });

const validateRegistration = (data) => {
  const input = data && typeof data === 'object' ? data : {};
  const email = normalizeEmail(input.email);
  if (!email) return fail('email', 'A valid email address is required.');
  if (!isWellFormedCode(input.invitationCode)) return fail('invitationCode', INVITE_ERROR);

  const firstNameError = realNameError(input.firstName, 'First Name');
  if (firstNameError) return fail('firstName', firstNameError);
  const lastNameError = realNameError(input.lastName, 'Last Name');
  if (lastNameError) return fail('lastName', lastNameError);
  const displayError = displayNameError(input.displayName);
  if (displayError) return fail('displayName', displayError);

  if (typeof input.password !== 'string' || input.password.length < MIN_PASSWORD) {
    return fail('password', `Password must be at least ${MIN_PASSWORD} characters.`);
  }

  return {
    ok: true,
    values: {
      email,
      invitationCode: input.invitationCode,
      password: input.password,
      firstName: trimmed(input.firstName),
      lastName: trimmed(input.lastName),
      displayName: trimmed(input.displayName),
    },
  };
};

module.exports = { validateRegistration, displayNameError, realNameError };
