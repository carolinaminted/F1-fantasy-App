import type { HttpsCallableOptions } from '@firebase/functions';

export interface AppCheckSettings {
  siteKey: string;
  debugToken: string | null;
}

/**
 * App Check runs only in a build whose env sets VITE_APPCHECK_SITE_KEY (staging). The caller reads
 * each variable by name and the debug token only in dev builds: passing import.meta.env whole would
 * make Vite inline every VITE_* value, a developer's debug token included, into the bundle.
 */
export const resolveAppCheckSettings = ({ siteKey, debugToken }: {
  siteKey: string | undefined;
  debugToken: string | undefined;
}): AppCheckSettings | null => {
  const key = siteKey?.trim();
  if (!key) return null;
  return { siteKey: key, debugToken: debugToken?.trim() || null };
};

/** These consume their token on the server, so each call needs a fresh limited-use one. */
export const LIMITED_USE_CALLABLES: ReadonlySet<string> = new Set(['sendAuthCode', 'sendPasswordResetLink']);

export const withAppCheckOptions = (
  name: string,
  options?: HttpsCallableOptions,
): HttpsCallableOptions | undefined =>
  LIMITED_USE_CALLABLES.has(name) ? { ...options, limitedUseAppCheckTokens: true } : options;
