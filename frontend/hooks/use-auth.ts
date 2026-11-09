'use client';

import { useCallback, useEffect, useState } from 'react';
import type { User } from '@backend/types/planner';
import {
  signUp,
  signIn,
  getCurrentUser,
  signOut,
  getToken,
  setToken,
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
    (async () => {
      const token = getToken();
      if (!token) {
        if (active) setState({ user: null, loading: false, isAuthenticated: false });
        return;
      }
      try {
        const user = await getCurrentUser();
        if (active) setState({ user, loading: false, isAuthenticated: !!user });
      } catch {
        if (active) setState({ user: null, loading: false, isAuthenticated: false });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { user, token } = await signIn({ email, password });
      setToken(token);
      setState({ user, loading: false, isAuthenticated: true });
      return user;
    },
    [],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const { user, token } = await signUp({ name, email, password });
      setToken(token);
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