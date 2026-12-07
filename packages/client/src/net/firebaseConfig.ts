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
} | null = null;
