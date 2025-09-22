import { 
    getAuth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signInWithPopup,
    GoogleAuthProvider,
    signOut,
    updateProfile
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { User } from '../types';
import { auth, db } from './firebase';

const googleProvider = new GoogleAuthProvider();

export const signup = async (username: string, email: string, password: string): Promise<User> => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;
    
    // Update Firebase profile
    await updateProfile(firebaseUser, { displayName: username });
    
    // Create a user document in Firestore
    const userDocRef = doc(db, "users", firebaseUser.uid);
    const appUser: User = {
        id: firebaseUser.uid,
        username,
        email: firebaseUser.email!,
        provider: 'email',
    };
    await setDoc(userDocRef, {
        username,
        email: firebaseUser.email,
        provider: 'email',
        createdAt: new Date().toISOString(),
    });

    return appUser;
};

export const login = async (email: string, password: string): Promise<User> => {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;

    const appUser: User = {
        id: firebaseUser.uid,
        username: firebaseUser.displayName || firebaseUser.email!,
        email: firebaseUser.email!,
        provider: 'email',
    };
    return appUser;
};

export const loginWithGoogle = async (): Promise<User> => {
    const result = await signInWithPopup(auth, googleProvider);
    const firebaseUser = result.user;

    // Check if user exists in Firestore, if not, create a document
    const userDocRef = doc(db, "users", firebaseUser.uid);
    const userDoc = await getDoc(userDocRef);

    if (!userDoc.exists()) {
        await setDoc(userDocRef, {
            username: firebaseUser.displayName,
            email: firebaseUser.email,
            provider: 'google',
            createdAt: new Date().toISOString(),
        });
    }

    const appUser: User = {
        id: firebaseUser.uid,
        username: firebaseUser.displayName || firebaseUser.email!,
        email: firebaseUser.email!,
        provider: 'google',
    };
    return appUser;
};

export const logout = async (): Promise<void> => {
  await signOut(auth);
};

// getCurrentUser is now handled reactively by the onAuthStateChanged listener in App.tsx
// This function can be used for non-reactive checks if needed.
export const getCurrentFirebaseUser = () => {
    return auth.currentUser;
};