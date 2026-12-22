const { HttpsError } = require('firebase-functions/v2/https');

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RESETS_PER_ADDRESS_PER_DAY = 5;
const MAILS_PER_DAY = 200;

const tooMany = (message) => new HttpsError('resource-exhausted', message, { reason: 'address_limited' });

/**
 * One mail for one address: one a minute, and `dailyMax` a day when given ([SEC-22]). In a
 * transaction, because two calls that both read before either writes would both pass. expireAt is
 * the field the Firestore TTL policy deletes on ([SEC-31]).
 */
const claimAddressSlot = (db, Timestamp, { kind, email, now, dailyMax = Infinity }) => {
  const ref = db.doc(`rate_limits/${kind}_${email}`);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const stored = snap.exists ? snap.data() : { count: 0, windowEndsAt: 0, lastAttemptAt: 0 };
    if (now - stored.lastAttemptAt < MINUTE_MS) throw tooMany('Too many attempts. Please wait 1 minute.');
    const open = now < stored.windowEndsAt;
    const count = open ? stored.count : 0;
    const windowEndsAt = open ? stored.windowEndsAt : now + DAY_MS;
    if (count >= dailyMax) throw tooMany('Too many attempts for this address. Please try again tomorrow.');
    t.set(ref, { count: count + 1, windowEndsAt, lastAttemptAt: now, expireAt: Timestamp.fromMillis(windowEndsAt) });
  });
};

/** Takes one of the project's mails for the UTC day. False once they are used up. */
const claimDailyMail = (db, Timestamp, { now }) => {
  const ref = db.doc(`rate_limits/mail_day_${new Date(now).toISOString().slice(0, 10)}`);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const count = snap.exists ? snap.data().count : 0;
    if (count >= MAILS_PER_DAY) return false;
    t.set(ref, { count: count + 1, expireAt: Timestamp.fromMillis(now + 2 * DAY_MS) });
    return true;
  });
};

module.exports = { claimAddressSlot, claimDailyMail, RESETS_PER_ADDRESS_PER_DAY, MAILS_PER_DAY, MINUTE_MS, DAY_MS };
