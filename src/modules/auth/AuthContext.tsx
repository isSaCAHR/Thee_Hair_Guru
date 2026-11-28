import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, authPersistenceReady, db, googleProvider } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import {
  normalizeAssignedRole,
  type AssignedRole,
  type EffectiveRole,
  type UserAccountStatus,
} from '../permissions/roles';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  role: AssignedRole;
  status: UserAccountStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BackendSessionInfo {
  verified: boolean;
  role: AssignedRole;
  status: UserAccountStatus;
  isInitialAdmin: boolean;
  tokenExpiresAt: number;
  initialAdminEnvConfigured: boolean;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  backendSession: BackendSessionInfo | null;
  effectiveRole: EffectiveRole;
  isAuthenticated: boolean;
  isInitialAdmin: boolean;
  isAccountDisabled: boolean;
  isLoading: boolean;
  isSigningIn: boolean;
  authError: string | null;
  sessionExpired: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  authorizedFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeDisplayName(user: User): string {
  const raw = (user.displayName || user.email?.split('@')[0] || 'Staff Member').trim();
  return raw.slice(0, 120) || 'Staff Member';
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-blocked':
      return 'The Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error during Google sign-in. Check your internet connection and try again.';
    case 'auth/unauthorized-domain':
      return 'This application domain is not yet authorised in Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in the Firebase Authentication console.';
    case 'auth/user-disabled':
      return 'This Google account has been disabled by an Administrator.';
    case 'auth/user-token-expired':
    case 'auth/id-token-expired':
      return 'Your session has expired. Please sign in with Google again.';
    default:
      return error instanceof Error
        ? error.message
        : 'Google sign-in failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [backendSession, setBackendSession] = useState<BackendSessionInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const manualSignOutRef = useRef(false);

  const handleSessionExpiry = useCallback(async () => {
    setSessionExpired(true);
    setAuthError('Your authentication session has expired. Please sign in again with Google.');
    setBackendSession(null);
    setProfile(null);
    try {
      manualSignOutRef.current = true;
      await signOut(auth);
    } catch {
      // Ignore secondary signOut failure
    } finally {
      manualSignOutRef.current = false;
    }
  }, []);

  const verifySessionWithBackend = useCallback(
    async (firebaseUser: User, forceRefresh = false): Promise<BackendSessionInfo | null> => {
      try {
        const token = await firebaseUser.getIdToken(forceRefresh);
        const response = await fetch('/api/auth/session', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });

        if (response.status === 401) {
          const body = (await response.json().catch(() => ({}))) as { code?: string };
          if (body.code === 'auth/id-token-expired' && !forceRefresh) {
            return verifySessionWithBackend(firebaseUser, true);
          }
          await handleSessionExpiry();
          return null;
        }

        if (response.status === 403) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
          };
          if (body.code === 'auth/account-disabled') {
            setAuthError(
              body.error ?? 'Your account has been disabled by an Administrator.'
            );
          } else {
            setAuthError(body.error ?? 'Access verification failed.');
          }
          return null;
        }

        if (!response.ok) {
          return null;
        }

        const data = (await response.json()) as BackendSessionInfo;
        setBackendSession(data);
        return data;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? '';
        if (code === 'auth/user-token-expired' || code === 'auth/id-token-expired') {
          await handleSessionExpiry();
        }
        return null;
      }
    },
    [handleSessionExpiry]
  );

  const authorizedFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        await handleSessionExpiry();
        throw new Error('Authentication required.');
      }

      let token: string;
      try {
        token = await currentUser.getIdToken();
      } catch {
        await handleSessionExpiry();
        throw new Error('Your session has expired.');
      }

      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json');
      }

      const response = await fetch(url, { ...init, headers });

      if (response.status === 401) {
        // Attempt one silent token refresh before marking session expired
        try {
          const refreshedToken = await currentUser.getIdToken(true);
          headers.set('Authorization', `Bearer ${refreshedToken}`);
          const retryResponse = await fetch(url, { ...init, headers });
          if (retryResponse.status !== 401) {
            return retryResponse;
          }
        } catch {
          // Fall through to expiry handler
        }
        await handleSessionExpiry();
      }

      return response;
    },
    [handleSessionExpiry]
  );

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;
    let active = true;

    const unsubscribeToken = onIdTokenChanged(auth, (firebaseUser) => {
      if (!firebaseUser || !active) return;
      void verifySessionWithBackend(firebaseUser, false);
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      await authPersistenceReady;
      if (!active) return;

      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setBackendSession(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setSessionExpired(false);

      // Step 1: Verify ID token & server-side bootstrap status via Express backend
      const verified = await verifySessionWithBackend(firebaseUser, false);
      if (!active) return;

      // Step 2: Ensure Firestore user profile exists (strictly enforced by backend firestore.rules)
      const userPath = `users/${firebaseUser.uid}`;
      const userRef = doc(db, 'users', firebaseUser.uid);

      try {
        const snapshot = await getDoc(userRef);

        if (!snapshot.exists() && firebaseUser.emailVerified) {
          const displayName = sanitizeDisplayName(firebaseUser);
          const candidateRole: AssignedRole = verified?.isInitialAdmin
            ? 'administrator'
            : 'staff';

          try {
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              displayName,
              role: candidateRole,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (createErr) {
            // If backend rules require the configured initial administrator to register as 'administrator'
            // when INITIAL_ADMIN_EMAIL env var is not yet set, retry once; non-admins are strictly rejected by rules.
            if (candidateRole === 'staff') {
              await setDoc(userRef, {
                uid: firebaseUser.uid,
                displayName,
                role: 'administrator',
                status: 'active',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              throw createErr;
            }
          }

          // Re-verify backend session so role reflects newly created profile
          await verifySessionWithBackend(firebaseUser, false);
        } else if (snapshot.exists() && verified?.isInitialAdmin) {
          const existingRole = normalizeAssignedRole(snapshot.data()?.role);
          if (existingRole !== 'administrator') {
            await updateDoc(userRef, {
              role: 'administrator',
              status: 'active',
              updatedAt: serverTimestamp(),
            });
            await verifySessionWithBackend(firebaseUser, false);
          }
        }

        if (firebaseUser.emailVerified && firebaseUser.email) {
          const privateContactRef = doc(db, 'users', firebaseUser.uid, 'private', 'contact');
          try {
            await setDoc(privateContactRef, {
              email: firebaseUser.email.slice(0, 254),
              updatedAt: serverTimestamp(),
            });
          } catch (contactError) {
            handleFirestoreError(
              contactError,
              OperationType.WRITE,
              `users/${firebaseUser.uid}/private/contact`
            );
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        } catch {
          setAuthError(
            'Unable to initialize your access profile. Please contact a THEE HAIR GURU Administrator.'
          );
        }
      }

      if (!active) return;

      // Step 3: Subscribe to real-time role & status changes
      unsubscribeProfile = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const raw = docSnap.data();
            setProfile({
              uid: docSnap.id,
              displayName:
                typeof raw.displayName === 'string'
                  ? raw.displayName
                  : sanitizeDisplayName(firebaseUser),
              role: normalizeAssignedRole(raw.role),
              status: raw.status === 'disabled' ? 'disabled' : 'active',
              createdAt: raw.createdAt as Timestamp | undefined,
              updatedAt: raw.updatedAt as Timestamp | undefined,
            });
          } else {
            setProfile(null);
          }
          setIsLoading(false);
        },
        (error) => {
          setIsLoading(false);
          try {
            handleFirestoreError(error, OperationType.GET, userPath);
          } catch {
            setAuthError('Unable to read your role assignment from the central directory.');
          }
        }
      );
    });

    return () => {
      active = false;
      unsubscribeAuth();
      unsubscribeToken();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, [verifySessionWithBackend]);

  // Periodic session freshness guard (every 5 minutes while signed in)
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      void verifySessionWithBackend(user, false);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [user, verifySessionWithBackend]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSessionExpired(false);
    setIsSigningIn(true);
    try {
      await authPersistenceReady;
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setSessionExpired(false);
    manualSignOutRef.current = true;
    try {
      await signOut(auth);
      setProfile(null);
      setBackendSession(null);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to sign out right now.'
      );
    } finally {
      manualSignOutRef.current = false;
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setSessionExpired(false);
  }, []);

  const isAccountDisabled = Boolean(
    user && (profile?.status === 'disabled' || backendSession?.status === 'disabled')
  );

  const isInitialAdmin = Boolean(backendSession?.isInitialAdmin);

  const effectiveRole: EffectiveRole = useMemo(() => {
    if (!user) return 'unauthenticated';
    if (isAccountDisabled) return 'unauthenticated';
    if (backendSession?.verified) return backendSession.role;
    if (profile?.role) return profile.role;
    return 'staff';
  }, [user, isAccountDisabled, backendSession?.verified, backendSession?.role, profile?.role]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      backendSession,
      effectiveRole,
      isAuthenticated: Boolean(user && !isAccountDisabled),
      isInitialAdmin,
      isAccountDisabled,
      isLoading,
      isSigningIn,
      authError,
      sessionExpired,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
      authorizedFetch,
    }),
    [
      user,
      profile,
      backendSession,
      effectiveRole,
      isInitialAdmin,
      isAccountDisabled,
      isLoading,
      isSigningIn,
      authError,
      sessionExpired,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
      authorizedFetch,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
