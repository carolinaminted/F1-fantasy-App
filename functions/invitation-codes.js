const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_BATCH = 50;
const MAX_TRIES = 5;

const block = (randomInt) => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const generateInvitationCode = (randomInt = crypto.randomInt) => `LOL-${block(randomInt)}-${block(randomInt)}`;

// Firestore's ALREADY_EXISTS, raised by create() on an existing document.
const isAlreadyExists = (error) => error && error.code === 6;

const createInvitationCodes = async (db, FieldValue, { count, createdBy }, randomInt = crypto.randomInt) => {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
    throw new HttpsError('invalid-argument', `count must be a whole number from 1 to ${MAX_BATCH}.`);
  }
  const codes = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 1; ; attempt++) {
      const code = generateInvitationCode(randomInt);
      try {
        await db.doc(`invitation_codes/${code}`).create({
          code, status: 'active', createdAt: FieldValue.serverTimestamp(), createdBy,
        });
        codes.push(code);
        break;
      } catch (error) {
        if (!isAlreadyExists(error) || attempt >= MAX_TRIES) throw error;
      }
    }
  }
  return codes;
};

module.exports = { MAX_BATCH, generateInvitationCode, createInvitationCodes };
