import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getFirestore,
    doc, setDoc, getDoc, updateDoc,
    collection, getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

/* ==========================================
   SOVEREIGN CLOUD ARCHITECTURE (FIREBASE)
   Clean Structured Data Saving
   ========================================== */

const firebaseConfig = {
  apiKey: "AIzaSyCreyBullkaYYoWIhM9OZW7iqPBaNC2XDw",
  authDomain: "sovereign-bank.firebaseapp.com",
  projectId: "sovereign-bank",
  storageBucket: "sovereign-bank.firebasestorage.app",
  messagingSenderId: "820121851801",
  appId: "1:820121851801:web:fa8d4c38c9f87f81b36508"
};

let db = null;
window.isFirebaseActive = false;

try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    window.isFirebaseActive = true;
    console.log("Sovereign Cloud Engine: ONLINE 🟢");
} catch (e) {
    console.error("Firebase Initialization Failed:", e);
}

/* ==========================================
   CLOUD DB API — Clean Structured Saving
   ========================================== */
window.CloudDB = {

    /* -------- USERS COLLECTION -------- */

    // Save a single user profile cleanly
    saveUser: async (user) => {
        if (!window.isFirebaseActive || !user?.name) return;
        try {
            const userRef = doc(db, "Users", user.name);
            await setDoc(userRef, {
                id: user.id,
                name: user.name,
                pin: user.pin,
                mobile: user.mobile || "",
                email: user.email || "",
                avatar: user.avatar || "",
                displayId: user.displayId || "",
                createdAt: user.createdAt || Date.now(),
                settings: user.settings || {},
                card: {
                    number: user.card?.number || "",
                    cvv: user.card?.cvv || "",
                    expiry: user.card?.expiry || ""
                }
            }, { merge: true });
            console.log(`✅ User saved: ${user.name}`);
        } catch (e) {
            console.error("❌ Save User Failed:", e);
        }
    },

    // Load ALL users from Firebase
    loadAllUsers: async () => {
        if (!window.isFirebaseActive) return null;
        try {
            const snapshot = await getDocs(collection(db, "Users"));
            const users = {};
            snapshot.forEach(d => {
                users[d.id] = d.data();
            });
            console.log(`☁️ Loaded ${Object.keys(users).length} user(s) from cloud.`);
            return users;
        } catch (e) {
            console.error("❌ Load Users Failed:", e);
            return null;
        }
    },

    /* -------- ACCOUNTS COLLECTION -------- */

    // Save account data (balance, transactions, notifications) cleanly
    saveAccount: async (userId, data) => {
        if (!window.isFirebaseActive || !userId) return;
        try {
            const accountRef = doc(db, "Accounts", userId);
            await setDoc(accountRef, {
                userId: userId,
                balance: data.balance || 0,
                lastDepositDate: data.lastDepositDate || null,
                lastBalanceViewed: data.lastBalanceViewed || 0,
                balanceVisibleUntil: data.balanceVisibleUntil || 0,
                lastUpdated: Date.now(),
                transactions: (data.transactions || []).slice(0, 200), // last 200
                notifications: (data.notifications || []).slice(0, 50)  // last 50
            }, { merge: true });
            console.log(`✅ Account saved for userId: ${userId}`);
        } catch (e) {
            console.error("❌ Save Account Failed:", e);
        }
    },

    // Load one account from Firebase
    loadAccount: async (userId) => {
        if (!window.isFirebaseActive || !userId) return null;
        try {
            const docSnap = await getDoc(doc(db, "Accounts", userId));
            if (docSnap.exists()) {
                console.log(`☁️ Account loaded for userId: ${userId}`);
                return docSnap.data();
            }
            return null;
        } catch (e) {
            console.error("❌ Load Account Failed:", e);
            return null;
        }
    },

    /* -------- LEGACY COMPATIBILITY (used by Utils.save/load) -------- */
    // This allows the old push/pull system to still be called without errors
    pushStateToCloud: async (key, payload) => {
        if (!window.isFirebaseActive) return;
        // Route to proper structured savers
        if (key === 'users') {
            // Save each user individually
            const users = (typeof payload === 'object') ? payload : {};
            for (const name of Object.keys(users)) {
                await window.CloudDB.saveUser(users[name]);
            }
        } else if (key.startsWith('account_')) {
            const userId = key.replace('account_', '');
            await window.CloudDB.saveAccount(userId, payload);
        }
        // session key is local-only, skip
    },

    pullStateFromCloud: async (key) => {
        if (!window.isFirebaseActive) return null;
        if (key === 'users') {
            return await window.CloudDB.loadAllUsers();
        } else if (key.startsWith('account_')) {
            const userId = key.replace('account_', '');
            return await window.CloudDB.loadAccount(userId);
        }
        return null;
    }
};
