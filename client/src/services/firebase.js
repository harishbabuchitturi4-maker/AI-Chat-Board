const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

function hasValidValue(val) {
  return Boolean(val && typeof val === 'string' && !val.startsWith('your_') && val.trim().length > 0);
}

export const isFirebaseConfigured =
  hasValidValue(firebaseConfig.apiKey) &&
  hasValidValue(firebaseConfig.authDomain) &&
  hasValidValue(firebaseConfig.projectId) &&
  hasValidValue(firebaseConfig.appId);

let initPromise = null;
let cachedServices = { app: null, auth: null, db: null };

export async function getFirebaseServices() {
  if (!isFirebaseConfigured) {
    return cachedServices;
  }
  if (cachedServices.app) {
    return cachedServices;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const [{ initializeApp, getApps }, { getAuth }, { getFirestore }] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const db = getFirestore(app);
      cachedServices = { app, auth, db };
      return cachedServices;
    })();
  }
  return initPromise;
}

export async function getFirebaseIdToken() {
  if (!isFirebaseConfigured) return null;
  const { auth } = await getFirebaseServices();
  const user = auth?.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

const FIREBASE_ERROR_MAP = {
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/weak-password': 'Password should be at least 6 characters long.',
  'auth/user-not-found': 'No account found with this email address.',
  'auth/wrong-password': 'Incorrect password. Please try again.',
  'auth/invalid-credential': 'Invalid email or password. Please check your credentials and try again.',
  'auth/too-many-requests': 'Too many failed attempts. Please wait a few minutes and try again.',
  'auth/popup-closed-by-user': 'Google sign-in popup was closed before completing.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase Authentication.',
  'permission-denied': 'Database permission denied. Check your Firestore security rules.',
  unavailable: 'Firestore is temporarily unavailable. Check your connection and try again.',
};

export function mapFirebaseError(err, fallback = 'An unexpected authentication or database error occurred.') {
  if (!err) return fallback;
  const code = err.code || '';
  if (FIREBASE_ERROR_MAP[code]) {
    return FIREBASE_ERROR_MAP[code];
  }
  if (err.message && !err.message.includes('Firebase:')) {
    return err.message;
  }
  return fallback;
}
