import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getDocFromServer, doc } from 'firebase/firestore';
import { getMessaging } from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase SDK
const app = initializeApp(firebaseConfig);

// Initialize Firestore with persistent cache for better offline support
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
}, firebaseConfig.firestoreDatabaseId);

export const auth = getAuth(app);
export const messaging = getMessaging(app);

// Connection test to help diagnose configuration issues
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('the client is offline') || errorMessage.includes('unavailable')) {
      console.error("Firestore configuration error: The client is offline or the backend is unreachable. Please check your network or Firebase settings.");
    } else {
      console.warn("Firestore connection test failed (this might be normal if the 'test/connection' doc doesn't exist):", errorMessage);
    }
  }
}
testConnection();
