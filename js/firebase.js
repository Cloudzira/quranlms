import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth, signInWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getDatabase, query, orderByChild, equalTo, push, ref, get, set, update, onValue } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const config = {
  apiKey: "AIzaSyA5HbhGA4plalihQDHpkqs3bdU7zjZN30o",
  authDomain: "quranlms-e2147.firebaseapp.com",
  databaseURL: "https://quranlms-e2147-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "quranlms-e2147",
  appId: "1:68320511925:web:d186882c0e708e6065fbfc"
};
const app = initializeApp(config);
export const auth = getAuth(app), db = getDatabase(app);
// Instance kedua agar pengelola tidak ikut keluar saat membuat akun baru
const maker = initializeAuth(initializeApp(config, 'maker'), { persistence: inMemoryPersistence });

export async function buatAkun(email, sandi, profil) {
  if (sandi.length < 8) throw Object.assign(new Error(), { code: 'auth/weak-password' });
  const { user } = await createUserWithEmailAndPassword(maker, email, sandi);
  try { await update(ref(db, `v2/users/${user.uid}`), { ...profil, email: user.email }); }
  finally { await signOut(maker); }
}
export { query, orderByChild, equalTo, push, ref, get, set, update, onValue, onAuthStateChanged, signOut, signInWithEmailAndPassword, sendPasswordResetEmail };
