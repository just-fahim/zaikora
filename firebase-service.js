/* ==========================================================================
   ZAIKORA — Live Firebase Backend (Firestore + Auth)
   Project: zaikora (Spark Free Plan)
   Handles: Global live catalog, cross-device orders, live tracking,
            real Firebase Auth for Admin (email/password) & Customers (phone)
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  onSnapshot,
  limit,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAJMl1RO5hz2TcQWR3lzby7zF3lKFXMg7k',
  authDomain: 'zaikora.firebaseapp.com',
  projectId: 'zaikora',
  storageBucket: 'zaikora.firebasestorage.app',
  messagingSenderId: '607873110656',
  appId: '1:607873110656:web:417fdb7028185d7cd94c65',
  measurementId: 'G-C7LCF1NZ20',
};

// Update this to the exact Admin email you create in Firebase Console -> Authentication -> Users
export const ADMIN_EMAIL = 'zaikoraindia@gmail.com';

const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const auth = getAuth(app);

// Maps 10-digit phone to Firebase Auth email alias so customers log in with phone + password
const phoneToEmail = (phone) => {
  const clean = String(phone || '').replace(/\D/g, '').slice(-10);
  return `${clean}@customers.zaikora.in`;
};

const api = {
  db,
  auth,
  ADMIN_EMAIL,

  /* ---------------- CATALOG (GLOBAL REAL-TIME) ---------------- */
  async fetchCatalog() {
    const snap = await getDoc(doc(db, 'zaikora_meta', 'catalog'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return Array.isArray(data.items) ? data.items : null;
  },

  subscribeCatalog(cb) {
    return onSnapshot(doc(db, 'zaikora_meta', 'catalog'), (snap) => {
      if (snap.exists() && Array.isArray(snap.data().items)) cb(snap.data().items);
    });
  },

  async saveCatalog(items) {
    await setDoc(doc(db, 'zaikora_meta', 'catalog'), {
      items,
      updatedAt: new Date().toISOString(),
    });
    return true;
  },

  /* ---------------- ORDERS & LIVE TRACKING ---------------- */
  async createOrder(order) {
    const uid = auth.currentUser ? auth.currentUser.uid : null;
    await setDoc(doc(db, 'zaikora_orders', order.id), {
      ...order,
      uid,
      createdAtMs: Date.now(),
    });
    return true;
  },

  async getOrderById(orderId) {
    const clean = String(orderId || '').trim().toUpperCase();
    if (!clean) return null;
    const snap = await getDoc(doc(db, 'zaikora_orders', clean));
    return snap.exists() ? snap.data() : null;
  },

  subscribeOrder(orderId, cb) {
    const clean = String(orderId || '').trim().toUpperCase();
    if (!clean) return () => {};
    return onSnapshot(doc(db, 'zaikora_orders', clean), (snap) => {
      cb(snap.exists() ? snap.data() : null);
    });
  },

  async listAllOrders() {
    const q = query(collection(db, 'zaikora_orders'), orderBy('createdAtMs', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  },

  subscribeAllOrders(cb) {
    const q = query(collection(db, 'zaikora_orders'), orderBy('createdAtMs', 'desc'), limit(200));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => d.data()));
    });
  },

  async listMyOrders() {
    if (!auth.currentUser) return [];
    const q = query(collection(db, 'zaikora_orders'), where('uid', '==', auth.currentUser.uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  },

  async updateOrder(orderId, patch) {
    await updateDoc(doc(db, 'zaikora_orders', orderId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    return true;
  },

  /* ---------------- CUSTOMER AUTH (REAL FIREBASE AUTH) ---------------- */
  async registerCustomer({ name, phone, password, address }) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) throw new Error('Enter a valid 10-digit phone number.');
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');
    const cred = await createUserWithEmailAndPassword(auth, phoneToEmail(cleanPhone), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    const profile = {
      uid: cred.user.uid,
      name: name.trim(),
      phone: cleanPhone,
      address: (address || '').trim(),
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'zaikora_users', cred.user.uid), profile);
    return profile;
  },

  async loginCustomer({ phone, password }) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) throw new Error('Enter a valid 10-digit phone number.');
    const cred = await signInWithEmailAndPassword(auth, phoneToEmail(cleanPhone), password);
    const snap = await getDoc(doc(db, 'zaikora_users', cred.user.uid));
    return snap.exists()
      ? snap.data()
      : { uid: cred.user.uid, name: cred.user.displayName || 'Customer', phone: cleanPhone, address: '' };
  },

  async getCustomerProfile(uid) {
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'zaikora_users', uid));
    return snap.exists() ? snap.data() : null;
  },

  async saveCustomerProfile({ name, address }) {
    if (!auth.currentUser) return false;
    await updateDoc(doc(db, 'zaikora_users', auth.currentUser.uid), {
      name: name.trim(),
      address: address.trim(),
      updatedAt: new Date().toISOString(),
    });
    await updateProfile(auth.currentUser, { displayName: name.trim() });
    return true;
  },

  /* ---------------- ADMIN AUTH (REAL EMAIL/PASSWORD) ---------------- */
  async loginAdmin(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await signOut(auth);
      throw new Error('This account is not authorized as Admin.');
    }
    return cred.user;
  },

  async sendAdminPasswordReset(email) {
    const target = String(email || ADMIN_EMAIL).trim();
    if (!target) throw new Error('Enter your Admin email first.');
    await sendPasswordResetEmail(auth, target);
    return true;
  },

  async logout() {
    await signOut(auth);
  },

  onAuthChange(cb) {
    return onAuthStateChanged(auth, cb);
  },

  isAdminUser(user) {
    return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  },
};

window.ZaikoraFirebase = api;
window.dispatchEvent(new Event('zaikora:firebase-ready'));
export default api;
