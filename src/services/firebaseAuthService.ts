import {
  User,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebase';
import { UserAccount, UserRole } from '../types/dawai';
import { apiFetch } from './apiClient';

export interface FirestoreUserProfile {
  uid: string;
  fullName: string;
  email: string;
  healthcareFacility: string;
  role: UserRole;
  requestedRole?: UserRole;
  facilityId?: string | null;
  createdAt?: unknown;
}

const VALID_ROLES: Set<string> = new Set([
  'Hospital Administrator',
  'Pharmacy Manager',
  'Supply Chain Manager',
  'System Administrator',
]);

export function mapFirebaseError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your system administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your credentials or sign up.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error communicating with Firebase Authentication. Check your connection.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Authentication Console.';
    case 'permission-denied':
      return 'Firestore security rules blocked profile access. Verify your firestore.rules deployment.';
    default:
      return msg || 'Authentication request failed. Please try again.';
  }
}

export async function loginWithFirebase(email: string, password: string): Promise<User> {
  await setPersistence(auth, browserLocalPersistence);
  const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return credential.user;
}

export async function registerWithFirebase(params: {
  fullName: string;
  email: string;
  password: string;
  healthcareFacility: string;
  requestedRole: UserRole;
}): Promise<UserAccount> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.fullName.trim();
  const cleanFacility = params.healthcareFacility.trim();

  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
  const fbUser = credential.user;

  await updateProfile(fbUser, { displayName: cleanName });

  // Never trust a self-selected privileged role during public signup.
  // Public registrations always start with standard 'Pharmacy Manager' access
  // and record requestedRole for trusted administrator/backend assignment.
  const assignedRole: UserRole = 'Pharmacy Manager';

  const profileDoc = {
    uid: fbUser.uid,
    fullName: cleanName,
    email: cleanEmail,
    healthcareFacility: cleanFacility,
    role: assignedRole,
    requestedRole: params.requestedRole,
    createdAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'users', fbUser.uid), profileDoc);

  return resolveUserAccountFromFirebase(fbUser, {
    uid: fbUser.uid,
    fullName: cleanName,
    email: cleanEmail,
    healthcareFacility: cleanFacility,
    role: assignedRole,
    requestedRole: params.requestedRole,
  });
}

export async function resetPasswordWithFirebase(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function logoutFromFirebase(): Promise<void> {
  await signOut(auth);
}

/**
 * Loads the authenticated user's Firestore profile (`users/{uid}`) and verifies
 * their authoritative role via the DAWAI backend `/api/auth/session` endpoint.
 */
export async function resolveUserAccountFromFirebase(
  fbUser: User,
  preloadedProfile?: FirestoreUserProfile
): Promise<UserAccount> {
  let profile: FirestoreUserProfile | null = preloadedProfile ?? null;

  if (!profile) {
    try {
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      if (snap.exists()) {
        profile = snap.data() as FirestoreUserProfile;
      }
    } catch {
      // Fall back cleanly to Firebase Auth token claims + user metadata if Firestore is offline
    }
  }

  // Consult Firebase ID token claims and backend trusted role authorization
  let trustedRole: UserRole =
    profile?.role && VALID_ROLES.has(profile.role) ? profile.role : 'Pharmacy Manager';

  try {
    const tokenResult = await fbUser.getIdTokenResult();
    const claimRole = tokenResult.claims?.role;
    if (typeof claimRole === 'string' && VALID_ROLES.has(claimRole)) {
      trustedRole = claimRole as UserRole;
    }

    const res = await apiFetch('/api/auth/session');
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.role === 'string' && VALID_ROLES.has(data.role)) {
        trustedRole = data.role as UserRole;
      }
    }
  } catch {
    // Keep Firestore/claim-derived non-privileged role if backend is unreachable
  }

  const displayName =
    profile?.fullName ||
    fbUser.displayName ||
    (fbUser.email ? fbUser.email.split('@')[0] : 'DAWAI Clinician');
  const facilityLabel = profile?.healthcareFacility || 'Unassigned Facility';
  const isNetworkWide =
    trustedRole === 'Supply Chain Manager' || trustedRole === 'System Administrator';

  return {
    id: fbUser.uid,
    name: displayName,
    email: profile?.email || fbUser.email || '',
    role: trustedRole,
    facilityId: isNetworkWide ? null : profile?.facilityId ?? null,
    facilityLabel,
    title: trustedRole,
  };
}

export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}
