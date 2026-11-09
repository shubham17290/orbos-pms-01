import type { User } from '@/types/planner';
import { store } from '@/services/store';

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

export interface SignInInput {
  email: string;
  password: string;
}

export async function signUp(input: SignUpInput): Promise<{ user: User; token: string }> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  const existing = store.getUserByEmail(input.email);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }
  const user = store.createUser(input);
  const session = store.createSession(user.id);
  return { user, token: session.token };
}

export async function signIn(input: SignInInput): Promise<{ user: User; token: string }> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  const user = store.authenticateUser(input.email, input.password);
  if (!user) {
    throw new Error('Invalid email or password.');
  }
  const session = store.createSession(user.id);
  return { user, token: session.token };
}

export async function getCurrentUser(): Promise<User | null> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('pms_token');
  if (!token) return null;
  const session = store.getSession(token);
  if (!session) return null;
  return store.getUser(session.userId);
}

export async function signOut(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (typeof window === 'undefined') return;
  const token = localStorage.getItem('pms_token');
  if (token) store.deleteSession(token);
  localStorage.removeItem('pms_token');
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('pms_token');
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('pms_token', token);
}