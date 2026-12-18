import { initializeApp, getApps } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyD3s7yxtOP6GPrIQGNyW7PnrIKZhOOAmbc",
  authDomain: "smartattendance-9e89a.firebaseapp.com",
  projectId: "smartattendance-9e89a",
  storageBucket: "smartattendance-9e89a.firebasestorage.app",
  messagingSenderId: "850313144949",
  appId: "1:850313144949:web:3ffa22c161c48073ae663c",
  measurementId: "G-03J524R0KY"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined') {
  isSupported().then((supported) => {
    if (supported) {
      getAnalytics(app);
    }
  }).catch(() => {});
}
