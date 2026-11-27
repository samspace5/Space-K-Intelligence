import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";

const env = import.meta.env;

export const useEmulators = env.VITE_USE_FIREBASE_EMULATORS === "true";

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || "demo-api-key",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "demo-space-k-intelligence.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "demo-space-k-intelligence",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "demo-space-k-intelligence.appspot.com",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: env.VITE_FIREBASE_APP_ID || "1:000000000000:web:demo",
};

export const firebaseConfigured = useEmulators || (env.VITE_FIREBASE_API_KEY.trim().length > 0 && env.VITE_FIREBASE_PROJECT_ID.trim().length > 0);

export const firebaseApp = firebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = firebaseApp ? getAuth(firebaseApp) : null;
export const firestore = firebaseApp ? getFirestore(firebaseApp) : null;
export const functions = firebaseApp ? getFunctions(firebaseApp, "us-central1") : null;
export const storage = firebaseApp ? getStorage(firebaseApp) : null;

if (useEmulators && auth && firestore && functions && storage) {
  try {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    connectStorageEmulator(storage, "127.0.0.1", 9199);
  } catch {
    // Vite reloads this module after the emulators are already connected.
  }
}
