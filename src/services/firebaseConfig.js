import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBRF4N4iSYqIxoZr5vBoT_9gIAEEr38yrU',
  authDomain: 'mavisstudy-e6f51.firebaseapp.com',
  projectId: 'mavisstudy-e6f51',
  storageBucket: 'mavisstudy-e6f51.firebasestorage.app',
  messagingSenderId: '589778545363',
  appId: '1:589778545363:web:111d169abd8648f0404226',
  measurementId: 'G-88Z1E5SJLR',
};

const PLACEHOLDER_VALUES = new Set([
  '',
  'undefined',
  'null',
  'your_api_key_here',
  'your_firebase_api_key',
  'REPLACE_ME',
]);

function readEnvOrDefault(key, fallbackValue) {
  const val = String(import.meta.env?.[key] ?? '').trim();
  return PLACEHOLDER_VALUES.has(val) ? fallbackValue : val;
}

export const firebaseConfig = {
  apiKey: readEnvOrDefault('VITE_FIREBASE_API_KEY', DEFAULT_FIREBASE_CONFIG.apiKey),
  authDomain: readEnvOrDefault('VITE_FIREBASE_AUTH_DOMAIN', DEFAULT_FIREBASE_CONFIG.authDomain),
  projectId: readEnvOrDefault('VITE_FIREBASE_PROJECT_ID', DEFAULT_FIREBASE_CONFIG.projectId),
  storageBucket: readEnvOrDefault(
    'VITE_FIREBASE_STORAGE_BUCKET',
    DEFAULT_FIREBASE_CONFIG.storageBucket
  ),
  messagingSenderId: readEnvOrDefault(
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    DEFAULT_FIREBASE_CONFIG.messagingSenderId
  ),
  appId: readEnvOrDefault('VITE_FIREBASE_APP_ID', DEFAULT_FIREBASE_CONFIG.appId),
  measurementId: readEnvOrDefault(
    'VITE_FIREBASE_MEASUREMENT_ID',
    DEFAULT_FIREBASE_CONFIG.measurementId
  ),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let firebaseApp = null;
let auth = null;
let db = null;
let googleProvider = null;
let firebaseInitError = null;

if (isFirebaseConfigured) {
  try {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.warn('[MavisFirebase] Không thể khởi tạo Firebase, chuyển sang chế độ Local/Khách:', err);
    firebaseInitError = err;
    firebaseApp = null;
    auth = null;
    db = null;
    googleProvider = null;
  }
}

export const isFirebaseReady = Boolean(firebaseApp && auth && db);
export { firebaseApp, auth, db, googleProvider, firebaseInitError };
