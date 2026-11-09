'use client';

import { ThemeProvider } from 'next-themes';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { DataRefreshProvider } from '@/hooks/use-data-refresh';
import { AppShell } from '@/components/layout/app-shell';
import type { ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={150}>
        <DataRefreshProvider>
          <AppShell>{children}</AppShell>
          <Toaster richColors closeButton position="bottom-right" />
        </DataRefreshProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}
