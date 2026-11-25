'use client';

import { useCallback, useEffect, useState } from 'react';
import type { User } from '@backend/types/planner';
import { getSupabase } from '@backend/lib/supabase';
import {
  signUp,
  signIn,
  getAuthUser,
  getProfileForAuthUser,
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
        const authUser = await getAuthUser();
        if (!authUser) {
          if (active) setState({ user: null, loading: false, isAuthenticated: false });
          return;
        }
        /* The profile row is a convenience; a valid session still counts as
           signed in when it cannot be loaded (e.g. before migrations run). */
        let user: User | null = null;
        try {
          user = await getProfileForAuthUser(authUser);
        } catch {
          user = null;
        }
        const resolved: User = user ?? {
          id: authUser.id,
          name: authUser.name,
          email: authUser.email,
          avatarUrl: null,
          bio: null,
          theme: 'system',
          dateFormat: 'MMM d, yyyy',
          timeFormat: '12',
          weekStartsOn: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (active) setState({ user: resolved, loading: false, isAuthenticated: true });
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
          return;
        }
        /* Never await Supabase inside this callback: the client holds its
           auth lock while notifying subscribers, so a nested auth call can
           deadlock. Defer the refresh to the next task instead. */
        setTimeout(() => {
          if (active) refresh();
        }, 0);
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
