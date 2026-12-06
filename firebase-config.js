import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics.js";

export const firebaseConfig = {
  apiKey: "AIzaSyA9OcR-mMwYWIuPreJHF4ZNOjTuCteHsPc",
  authDomain: "adnanaga-9cc2c.firebaseapp.com",
  databaseURL: "https://adnanaga-9cc2c-default-rtdb.firebaseio.com",
  projectId: "adnanaga-9cc2c",
  storageBucket: "adnanaga-9cc2c.firebasestorage.app",
  messagingSenderId: "652103420174",
  appId: "1:652103420174:web:760a3162fe92fe08adef5f",
  measurementId: "G-TRZQL63SL0"
};

export const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export async function initAnalytics() {
  try {
    if (await isSupported()) {
      return getAnalytics(app);
    }
  } catch {
    // Analytics optional on restricted or non-HTTPS origins
  }
  return null;
}
