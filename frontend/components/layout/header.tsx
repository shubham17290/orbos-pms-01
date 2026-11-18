'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Search, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { findNavItem } from '@/config/navigation';
import { NotificationsMenu } from '@/components/layout/notifications-menu';
import { ProfileMenu } from '@/components/layout/profile-menu';
import { QuickAddMenu } from '@/components/layout/quick-add-menu';
import { SearchDialog } from '@/components/layout/search-dialog';

interface HeaderProps {
  onOpenMobileNav: () => void;
}

export function Header({ onOpenMobileNav }: HeaderProps) {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const title = findNavItem(pathname)?.label ?? 'Personal Management System';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <h1 className="truncate text-heading text-foreground">{title}</h1>


        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 w-56 justify-start gap-2 border-border bg-secondary/60 text-muted-foreground transition-colors hover:border-muted-foreground/40 hover:text-foreground md:flex xl:w-72"
          >
            <Search className="h-4 w-4" aria-hidden />
            <span className="text-body">Search tasks and goals</span>
            <kbd className="ml-auto rounded border border-border bg-background px-1.5 py-0.5 text-caption font-medium text-muted-foreground">
              Ctrl K
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
          >
            <Search className="h-5 w-5" />
          </Button>

          <NotificationsMenu />
          <QuickAddMenu />
          <ProfileMenu />
        </div>
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}
