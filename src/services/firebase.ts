import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  getAuth,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getFirebaseConfig } from './configStorage';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export interface FirebaseHandles {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

export function initFirebaseIfConfigured(): FirebaseHandles | null {
  const config = getFirebaseConfig();
  if (!config) return null;

  if (cachedApp && cachedAuth && cachedDb) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  }

  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(config);
  cachedAuth = getAuth(cachedApp);
  try {
    cachedDb = initializeFirestore(cachedApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      ignoreUndefinedProperties: true,
    });
  } catch {
    // Fallback if Firestore was already initialized or IndexedDB is unavailable
    cachedDb = getFirestore(cachedApp);
  }

  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export async function signInWithGoogle(): Promise<void> {
  const handles = initFirebaseIfConfigured();
  if (!handles) throw new Error('Firebase is not configured yet.');
  const provider = new GoogleAuthProvider();
  await signInWithPopup(handles.auth, provider);
}

export async function signInAsGuest(): Promise<void> {
  const handles = initFirebaseIfConfigured();
  if (!handles) throw new Error('Firebase is not configured yet.');
  await signInAnonymously(handles.auth);
}

export async function signOutFirebase(): Promise<void> {
  const handles = initFirebaseIfConfigured();
  if (!handles) return;
  await signOut(handles.auth);
}
