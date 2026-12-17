import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore/lite';

export const ADMIN_EMAIL = 'anamul.ipa@gmail.com';

const useFirebaseEmulator =
  import.meta.env.DEV &&
  import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as
    | string
    | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isFirebaseConfigured(): boolean {
  if (useFirebaseEmulator) return true;
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedFirestore: Firestore | null = null;
let firestoreEmulatorConnected = false;
let authEmulatorConnected = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedApp) return cachedApp;
  const existing = getApps();
  const effectiveConfig = useFirebaseEmulator
    ? {
        ...firebaseConfig,
        apiKey: firebaseConfig.apiKey || 'demo-api-key',
        projectId: firebaseConfig.projectId || 'demo-sukoon',
        appId: firebaseConfig.appId || '1:000000000000:web:demosukoon',
      }
    : firebaseConfig;
  cachedApp =
    existing.length > 0 ? existing[0] : initializeApp(effectiveConfig);
  return cachedApp;
}

export function getFirestoreDb(): Firestore | null {
  if (cachedFirestore) return cachedFirestore;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedFirestore = getFirestore(app);
  if (useFirebaseEmulator && !firestoreEmulatorConnected) {
    connectFirestoreEmulator(cachedFirestore, '127.0.0.1', 8080);
    firestoreEmulatorConnected = true;
  }
  return cachedFirestore;
}

/**
 * Dynamically loads `firebase/auth` ONLY when needed,
 * keeping the auth SDK completely out of the main bundle for regular users.
 */
export async function loadFirebaseAuth() {
  const app = getFirebaseApp();
  if (!app) return null;
  const authModule = await import('firebase/auth');
  const auth = authModule.getAuth(app);
  if (useFirebaseEmulator && !authEmulatorConnected) {
    authModule.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
    authEmulatorConnected = true;
  }
  return { auth, authModule };
}

export function isAuthorizedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}
