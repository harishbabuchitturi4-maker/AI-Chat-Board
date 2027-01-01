import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/react';
import { loadUserSettings, saveUserSettings } from '../services/chatStorageService';
import { setAuthTokenGetter } from '../services/apiService';
import { AI_MODELS, DEFAULT_MODEL_ID } from '../constants/models';
import { useTheme } from './useTheme';

const AuthContext = createContext(null);

const VALID_MODEL_IDS = new Set(AI_MODELS.map((m) => m.id));
function resolveClientModel(modelId) {
  return VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_MODEL_ID;
}

const DEFAULT_SETTINGS = {
  preferredModel: DEFAULT_MODEL_ID,
  temperature: 0.7,
  customSystemPrompt: '',
};

const rawClerkKey = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '').trim();
export const clerkPublishableKey =
  rawClerkKey && !rawClerkKey.startsWith('your_') && rawClerkKey.startsWith('pk_')
    ? rawClerkKey
    : '';
export const isClerkEnabled = Boolean(clerkPublishableKey);

function ClerkAuthProvider({ children }) {
  const { isLoaded, isSignedIn, user: clerkUser } = useUser();
  const { getToken, signOut } = useClerkAuth();
  const { openUserProfile } = useClerk();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const { setTheme } = useTheme();

  const user = useMemo(() => {
    if (!isSignedIn || !clerkUser) return null;
    const email = clerkUser.primaryEmailAddress?.emailAddress || null;
    return {
      uid: clerkUser.id,
      displayName:
        clerkUser.fullName ||
        clerkUser.firstName ||
        clerkUser.username ||
        email?.split('@')[0] ||
        'User',
      email,
      photoURL: clerkUser.imageUrl || null,
    };
  }, [isSignedIn, clerkUser]);

  useEffect(() => {
    setAuthTokenGetter(async () => {
      if (!isSignedIn) return null;
      return getToken();
    });
    return () => setAuthTokenGetter(null);
  }, [isSignedIn, getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    loadUserSettings(user?.uid || null)
      .then((saved) => {
        if (!saved) {
          setSettings(DEFAULT_SETTINGS);
          return;
        }
        setSettings({
          preferredModel: resolveClientModel(saved.preferredModel),
          temperature:
            typeof saved.temperature === 'number'
              ? saved.temperature
              : DEFAULT_SETTINGS.temperature,
          customSystemPrompt: saved.customSystemPrompt || '',
        });
        if (saved.theme === 'light' || saved.theme === 'dark') {
          setTheme(saved.theme);
        }
      })
      .catch(() => {});
  }, [isLoaded, user?.uid, setTheme]);

  const logout = useCallback(async () => {
    await signOut({ redirectUrl: '/' });
  }, [signOut]);

  const updateUserPreferences = useCallback(
    async (nextPrefs) => {
      const merged = { ...settings, ...nextPrefs };
      setSettings(merged);
      await saveUserSettings(user?.uid || null, merged);
    },
    [settings, user?.uid]
  );

  const updateDisplayName = useCallback(
    async (displayName) => {
      if (!clerkUser) return;
      const clean = displayName.trim();
      if (!clean) throw new Error('Display name cannot be empty.');
      const parts = clean.split(/\s+/);
      await clerkUser.update({
        firstName: parts[0],
        lastName: parts.slice(1).join(' '),
      });
    },
    [clerkUser]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: !isLoaded,
        settings,
        isClerkConfigured: true,
        isFirebaseConfigured: false,
        logout,
        openUserProfile,
        updateUserPreferences,
        updateDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function GuestAuthProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const { setTheme } = useTheme();

  useEffect(() => {
    loadUserSettings(null)
      .then((saved) => {
        if (!saved) return;
        setSettings({
          preferredModel: resolveClientModel(saved.preferredModel),
          temperature:
            typeof saved.temperature === 'number'
              ? saved.temperature
              : DEFAULT_SETTINGS.temperature,
          customSystemPrompt: saved.customSystemPrompt || '',
        });
        if (saved.theme === 'light' || saved.theme === 'dark') {
          setTheme(saved.theme);
        }
      })
      .catch(() => {});
  }, [setTheme]);

  const updateUserPreferences = useCallback(
    async (nextPrefs) => {
      const merged = { ...settings, ...nextPrefs };
      setSettings(merged);
      await saveUserSettings(null, merged);
    },
    [settings]
  );

  return (
    <AuthContext.Provider
      value={{
        user: null,
        loading: false,
        settings,
        isClerkConfigured: false,
        isFirebaseConfigured: false,
        logout: async () => {},
        openUserProfile: () => {},
        updateUserPreferences,
        updateDisplayName: async () => {},
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }) {
  if (isClerkEnabled) {
    return <ClerkAuthProvider>{children}</ClerkAuthProvider>;
  }
  return <GuestAuthProvider>{children}</GuestAuthProvider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
