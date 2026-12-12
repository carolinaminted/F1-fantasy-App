/**
 * What Database Manager may change ([M-8]). It writes any document as raw JSON, past every check
 * the dedicated admin pages make, so the data that decides standings is read-only here. Anything
 * else stays editable for emergency fixes. The rules are the real boundary; this stops the
 * one-slip mistakes they allow an admin.
 */
export type DocAccess = { canSave: boolean; canDelete: boolean; note?: string };

const SCORING_STATE = new Set([
  'race_results', 'scoring_config', 'entities', 'event_schedules', 'season_calendar', 'cancelled_events', 'pick_trends',
]);

const FULL: DocAccess = { canSave: true, canDelete: true };

export const docAccess = (collection: string, docId: string): DocAccess => {
  if (collection === 'app_state' && SCORING_STATE.has(docId)) {
    return {
      canSave: false, canDelete: false,
      note: 'Scoring data: change it from its own admin page, which checks it before saving.',
    };
  }
  if (collection === 'public_users') {
    return {
      canSave: false, canDelete: false,
      note: 'Standings rows are written by the scorer. Use Delete member on the member\'s profile to remove one.',
    };
  }
  if (collection === 'admin_logs') {
    return { canSave: false, canDelete: false, note: 'The audit log cannot be changed.' };
  }
  if (collection === 'email_verifications' || collection === 'rate_limits_ip') {
    return { canSave: false, canDelete: true, note: 'Written by the server. Delete clears it, for example to lift a lockout.' };
  }
  return FULL;
};
