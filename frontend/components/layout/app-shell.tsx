'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Header } from '@/components/layout/header';
import { SidebarContent } from '@/components/layout/sidebar';
import { getCurrentUser } from '@backend/services/auth.service';
import { cn } from '@/lib/utils';

const SIDEBAR_STORAGE_KEY = 'pms-sidebar-collapsed';
const AUTH_PREFIXES = ['/login', '/register', '/forgot-password', '/reset-password'];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const isAuthRoute = AUTH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true');
  }, []);

  /* Protected routes require a signed-in user; everyone else goes to /login. */
  useEffect(() => {
    if (isAuthRoute) {
      setAuthChecked(true);
      return;
    }
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        if (!user) router.replace('/login');
        else setAuthChecked(true);
      })
      .catch(() => {
        if (active) router.replace('/login');
      });
    return () => {
      active = false;
    };
  }, [isAuthRoute, pathname, router]);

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
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <div className="min-h-screen bg-background">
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
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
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
