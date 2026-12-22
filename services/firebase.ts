
// Fix: Use scoped @firebase packages for imports to resolve module errors.
import { initializeApp } from "@firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "@firebase/auth";
import { getFirestore } from "@firebase/firestore";
import { getFunctions } from "@firebase/functions";
import { getAnalytics } from "@firebase/analytics";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "@firebase/app-check";
import { firebaseConfig } from '../firebaseConfig.ts';
import { resolveAppCheckSettings } from './appCheck.ts';

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// App Check, staging only (see appCheck.ts). The debug token is read only in dev builds, so
// `vite build` compiles the branch away and no bundle carries it.
const appCheckSettings = resolveAppCheckSettings({
  siteKey: import.meta.env.VITE_APPCHECK_SITE_KEY,
  debugToken: import.meta.env.DEV ? import.meta.env.VITE_APPCHECK_DEBUG_TOKEN : undefined,
});
if (appCheckSettings) {
  if (appCheckSettings.debugToken) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      appCheckSettings.debugToken;
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSettings.siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

// Analytics is enabled in production but intentionally not configured in staging.
export const analytics = firebaseConfig.measurementId ? getAnalytics(app) : null;

// Export Firebase services
// getAuth() with its popup/redirect resolver left out. Sign-in is email and password only, and
// the resolver would load apis.google.com/js/api.js and a firebaseapp.com iframe on every
// mobile and Safari page load, which the Content-Security-Policy does not allow.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
export const db = getFirestore(app);

// IMPORTANT: The region here must match your Google Cloud deployment region.
// Default is 'us-central1'. If you deployed to 'us-east1', change it here.
export const functions = getFunctions(app, 'us-central1');
