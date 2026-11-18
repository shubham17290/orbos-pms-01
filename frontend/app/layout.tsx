import './globals.css';
import type { Metadata } from 'next';
import { Inter, Archivo_Black } from 'next/font/google';
import { Providers } from '@/components/layout/providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const archivoBlack = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: 'Personal Management System',
  description: 'Plan goals, manage tasks, and track your progress in one place.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${archivoBlack.variable} ${inter.className} bg-background`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
