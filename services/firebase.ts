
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
import { firebaseConfig } from '../firebaseConfig.ts';

// Initialize Firebase
const app = initializeApp(firebaseConfig);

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
