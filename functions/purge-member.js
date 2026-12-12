const { HttpsError } = require('firebase-functions/v2/https');

const LIVE_COLLECTIONS = ['users', 'public_users', 'userPicks', 'career_stats'];

/**
 * Removes a member ([M-3]). The sign-in account goes first, so they are locked out at once; then
 * every live record goes in one transaction, so nothing is left half-deleted. A run that dies
 * between the two is re-run: an account that is already gone is not an error. Archived seasons
 * keep the member, because past standings keep everyone who took part.
 *
 * Admins are refused: removing one would bypass setAdminRole's last-admin guard.
 */
const purgeMember = async ({ auth, db, FieldValue }, { actorUid, uid }) => {
  if (typeof uid !== 'string' || !uid || uid.length > 128) {
    throw new HttpsError('invalid-argument', 'uid is required.');
  }
  if (uid === actorUid) throw new HttpsError('failed-precondition', 'You cannot delete yourself.');

  const profile = await db.doc(`users/${uid}`).get();
  let account = null;
  try {
    account = await auth.getUser(uid);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
  if (!profile.exists && !account) throw new HttpsError('not-found', 'No member has that id.');
  if (account?.customClaims?.admin === true || profile.data()?.isAdmin === true) {
    throw new HttpsError('failed-precondition', 'Remove their admin role before deleting them.');
  }

  if (account) await auth.deleteUser(uid);

  const [dues, invites] = await Promise.all([
    db.collection('dues_payments').where('uid', '==', uid).get(),
    db.collection('invitation_codes').where('usedBy', '==', uid).get(),
  ]);
  await db.runTransaction(async (t) => {
    LIVE_COLLECTIONS.forEach((name) => t.delete(db.doc(`${name}/${uid}`)));
    dues.docs.forEach((d) => t.delete(d.ref));
    invites.docs.forEach((d) => t.update(d.ref, {
      status: 'active',
      usedBy: FieldValue.delete(), usedByEmail: FieldValue.delete(), usedAt: FieldValue.delete(),
      reservedEmail: FieldValue.delete(), reservedAt: FieldValue.delete(),
    }));
  });

  return { uid, accountDeleted: !!account, duesDeleted: dues.size, invitesReopened: invites.size };
};

module.exports = { purgeMember };
