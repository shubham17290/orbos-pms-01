'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { LogOut, Monitor, Moon, Settings, Sun } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/use-auth';
import { updateCurrentUser } from '@backend/services/auth.service';
import { toast } from 'sonner';

export function ProfileMenu() {
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      router.push('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign you out. Check your connection and try again.');
    } finally {
      setSigningOut(false);
    }
  };

  /* Persist first, apply on success: if the save fails the theme stays on
     the value the profile actually holds instead of drifting from it. */
  const handleThemeChange = async (value: 'light' | 'dark' | 'system') => {
    const previous = theme ?? 'system';
    try {
      await updateCurrentUser({ theme: value });
      setTheme(value);
    } catch {
      setTheme(previous);
      toast.error('Could not save your theme preference');
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open profile menu"
          className="ml-1 rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Avatar className="h-9 w-9">
            <AvatarFallback className="border border-border bg-secondary text-caption font-bold text-primary">
              {(user?.name?.charAt(0) ?? 'Y').toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="text-body font-semibold text-foreground">{user?.name ?? 'Your profile'}</p>
          <p className="text-caption text-muted-foreground">{user?.email ?? 'Personal account'}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-caption uppercase tracking-wide text-muted-foreground">Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? 'system'} onValueChange={(v) => handleThemeChange(v as 'light' | 'dark' | 'system')}>
          <DropdownMenuRadioItem value="light" className="gap-2">
            <Sun className="h-4 w-4" aria-hidden /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" className="gap-2">
            <Moon className="h-4 w-4" aria-hidden /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system" className="gap-2">
            <Monitor className="h-4 w-4" aria-hidden /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="gap-2">
          <Link href="/settings">
            <Settings className="h-4 w-4 text-muted-foreground" aria-hidden />
            Profile and settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="gap-2" onClick={handleSignOut} disabled={signingOut}>
          <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
