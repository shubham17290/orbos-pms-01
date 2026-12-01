'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Header } from '@/components/layout/header';
import { SidebarContent } from '@/components/layout/sidebar';
import { BrandMark } from '@/components/layout/brand-mark';
import { getSupabase } from '@backend/lib/supabase';
import { clearInflightLoads } from '@/hooks/use-async-resource';
import { clearInflightPageLoads } from '@/hooks/use-paginated-resource';
import {
  clearAuthVerification,
  getAuthUser,
  getProfileForAuthUser,
  wasAuthVerifiedRecently,
} from '@backend/services/auth.service';
import { isEmailChangeLink, readEmailLink } from '@/lib/auth-links';
import { setDatePreferences } from '@/lib/dates';
import { cn } from '@/lib/utils';

const SIDEBAR_STORAGE_KEY = 'pms-sidebar-collapsed';
const AUTH_PREFIXES = ['/login', '/register', '/forgot-password', '/reset-password'];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const preferencesApplied = useRef(false);
  /* The user id the preferences were last applied for. Signing out and
     back in as a different account in the same mount must re-apply that
     account's theme/date formats instead of keeping the first account's. */
  const preferencesUserId = useRef<string | null>(null);
  const isAuthRoute = AUTH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true');
  }, []);

  /* A sign-out anywhere (another tab, the profile menu) bounces straight to
     /login instead of waiting for the next route check. Never await Supabase
     inside this callback: the client holds its auth lock while notifying
     subscribers, so a nested auth call can deadlock. */
  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      const { data } = getSupabase().auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
          clearAuthVerification();
          clearInflightLoads();
          clearInflightPageLoads();
          router.replace('/login');
        }
      });
      subscription = data.subscription;
    } catch {
      // Supabase is not configured; the auth check below already handles it.
    }
    return () => {
      subscription?.unsubscribe();
    };
  }, [router]);

  /* Protected routes require a signed-in user; everyone else goes to /login. */
  useEffect(() => {
    if (isAuthRoute) {
      setAuthChecked(true);
      return;
    }
    let active = true;
    /* Supabase reports a bad/expired email link by redirecting to the Site
       URL with `#error=access_denied&error_code=otp_expired` in the hash.
       A plain `router.replace('/login')` drops the hash, so the failure
       vanished silently and the user just saw the login form. Carry it to
       /login as a query param so the login page can explain it and offer a
       fresh link. */
    const link = readEmailLink(window.location.search, window.location.hash);
    const linkErrorCode = link.errorCode;

    /* An email-change link opened on another device has no session yet: the
       Settings page verifies the token itself. Redirecting first would drop
       the token, so let the page handle this one link. */
    if (pathname === '/settings' && isEmailChangeLink(link)) {
      setAuthChecked(true);
      return;
    }

    const loginTarget = linkErrorCode
      ? `/login?auth_error=${encodeURIComponent(linkErrorCode)}`
      : '/login';

    /* Fast path: the session was validated moments ago (in-app navigation,
       or right after sign-in), so there is nothing to re-check before
       rendering. A hard refresh always takes the network path below. */
    if (wasAuthVerifiedRecently()) {
      setAuthChecked(true);
      if (linkErrorCode) {
        /* Already signed in and clicked a stale link: nothing to do but
           say so, and strip the hash so it doesn't linger in the URL. */
        toast.error('That email link has expired or was already used. Request a fresh one if you need it.');
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return;
    }

    getAuthUser()
      .then((authUser) => {
        if (!active) return;
        if (!authUser) {
          router.replace(loginTarget);
          return;
        }
        setAuthChecked(true);
        if (linkErrorCode) {
          /* Already signed in and clicked a stale link: nothing to do but
             say so, and strip the hash so it doesn't linger in the URL. */
          toast.error('That email link has expired or was already used. Request a fresh one if you need it.');
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        /* A different account in the same mount (sign-out/sign-in without a
           reload) must get its own preferences applied, not the previous
           account's. */
        if (authUser.id !== preferencesUserId.current) {
          preferencesUserId.current = authUser.id;
          preferencesApplied.current = false;
        }
        /* Apply the saved preferences once per session: the theme and the
           date/time formats the user chose in Settings. Applied once so a
           theme change made elsewhere is never clobbered by a re-check.
           Profile loading is best-effort: a missing profile row must not
           sign the user out of a valid session. */
        if (!preferencesApplied.current) {
          preferencesApplied.current = true;
          getProfileForAuthUser(authUser)
            .then((user) => {
              if (!active) return;
              setDatePreferences({ dateFormat: user.dateFormat, timeFormat: user.timeFormat });
              if (user.theme) setTheme(user.theme);
            })
            .catch(() => {
              /* Keep the app usable; Settings can recreate the profile. */
            });
        }
      })
      .catch(() => {
        if (active) router.replace(loginTarget);
      });
    return () => {
      active = false;
    };
  }, [isAuthRoute, pathname, router, setTheme]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!prev));
      return !prev;
    });
  };

  /* Auth pages are a standalone cinematic canvas — no shell, no chrome */
  if (isAuthRoute) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
          <BrandMark />
          <p className="text-caption text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only rounded-md bg-background px-4 py-2 text-body font-medium text-foreground ring-2 ring-ring focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-sidebar transition-[width] duration-200 ease-out lg:block',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </aside>

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200 ease-out', collapsed ? 'lg:pl-[72px]' : 'lg:pl-64')}>
        <Header onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">{children}</main>
      </div>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-72 bg-sidebar p-0">
          <SheetTitle className="sr-only">Main navigation</SheetTitle>
          <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
