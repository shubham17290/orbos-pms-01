'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { NAV_ITEMS } from '@/config/navigation';
import { BrandMark } from '@/components/layout/brand-mark';
import { useAuth } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';

interface SidebarContentProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function SidebarContent({ collapsed = false, onToggleCollapse, onNavigate }: SidebarContentProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  /* The footer shows the signed-in user, not a hardcoded identity. While
     the profile is still loading the name falls back to a neutral label and
     the initial is taken from whatever name is shown, so the two never
     disagree. */
  const displayName = user?.name?.trim() || 'Your profile';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center gap-3 px-4', collapsed && 'justify-center px-0')}>
        <BrandMark className="p-1.5" tileClassName="h-10 w-10" />
        {!collapsed && (
          <div className="min-w-0 leading-none">
            <p className="truncate">
              <span className="font-display text-[0.78rem] font-normal uppercase tracking-[0.24em] text-foreground">Personal</span>{' '}
              <span className="font-display text-[0.78rem] font-normal uppercase tracking-[0.24em] text-primary">OS</span>
            </p>
            <p className="mt-1.5 truncate text-[0.58rem] font-semibold uppercase tracking-[0.28em] text-muted-foreground/80">Personal&nbsp;Workspace</p>
          </div>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const link = (
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              aria-label={collapsed ? item.label : undefined}
              className={cn(
                'group relative flex h-10 items-center gap-3 rounded-md px-3 text-body font-medium transition-colors duration-150',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                collapsed && 'justify-center px-0',
                active
                  ? 'bg-secondary text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_8px_0_rgba(213,166,74,0.55)]" aria-hidden />
              )}
              <Icon
                className={cn('h-[18px] w-[18px] shrink-0 transition-colors', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')}
                aria-hidden
              />
              {!collapsed && <span className="block truncate">{item.label}</span>}
            </Link>
          );

          if (!collapsed) return <div key={item.href}>{link}</div>;

          return (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>
                <div>{link}</div>
              </TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <Link
          href="/settings"
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-secondary',
            collapsed && 'justify-center',
          )}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-border bg-secondary text-caption font-bold text-primary">
            {initial}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-body font-medium text-foreground">{displayName}</span>
              <span className="block truncate text-caption text-muted-foreground">View profile</span>
            </span>
          )}
        </Link>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'mt-2 flex h-9 w-full items-center gap-3 rounded-md px-3 text-caption font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              collapsed && 'justify-center px-0',
            )}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" aria-hidden /> : <ChevronsLeft className="h-4 w-4" aria-hidden />}
            {!collapsed && <span>Collapse sidebar</span>}
          </button>
        )}
      </div>
    </div>
  );
}
