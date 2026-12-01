'use client';

import { useEffect, useState } from 'react';
import { useTasks, useGoals } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { formatDateKey, todayKey, formatTimeKey, toDateKey } from '@/lib/dates';
import { Calendar, ChevronLeft, ChevronRight, List, Target } from 'lucide-react';
import { getCurrentUser } from '@backend/services/auth.service';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceScopes } from '@/lib/resource-keys';
import { toast } from 'sonner';
import { addDays, startOfWeek, endOfWeek, format, isWithinInterval } from 'date-fns';
import { cn } from '@/lib/utils';
import type { Task } from '@backend/types/planner';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';
import { CheckCircle2 } from 'lucide-react';

export default function PlannerPage() {
  const { version, notifyDataChanged, invalidate } = useDataRefresh();
  const tasks = useTasks();
  const goals = useGoals();
  const [openTask, setOpenTask] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [view, setView] = useState<'day' | 'week'>('day');
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(1);

  // Re-read weekStartsOn whenever the global data version changes, so a
  // change in Settings takes effect without a reload (M11).
  useEffect(() => {
    getCurrentUser()
      .then((u) => {
        if (u) setWeekStartsOn(u.weekStartsOn);
      })
      .catch(() => {
        // Keep the default (Monday) when the profile cannot be loaded.
      });
  }, [version]);

  if ((tasks.loading && !tasks.data) || (goals.loading && !goals.data)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Planner" description="Plan your days and weeks in one timeline." />
        <div role="status" aria-live="polite" className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <span className="sr-only">Loading…</span>
          <div aria-hidden="true" className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (tasks.error || goals.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Planner" description="Plan your days and weeks in one timeline." />
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{tasks.error ?? goals.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const taskList = (tasks.data ?? []).filter((t) => t.parentTaskId === null);
  const today = todayKey();

  const dayTasks = taskList.filter((t) => t.dueDate === selectedDate && t.status !== 'completed');
  const weekStart = startOfWeek(new Date(selectedDate), { weekStartsOn });
  const weekEnd = endOfWeek(new Date(selectedDate), { weekStartsOn });
  const weekTasks = taskList.filter((t) => t.dueDate !== null && isWithinInterval(new Date(t.dueDate), { start: weekStart, end: weekEnd }) && t.status !== 'completed');

  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    return { date: toDateKey(d), label: dayLabels[d.getDay()], full: format(d, 'MMM d') };
  });

  return (
    <>
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} defaultGoalId={undefined} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Planner</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Organize your tasks across days and weeks.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Calendar className="h-4 w-4" aria-hidden /> Add task
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden">
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {/* M11: step ±7 days in Week view, ±1 day in Day view. */}
                <Button variant="outline" size="icon" onClick={() => setSelectedDate(toDateKey(addDays(new Date(selectedDate), view === 'week' ? -7 : -1)))} aria-label={view === 'week' ? 'Previous week' : 'Previous day'}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <h3 className="text-heading font-semibold text-foreground">
                  {view === 'day' ? formatDateKey(selectedDate, 'EEEE, MMM d, yyyy') : `Week of ${formatDateKey(toDateKey(weekStart), 'MMM d')} – ${formatDateKey(toDateKey(weekEnd), 'MMM d, yyyy')}`}
                </h3>
                <Button variant="outline" size="icon" onClick={() => setSelectedDate(toDateKey(addDays(new Date(selectedDate), view === 'week' ? 7 : 1)))} aria-label={view === 'week' ? 'Next week' : 'Next day'}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant={view === 'day' ? 'default' : 'outline'} size="sm" onClick={() => setView('day')} aria-label="Day view">
                  <List className="h-4 w-4" />
                </Button>
                <Button variant={view === 'week' ? 'default' : 'outline'} size="sm" onClick={() => setView('week')} aria-label="Week view">
                  <Target className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {view === 'day' ? (
              <DayView date={selectedDate} tasks={dayTasks} today={today} onAdd={() => setOpenTask(true)} onToggle={async (id, status) => {
                const { updateTask } = await import('@backend/services/tasks.service');
                await updateTask(id, { status } as any);
                invalidate([resourceScopes.tasks, resourceScopes.activity]);
              }} />
            ) : (
              <WeekView days={weekDays} tasks={weekTasks} today={today} onToggle={async (id, status) => {
                const { updateTask } = await import('@backend/services/tasks.service');
                await updateTask(id, { status } as any);
                invalidate([resourceScopes.tasks, resourceScopes.activity]);
              }} />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function DayView({ date, tasks, today, onAdd, onToggle }: { date: string; tasks: Task[]; today: string; onAdd: () => void; onToggle: (id: string, status: string) => void }) {
  const isToday = date === today;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 px-4 py-2 text-caption font-medium text-muted-foreground border-b border-border">
        {isToday ? <span className="flex items-center gap-1 text-primary font-medium">● Today</span> : <span>{formatDateKey(date, 'EEEE, MMM d, yyyy')}</span>}
        <span className="ml-auto">{tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
      </div>
      {tasks.length === 0 ? (
        <EmptyState
          icon={List}
          title="No tasks scheduled"
          description={isToday ? "Enjoy your free time!" : "Nothing planned for this day."}
          action={
            <Button variant="outline" size="sm" onClick={onAdd}>
              Add task
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((task) => (
            <li key={task.id} className="p-3 hover:bg-secondary/50 transition-colors">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={task.status === 'completed'}
                  onChange={() => onToggle(task.id, task.status === 'completed' ? 'todo' : 'completed')}
                  className="h-5 w-5 shrink-0"
                  aria-label={`Mark "${task.title}" as ${task.status === 'completed' ? 'to do' : 'completed'}`}
                />
                <div className="flex-1 min-w-0">
                  <h4 className={cn('text-body font-medium truncate', task.status === 'completed' && 'text-muted-foreground line-through')}>
                    {task.title}
                  </h4>
                  <p className="mt-1 text-caption text-muted-foreground truncate">{task.description}</p>
                  {task.dueTime && (
                    <span className="text-caption text-muted-foreground">{formatDateKey(task.dueDate ?? date, 'MMM d')} · {formatTimeKey(task.dueTime)}</span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WeekView({ days, tasks, today, onToggle }: { days: { date: string; label: string; full: string }[]; tasks: Task[]; today: string; onToggle: (id: string, status: string) => void }) {
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-7 gap-1 px-4 py-2 text-[10px] font-medium text-muted-foreground border-b border-border bg-muted/50 uppercase tracking-wider">
        {days.map((d) => (
          <div key={d.date} className="text-center" role="columnheader">
            {d.label} {d.date === today && <span className="text-primary font-semibold">●</span>}
          </div>
        ))}
      </div>
      {days.map((d) => {
        const dayTasks = tasks.filter((t) => t.dueDate === d.date);
        return (
          <div key={d.date} className="flex flex-col gap-2 min-h-[400px] border border-border rounded-lg p-3 hover:bg-secondary/50 transition-colors">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className={cn('text-caption font-medium', d.date === today ? 'text-primary' : 'text-muted-foreground')}>
                {d.full}
              </span>
              <span className="text-[10px] text-muted-foreground">{dayTasks.length}</span>
            </div>
            <ul className="space-y-1">
              {dayTasks.length === 0 ? (
                <li className="text-center py-4 text-caption text-muted-foreground">No tasks</li>
              ) : (
                dayTasks.map((task) => (
                  <li key={task.id} className="flex items-center gap-2 p-2 rounded-md border border-transparent hover:bg-primary/10 transition-colors group">
                    <input
                      type="checkbox"
                      checked={task.status === 'completed'}
                      onChange={() => onToggle(task.id, task.status === 'completed' ? 'todo' : 'completed')}
                      className="h-4 w-4 shrink-0"
                      aria-label={`Mark "${task.title}" as ${task.status === 'completed' ? 'to do' : 'completed'}`}
                    />
                    <span className={cn('text-xs truncate text-foreground', task.status === 'completed' && 'text-muted-foreground line-through')}>
                      {task.title}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
