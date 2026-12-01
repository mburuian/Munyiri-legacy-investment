// lib/firebase/auth.ts
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  UserCredential,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './config';

export interface UserData {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'manager' | 'driver';
  phone?: string;
  createdAt: Date;
  updatedAt: Date;
  status: 'active' | 'inactive' | 'pending';
  photoURL?: string;
}

interface FirebaseAuthError {
  code?: string;
  message?: string;
}

// Simple in-memory store for user roles (bypass Firestore)
const userRoles: Record<string, UserData> = {};

// Admin emails from env
const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || 'admin@munyirilegacy.com')
  .split(',')
  .map((e) => e.trim());

const isAdminEmail = (email: string): boolean => ADMIN_EMAILS.includes(email);

// Google Sign In
export const signInWithGoogle = async (): Promise<UserCredential> => {
  try {
    console.log('Starting Google sign-in...');

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const userCredential = await signInWithPopup(auth, provider);
    const user = userCredential.user;

    console.log('Google sign-in successful for user:', user.email);

    const role = user.email && isAdminEmail(user.email) ? 'admin' : 'driver';

    userRoles[user.uid] = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
      role,
      phone: user.phoneNumber || '',
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'active',
      photoURL: user.photoURL || '',
    };

    return userCredential;
  } catch (error: unknown) {
    console.error('Google sign-in error:', error);
    const err = error as FirebaseAuthError;

    if (err.code === 'auth/popup-closed-by-user') {
      throw new Error('Sign-in cancelled. Please try again.');
    }
    throw new Error(err.message || 'Failed to sign in with Google');
  }
};

// Sign up new user
// NOTE: signature now matches the signup page:
// signUp(email, password, fullName, role, phone)
export const signUp = async (
  email: string,
  password: string,
  displayName: string,
  role?: 'admin' | 'manager' | 'driver' | string,
  phone?: string
): Promise<UserCredential> => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);

    await updateProfile(userCredential.user, { displayName });

    // Trust the role passed in, but fall back to admin-email check
    const finalRole =
      role === 'admin' || isAdminEmail(email) ? 'admin' : role === 'manager' ? 'manager' : 'driver';

    userRoles[userCredential.user.uid] = {
      uid: userCredential.user.uid,
      email,
      displayName,
      role: finalRole,
      phone,
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'active',
      photoURL: userCredential.user.photoURL || '',
    };

    return userCredential;
  } catch (error: unknown) {
    const err = error as FirebaseAuthError;
    throw new Error(err.message || 'Failed to create account');
  }
};

// Sign in user
export const signIn = async (email: string, password: string): Promise<UserCredential> => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    console.log('Sign in successful for:', email);

    const user = userCredential.user;
    const role = isAdminEmail(email) ? 'admin' : 'driver';

    if (!userRoles[user.uid]) {
      userRoles[user.uid] = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        role,
        phone: user.phoneNumber || '',
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'active',
        photoURL: user.photoURL || '',
      };
    }

    return userCredential;
  } catch (error: unknown) {
    console.error('Sign in error:', error);
    const err = error as FirebaseAuthError;

    if (err.code === 'auth/user-not-found') {
      throw new Error('No account found with this email address.');
    } else if (err.code === 'auth/wrong-password') {
      throw new Error('Incorrect password. Please try again.');
    } else if (err.code === 'auth/invalid-email') {
      throw new Error('Invalid email address format.');
    } else if (err.code === 'auth/too-many-requests') {
      throw new Error('Too many failed login attempts. Please try again later.');
    }

    throw new Error(err.message || 'Failed to sign in');
  }
};

// Sign out user
export const logOut = async (): Promise<void> => {
  try {
    const user = auth.currentUser;
    await signOut(auth);
    if (user) delete userRoles[user.uid];
  } catch (error: unknown) {
    const err = error as FirebaseAuthError;
    throw new Error(err.message || 'Failed to sign out');
  }
};

// Reset password
export const resetPassword = async (email: string): Promise<void> => {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error: unknown) {
    const err = error as FirebaseAuthError;
    throw new Error(err.message || 'Failed to send reset email');
  }
};

// Get current user data
export const getCurrentUserData = async (): Promise<UserData | null> => {
  try {
    const user = auth.currentUser;
    if (!user) return null;

    let userData = userRoles[user.uid];

    if (!userData) {
      const role = user.email && isAdminEmail(user.email) ? 'admin' : 'driver';
      userData = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        role,
        phone: user.phoneNumber || '',
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'active',
        photoURL: user.photoURL || '',
      };
      userRoles[user.uid] = userData;
    }

    return userData;
  } catch (error: unknown) {
    console.error('Error getting current user data:', error);
    return null;
  }
};

// Get user role
export const getUserRole = async (uid: string): Promise<string | null> => {
  try {
    if (userRoles[uid]) return userRoles[uid].role;

    const user = auth.currentUser;
    if (user && user.uid === uid) {
      return user.email && isAdminEmail(user.email) ? 'admin' : 'driver';
    }

    return 'driver';
  } catch (error: unknown) {
    console.error('Error getting user role:', error);
    return 'driver';
  }
};

// Check if user is admin
export const isAdmin = async (uid: string): Promise<boolean> => {
  const role = await getUserRole(uid);
  return role === 'admin';
};

// Get user data by UID
export const getUserData = async (uid: string): Promise<UserData | null> => {
  try {
    if (userRoles[uid]) return userRoles[uid];

    const currentUser = auth.currentUser;
    if (currentUser && currentUser.uid === uid) {
      const role = currentUser.email && isAdminEmail(currentUser.email) ? 'admin' : 'driver';
      const userData: UserData = {
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
        role,
        phone: currentUser.phoneNumber || '',
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'active',
        photoURL: currentUser.photoURL || '',
      };
      userRoles[uid] = userData;
      return userData;
    }

    return null;
  } catch (error: unknown) {
    console.error('Error getting user data:', error);
    return null;
  }
};