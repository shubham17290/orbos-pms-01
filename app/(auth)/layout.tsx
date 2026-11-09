'use client';

import { ThemeProvider } from 'next-themes';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DataRefreshProvider } from '@/hooks/use-data-refresh';
import { Toaster } from '@/components/ui/sonner';
import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={150}>
        <DataRefreshProvider>
          {children}
          <Toaster richColors closeButton position="bottom-right" />
        </DataRefreshProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}
