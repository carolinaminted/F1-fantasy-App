import {
  httpsCallable,
  httpsCallableFromURL,
  type HttpsCallable,
  type HttpsCallableOptions,
} from '@firebase/functions';
import { functions } from './firebase.ts';
import { withAppCheckOptions } from './appCheck.ts';
import type { PickSelection } from '../types.ts';

const portalFunctionsBaseUrl = import.meta.env.VITE_PORTAL_FUNCTIONS_BASE_URL?.trim();

const callableUrl = (name: string): string | null => {
  if (!portalFunctionsBaseUrl) return null;

  const baseUrl = new URL(portalFunctionsBaseUrl);
  if (baseUrl.protocol !== 'https:') {
    throw new Error('VITE_PORTAL_FUNCTIONS_BASE_URL must use HTTPS.');
  }

  return `${baseUrl.toString().replace(/\/$/, '')}/${encodeURIComponent(name)}`;
};

/**
 * Uses the Firebase project's named callable by default. A portal build can
 * opt into the same callable contract in another Google Cloud project by
 * supplying the stable Cloud Functions base URL.
 */
export const getCallable = <RequestData = unknown, ResponseData = unknown>(
  name: string,
  options?: HttpsCallableOptions,
): HttpsCallable<RequestData, ResponseData> => {
  const url = callableUrl(name);
  const callableOptions = withAppCheckOptions(name, options);
  return url
    ? httpsCallableFromURL<RequestData, ResponseData>(functions, url, callableOptions)
    : httpsCallable<RequestData, ResponseData>(functions, name, callableOptions);
};

/** Room for a cold start, but short enough that an unanswered Lock In ends in "not saved". */
const SUBMIT_PICKS_TIMEOUT_MS = 30_000;

type Lineup = Pick<PickSelection, 'aTeams' | 'bTeam' | 'aDrivers' | 'bDrivers' | 'fastestLap'>;

/**
 * Saves the signed-in member's own lineup through the server, which checks the lock and the league
 * rules first. Only the five lineup fields are sent: submittedAt, submittedBy and penalties are the
 * server's. Resolves only when the server confirms the save.
 */
export const submitPicks = async (eventId: string, picks: PickSelection): Promise<void> => {
  const { aTeams, bTeam, aDrivers, bDrivers, fastestLap } = picks;
  const call = getCallable<{ eventId: string; picks: Lineup }, { ok: boolean }>(
    'submitPicks',
    { timeout: SUBMIT_PICKS_TIMEOUT_MS },
  );
  const { data } = await call({ eventId, picks: { aTeams, bTeam, aDrivers, bDrivers, fastestLap } });
  if (data?.ok !== true) throw new Error('submitPicks did not confirm the save.');
};
