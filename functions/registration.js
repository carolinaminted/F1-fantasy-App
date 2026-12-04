const { HttpsError } = require('firebase-functions/v2/https');
const { INVITE_ERROR, isWellFormedCode, evaluateInvite, isReservedFor } = require('./invite-state');
const { validateRegistration } = require('./registration-validation');
const { isVerifiedForRegistration } = require('./auth-code');

const EXPIRED_MESSAGE = 'Your verification expired. Request a new code.';
const ALREADY_REGISTERED_MESSAGE = 'This email is already registered. Sign in instead.';

const inviteError = () => new HttpsError('not-found', INVITE_ERROR);
const dataOf = (snap) => (snap.exists ? snap.data() : null);

/** Locks the invite to this email, or refuses it. Called by sendAuthCode before any mail goes out. */
const claimInviteForEmail = async (db, FieldValue, code, email) => {
  if (!isWellFormedCode(code)) throw inviteError();
  const ref = db.doc(`invitation_codes/${code}`);
  await db.runTransaction(async (t) => {
    const action = evaluateInvite(dataOf(await t.get(ref)), email);
    if (action === 'deny') throw inviteError();
    if (action === 'lock') {
      t.update(ref, { status: 'reserved', reservedEmail: email, reservedAt: FieldValue.serverTimestamp() });
    }
  });
};

/**
 * Creates a member. The Auth user and the Firestore documents cannot be written atomically, so the
 * user is created first and deleted again if the documents do not commit. Two registrations cannot
 * both succeed: the invite is locked to one email and Auth refuses a duplicate email.
 */
const registerMember = async ({ db, auth, FieldValue, logger }, data, nowMs) => {
  const checked = validateRegistration(data);
  if (!checked.ok) throw new HttpsError('invalid-argument', checked.message);
  const { email, invitationCode, password, firstName, lastName, displayName } = checked.values;

  const verificationRef = db.doc(`email_verifications/${email}`);
  const inviteRef = db.doc(`invitation_codes/${invitationCode}`);
  const [verification, invite] = await Promise.all([verificationRef.get(), inviteRef.get()]);
  if (!isVerifiedForRegistration(dataOf(verification), data?.verificationToken, nowMs)) throw new HttpsError('failed-precondition', EXPIRED_MESSAGE);
  if (!isReservedFor(dataOf(invite), email)) throw inviteError();

  let uid;
  try {
    ({ uid } = await auth.createUser({ email, password, displayName, emailVerified: true }));
  } catch (error) {
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', ALREADY_REGISTERED_MESSAGE);
    if (error.code === 'auth/invalid-password') throw new HttpsError('invalid-argument', error.message);
    throw error;
  }

  try {
    await db.runTransaction(async (t) => {
      const current = dataOf(await t.get(inviteRef));
      // A retried callback after a commit that landed sees its own write; the member already exists.
      if (current?.status === 'used' && current.usedBy === uid) return;
      if (!isReservedFor(current, email)) throw inviteError();
      t.set(db.doc(`users/${uid}`), {
        displayName, email, firstName, lastName, duesPaidStatus: 'Unpaid', createdAt: FieldValue.serverTimestamp(),
      });
      t.set(db.doc(`public_users/${uid}`), {
        displayName, totalPoints: 0, rank: 999, breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 },
      });
      t.update(inviteRef, { status: 'used', usedBy: uid, usedByEmail: email, usedAt: FieldValue.serverTimestamp() });
      t.delete(verificationRef);
    });
  } catch (error) {
    let orphaned = false;
    try {
      await auth.deleteUser(uid);
    } catch {
      orphaned = true;
      // Structured so a log-based alert can key on it ([SEC-10]): an Auth user with no profile.
      logger.error('registration_orphan', { event: 'registration_orphan', uid });
    }
    // An orphan means the client must not be told its invite was refused: the account exists.
    if (error instanceof HttpsError && !orphaned) throw error;
    logger.error('registration_failed', { event: 'registration_failed', uid, error: error.message });
    throw new HttpsError('internal', 'Registration failed. Please try again.');
  }

  logger.info('member_registered', { event: 'member_registered', uid });
  return { ok: true };
};

module.exports = { claimInviteForEmail, registerMember, EXPIRED_MESSAGE, ALREADY_REGISTERED_MESSAGE };
