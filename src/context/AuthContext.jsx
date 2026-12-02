import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import {
  setAuthToken,
  localSignup,
  localLogin,
  localGetMe,
  localUpdateProfile,
} from '../services/api';

const AuthContext = createContext(null);
const LOCAL_TOKEN_KEY = 't2s_auth_token';

function readStoredToken() {
  return localStorage.getItem(LOCAL_TOKEN_KEY) || sessionStorage.getItem(LOCAL_TOKEN_KEY) || null;
}

function writeStoredToken(token, remember = true) {
  localStorage.removeItem(LOCAL_TOKEN_KEY);
  sessionStorage.removeItem(LOCAL_TOKEN_KEY);
  if (!token) return;
  if (remember) {
    localStorage.setItem(LOCAL_TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(LOCAL_TOKEN_KEY, token);
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    if (isSupabaseConfigured && supabase) {
      supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        const currentSession = data?.session || null;
        setSession(currentSession);
        setUser(currentSession?.user || null);
        setAuthToken(currentSession?.access_token || null);
        setLoading(false);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        setSession(nextSession);
        setUser(nextSession?.user || null);
        setAuthToken(nextSession?.access_token || null);
        setLoading(false);
      });

      return () => {
        mounted = false;
        subscription?.unsubscribe();
      };
    }

    // Backend JWT authentication mode when Supabase is not configured
    const existingToken = readStoredToken();
    if (!existingToken) {
      setAuthToken(null);
      setLoading(false);
      return;
    }

    setAuthToken(existingToken);
    localGetMe()
      .then((data) => {
        if (!mounted) return;
        setSession({ access_token: existingToken });
        setUser(data.user);
      })
      .catch(() => {
        if (!mounted) return;
        writeStoredToken(null);
        setAuthToken(null);
        setSession(null);
        setUser(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = async ({ email, password, rememberMe = true }) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    }

    const data = await localLogin({ email, password });
    writeStoredToken(data.access_token, rememberMe);
    setAuthToken(data.access_token);
    setSession({ access_token: data.access_token });
    setUser(data.user);
    return { session: { access_token: data.access_token }, user: data.user };
  };

  const signUp = async ({ fullName, email, password }) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      });
      if (error) throw error;
      return data;
    }

    const data = await localSignup({ fullName, email, password });
    writeStoredToken(data.access_token, true);
    setAuthToken(data.access_token);
    setSession({ access_token: data.access_token });
    setUser(data.user);
    return { session: { access_token: data.access_token }, user: data.user };
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    writeStoredToken(null);
    setAuthToken(null);
    setSession(null);
    setUser(null);
  };

  const resetPasswordForEmail = async (email) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error(
        'Email password reset requires Supabase Auth configuration. In local mode, contact your workspace admin or create a new account.'
      );
    }
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  };

  const updatePassword = async (newPassword) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Password update via reset link requires Supabase Auth.');
    }
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return data;
  };

  const updateProfile = async (fullName) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.updateUser({
        data: { full_name: fullName },
      });
      if (error) throw error;
      if (data?.user) setUser(data.user);
      return data;
    }

    const data = await localUpdateProfile(fullName);
    if (data?.user) setUser(data.user);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        resetPasswordForEmail,
        updatePassword,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
