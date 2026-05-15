import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCmDa-vIx6Ufntkn3GnPEOvhxNC84pvrgg",
  authDomain: "parrila-4c861.firebaseapp.com",
  projectId: "parrila-4c861",
  storageBucket: "parrila-4c861.firebasestorage.app",
  messagingSenderId: "68426897375",
  appId: "1:68426897375:web:f416cdb1291f9e9a7ed66a"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

export default app;
