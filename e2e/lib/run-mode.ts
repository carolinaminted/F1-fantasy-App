import { GuardError } from './guards.ts';

type Env = Record<string, string | undefined>;

export const writesEnabled = (env: Env = process.env): boolean => env.E2E_WRITES === '1';
export const spikesEnabled = (env: Env = process.env): boolean => env.E2E_SPIKES === '1';
export const rateLimitedEnabled = (env: Env = process.env): boolean => env.E2E_RATE_LIMITED === '1';

// What a journeys run leaves out. @write changes staging (E2E_WRITES=1). @rate-limited spends a per-IP
// budget that a repeat run inside 10 minutes would exhaust (E2E_RATE_LIMITED=1).
export function journeyGrepInvert(env: Env = process.env): RegExp | undefined {
  const out = [...(writesEnabled(env) ? [] : ['@write']), ...(rateLimitedEnabled(env) ? [] : ['@rate-limited'])];
  return out.length ? new RegExp(out.join('|')) : undefined;
}

export function assertWriteAllowed(readOnly: boolean, env: Env = process.env): void {
  if (!readOnly && !writesEnabled(env)) throw new GuardError('this test turns read-only off; staging writes need E2E_WRITES=1');
}
