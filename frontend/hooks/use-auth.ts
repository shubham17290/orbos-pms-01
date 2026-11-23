'use client';

import { useCallback, useEffect, useState } from 'react';
import type { User } from '@backend/types/planner';
import { getSupabase } from '@backend/lib/supabase';
import {
  signUp,
  signIn,
  getCurrentUser,
  signOut,
} from '@backend/services/auth.service';

interface AuthState {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    isAuthenticated: false,
  });

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const user = await getCurrentUser();
        if (active) setState({ user, loading: false, isAuthenticated: !!user });
      } catch {
        if (active) setState({ user: null, loading: false, isAuthenticated: false });
      }
    };
    refresh();
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
        if (!session) {
          if (active) setState({ user: null, loading: false, isAuthenticated: false });
        } else {
          refresh();
        }
      });
      subscription = data.subscription;
    } catch {
      // Supabase is not configured; refresh() already reported signed-out state.
    }
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { user } = await signIn({ email, password });
      setState({ user, loading: false, isAuthenticated: true });
      return user;
    },
    [],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const { user } = await signUp({ name, email, password });
      setState({ user, loading: false, isAuthenticated: true });
      return user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await signOut();
    setState({ user: null, loading: false, isAuthenticated: false });
  }, []);

  return { ...state, login, register, logout };
}
