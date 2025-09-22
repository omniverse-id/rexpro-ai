import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyB9x-a9XySJ1sOChAsaRTLnAWaYfQyQzF4",
  authDomain: "rexpro-ai.firebaseapp.com",
  projectId: "rexpro-ai",
  storageBucket: "rexpro-ai.firebasestorage.app",
  messagingSenderId: "237567936728",
  appId: "1:237567936728:web:94b718b454f2368b262fad",
  measurementId: "G-72X90FFLNC"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);