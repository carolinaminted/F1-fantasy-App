import { execFileSync } from 'node:child_process';
import type { BrowserContext } from '@playwright/test';

// Staging refuses callables without App Check ([SEC-06]), and a headless browser scores too low for
// reCAPTCHA. The harness has its own debug token: E2E_APPCHECK_TOKEN, or this Keychain item on a Mac.
const KEYCHAIN = ['find-generic-password', '-s', 'LOL App Check e2e-harness', '-a', 'staging', '-w'];

let cached: string | null | undefined;
export function appCheckToken(env: Record<string, string | undefined> = process.env, readKeychain = fromKeychain): string | null {
  if (env.E2E_APPCHECK_TOKEN) return env.E2E_APPCHECK_TOKEN;
  if (cached === undefined) cached = readKeychain();
  return cached;
}

function fromKeychain(): string | null {
  if (process.platform !== 'darwin') return null;
  try { return execFileSync('security', KEYCHAIN, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { return null; }
}

// Runs in every frame, so it checks the host: the reCAPTCHA frame must never see the token.
export const setDebugToken = ([token, hosts]: [string, string[]]): void => {
  if (hosts.includes(location.hostname)) (self as unknown as Record<string, string>).FIREBASE_APPCHECK_DEBUG_TOKEN = token;
};

export const APP_HOSTS = ['f1.staging.carolinaminted.net', '127.0.0.1', 'localhost'];

export async function useAppCheckToken(context: BrowserContext): Promise<void> {
  const token = appCheckToken();
  if (!token) throw new Error('no App Check debug token: set E2E_APPCHECK_TOKEN, or add the "LOL App Check e2e-harness" Keychain item');
  await context.addInitScript(setDebugToken, [token, APP_HOSTS] as [string, string[]]);
}
