const { claimAddressSlot, claimDailyMail, RESETS_PER_ADDRESS_PER_DAY } = require('./mail-limits');

// The slowest of 11 successful resets on staging took 3.3 s (logs read 2026-12-21).
const RESPONSE_FLOOR_MS = 4000;

/**
 * Answers the same, and no sooner than RESPONSE_FLOOR_MS, whether or not the address has an account,
 * so neither the reply nor its timing tells a caller which addresses are registered ([SEC-22]).
 */
const requestPasswordReset = async (deps, { email }) => {
  const { db, Timestamp, logger, generateLink, sendMail } = deps;
  const now = deps.now || Date.now;
  const sleep = deps.sleep || ((ms) => new Promise((resolve) => { setTimeout(resolve, ms); }));

  const startedAt = now();
  await claimAddressSlot(db, Timestamp, { kind: 'reset', email, now: startedAt, dailyMax: RESETS_PER_ADDRESS_PER_DAY });

  let stage = 'link';
  try {
    const link = await generateLink(email);
    stage = 'cap';
    if (await claimDailyMail(db, Timestamp, { now: startedAt })) {
      stage = 'send';
      await sendMail(link);
    } else {
      logger.warn('mail_daily_cap', { event: 'mail_daily_cap', operation: 'password_reset' });
    }
  } catch (err) {
    logger.error('password_reset_failed', {
      event: 'password_reset_failed', stage, code: err.code, message: err.message, responseCode: err.responseCode, command: err.command,
    });
  }
  const left = startedAt + RESPONSE_FLOOR_MS - now();
  if (left > 0) await sleep(left);
  return { success: true };
};

module.exports = { requestPasswordReset, RESPONSE_FLOOR_MS };
