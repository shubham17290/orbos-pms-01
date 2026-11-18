import type { ReactNode } from 'react';

/* Root layout already provides ThemeProvider/AppShell context for the app.
   Auth routes bypass the app shell (see components/layout/app-shell.tsx). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
