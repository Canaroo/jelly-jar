/**
 * The Firebase web app config for the world leaderboard (Firebase console → Project settings → Your apps →
 * the web app → SDK setup and configuration → Config). These values are public: every web page that uses
 * Firebase ships them; the Firestore rules (firebase/firestore.rules) are what protect the data.
 *
 * null: no leaderboard. The World tab, posting and the Settings switch stay hidden.
 */
export const FIREBASE_CONFIG: {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
} | null = {
  apiKey: 'AIzaSyCkvtXJx5lxGzDvHV2y9QaKPoramL6WKT8',
  authDomain: 'jelly-jar.firebaseapp.com',
  projectId: 'jelly-jar',
  storageBucket: 'jelly-jar.firebasestorage.app',
  messagingSenderId: '604197318367',
  appId: '1:604197318367:web:2138d1053b8aa84db3836a',
};
