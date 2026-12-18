import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BRAND_ASSETS } from '../constants/assets';
import { auth, db, googleAuthProvider } from '../lib/firebase';
import {
  isBootstrapAdminEmail,
  saveMyPhoneNumber,
  setPresence,
  syncUserProfile,
} from '../services/chatService';
import type { AdminRole, ProfilePrivate, SiteSettings, UserProfile } from '../types/chat';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateInfo: ProfilePrivate | null;
  adminRole: AdminRole | null;
  isAdmin: boolean;
  hasFirestoreAdminRole: boolean;
  passcodeUnlocked: boolean;
  passcodeAdminToken: string | null;
  siteSettings: SiteSettings;
  authError: string | null;
  unlockWithPasscode: (token: string) => void;
  clearPasscodeUnlock: () => void;
  loginWithGoogle: () => Promise<User>;
  loginWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<User>;
  registerWithEmail: (params: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    photoDataUrl?: string;
  }) => Promise<User>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: 'YOU CHAT',
  tagline: 'Connect. Chat. Share.',
  logoURL: BRAND_ASSETS.logo,
  defaultTheme: 'dark',
  allowRegistration: true,
  maintenanceMode: false,
  maintenanceMessage: 'YOU CHAT is undergoing scheduled maintenance. Please check back shortly.',
  announcementBanner: '',
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method -> Email/Password). Use Google Sign-In below for instant access.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Please allow popups or open the app in Chrome/Safari.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

const PASSCODE_TOKEN_KEY = 'youchat_admin_passcode_token';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<ProfilePrivate | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [passcodeAdminToken, setPasscodeAdminToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(PASSCODE_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!passcodeAdminToken) return;
    let active = true;
    fetch('/api/admin/passcode/session', {
      headers: { Authorization: `Bearer ${passcodeAdminToken}` },
    })
      .then((r) => {
        if (!active) return;
        if (!r.ok) {
          setPasscodeAdminToken(null);
          try {
            sessionStorage.removeItem(PASSCODE_TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // ignore network hiccup
      });
    return () => {
      active = false;
    };
  }, [passcodeAdminToken]);

  const hasFirestoreAdminRole = Boolean(
    firebaseUser?.emailVerified &&
      (isBootstrapAdminEmail(firebaseUser.email) || adminRole !== null),
  );
  const passcodeUnlocked = Boolean(passcodeAdminToken);
  const isAdmin = Boolean(
    hasFirestoreAdminRole || (firebaseUser?.emailVerified && passcodeUnlocked),
  );

  // Listen to global site_settings/config
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'site_settings', 'config'),
      (snap) => {
        if (snap.exists()) {
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...(snap.data() as SiteSettings) });
        }
      },
      () => {
        // Default settings remain active if config doc has not been created yet
      },
    );
    return unsub;
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubPrivate: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubPrivate) {
        unsubPrivate();
        unsubPrivate = null;
      }

      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setPrivateInfo(null);
        setAdminRole(null);
        setAuthReady(true);
        return;
      }

      try {
        // Check admin doc
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (adminSnap.exists()) {
            setAdminRole(adminSnap.data() as AdminRole);
          } else if (isBootstrapAdminEmail(user.email) && user.emailVerified) {
            setAdminRole({
              uid: user.uid,
              email: user.email || '',
              role: 'super_admin',
              permissions: ['users', 'groups', 'reports', 'settings', 'admins'],
              grantedBy: 'system',
            });
          } else {
            setAdminRole(null);
          }
        } catch {
          setAdminRole(null);
        }

        if (user.emailVerified) {
          let pendingMeta: { fullName?: string; username?: string; photoURL?: string; phone?: string } = {};
          let pendingPhone = '';
          try {
            const raw = sessionStorage.getItem(`youchat_reg_${user.uid}`);
            if (raw) {
              pendingMeta = JSON.parse(raw);
              sessionStorage.removeItem(`youchat_reg_${user.uid}`);
            }
            pendingPhone = sessionStorage.getItem('youchat_pending_phone') || pendingMeta.phone || '';
            if (pendingPhone) {
              sessionStorage.removeItem('youchat_pending_phone');
            }
          } catch {
            // ignore
          }

          const synced = await syncUserProfile({
            uid: user.uid,
            email: user.email || '',
            emailVerified: user.emailVerified,
            fullName: pendingMeta.fullName || user.displayName || undefined,
            username: pendingMeta.username,
            photoURL: pendingMeta.photoURL || user.photoURL || undefined,
          });

          if (pendingPhone.trim()) {
            try {
              await saveMyPhoneNumber({
                uid: user.uid,
                fullName: synced.profile.fullName,
                username: synced.profile.username,
                phone: pendingPhone.trim(),
                previousPhoneHash: synced.privateInfo.phoneHash,
              });
            } catch {
              // Non-fatal if user entered an incomplete number; they can update in Profile
            }
          }

          unsubProfile = onSnapshot(doc(db, 'profiles', user.uid), (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          });

          unsubPrivate = onSnapshot(doc(db, 'profilePrivate', user.uid), (snap) => {
            if (snap.exists()) {
              setPrivateInfo(snap.data() as ProfilePrivate);
            }
          });
        } else {
          setProfile(null);
          setPrivateInfo(null);
        }
      } catch (err) {
        console.error('Profile sync error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubPrivate) unsubPrivate();
    };
  }, []);

  // Online presence heartbeat & visibility sync
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !firebaseUser?.emailVerified || profile?.status !== 'active') return;

    const handleVisibility = () => {
      void setPresence(uid, document.visibilityState === 'visible');
    };
    const handleUnload = () => {
      void setPresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified, profile?.status]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      return cred.user;
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    setAuthError(null);
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      return cred.user;
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (params: {
      fullName: string;
      username: string;
      email: string;
      password: string;
      photoDataUrl?: string;
    }) => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        await updateProfile(cred.user, {
          displayName: params.fullName.trim(),
        });
        try {
          sessionStorage.setItem(
            `youchat_reg_${cred.user.uid}`,
            JSON.stringify({
              fullName: params.fullName.trim(),
              username: params.username.trim(),
              photoURL: params.photoDataUrl,
            }),
          );
        } catch {
          // ignore
        }
        await sendEmailVerification(cred.user);
        return cred.user;
      } catch (err) {
        const msg = mapAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [],
  );

  const sendResetEmail = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Please sign in first.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const verified = auth.currentUser.emailVerified;
    if (verified) {
      await auth.currentUser.getIdToken(true);
      const user = auth.currentUser;
      setFirebaseUser({ ...user } as User);
      await syncUserProfile({
        uid: user.uid,
        email: user.email || '',
        emailVerified: true,
        fullName: user.displayName || undefined,
      });
    }
    return verified;
  }, []);

  const unlockWithPasscode = useCallback((token: string) => {
    setPasscodeAdminToken(token);
    try {
      sessionStorage.setItem(PASSCODE_TOKEN_KEY, token);
    } catch {
      // ignore storage error
    }
  }, []);

  const clearPasscodeUnlock = useCallback(() => {
    setPasscodeAdminToken(null);
    try {
      sessionStorage.removeItem(PASSCODE_TOKEN_KEY);
    } catch {
      // ignore storage error
    }
  }, []);

  const logout = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      await setPresence(uid, false);
    }
    setPasscodeAdminToken(null);
    try {
      sessionStorage.removeItem(PASSCODE_TOKEN_KEY);
    } catch {
      // ignore storage error
    }
    await signOut(auth);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        privateInfo,
        adminRole,
        isAdmin,
        hasFirestoreAdminRole,
        passcodeUnlocked,
        passcodeAdminToken,
        siteSettings,
        authError,
        unlockWithPasscode,
        clearPasscodeUnlock,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerificationEmail,
        refreshAuthUser,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
