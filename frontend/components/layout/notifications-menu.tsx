'use client';

import Link from 'next/link';
import { Bell, CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTasks } from '@/hooks/use-planner-data';
import { formatDateKey, isOverdueDate, todayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';

export function NotificationsMenu() {
  const tasks = useTasks();
  const today = todayKey();
  const attention = (tasks.data ?? [])
    .filter((task) => task.status !== 'completed' && task.dueDate !== null && task.dueDate <= today)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  const count = attention.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${count} need attention`}>
          <Bell className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-border px-4 py-3">
          <p className="text-body font-semibold text-foreground">Notifications</p>
          <p className="text-caption text-muted-foreground">Open tasks due today or overdue</p>
        </div>
        {tasks.loading && !tasks.data && <p className="px-4 py-6 text-center text-body text-muted-foreground">Loading...</p>}
        {tasks.error && <p className="px-4 py-6 text-center text-body text-destructive">Could not load notifications.</p>}
        {tasks.data && count === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <CalendarClock className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="text-body font-medium text-foreground">You are all caught up</p>
            <p className="text-caption text-muted-foreground">No tasks are due today or overdue.</p>
          </div>
        )}
        {count > 0 && (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {attention.slice(0, 8).map((task) => {
              const overdue = isOverdueDate(task.dueDate, today);
              return (
                <li key={task.id}>
                  <Link href={`/tasks?task=${task.id}`} className="block px-4 py-3 transition-colors hover:bg-secondary">
                    <p className="truncate text-body font-medium text-foreground">{task.title}</p>
                    <p className={cn('text-caption', overdue ? 'text-destructive' : 'text-muted-foreground')}>
                      {overdue ? 'Overdue' : 'Due today'}
                      {task.dueDate && ` · ${formatDateKey(task.dueDate, 'MMM d')}`}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
