'use client';

import { useEffect, useState } from 'react';
import { useTasks, useGoals } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { format, startOfMonth, endOfMonth, addMonths, subMonths, eachDayOfInterval, isSameMonth, isSameDay, getDay } from 'date-fns';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { formatDateKey, todayKey, formatTimeKey, toDateKey } from '@/lib/dates';
import { Calendar, Plus, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceScopes } from '@/lib/resource-keys';
import { toast } from 'sonner';
import { updateTask } from '@backend/services/tasks.service';
import type { Goal, Task } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';

export default function CalendarPage() {
  const { version, notifyDataChanged, invalidate } = useDataRefresh();
  const tasks = useTasks();
  const goals = useGoals();
  const [openTask, setOpenTask] = useState(false);
  const [month, setMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(todayKey());

  if ((tasks.loading && !tasks.data) || (goals.loading && !goals.data)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Calendar" description="See tasks, deadlines and events across the month." />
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
        <PageHeader title="Calendar" description="See tasks, deadlines and events across the month." />
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{tasks.error ?? goals.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const taskList = (tasks.data ?? []).filter((t) => t.parentTaskId === null);
  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const tasksByDate = new Map<string, Task[]>();
  taskList.forEach((t) => {
    if (t.dueDate) {
      const existing = tasksByDate.get(t.dueDate) ?? [];
      existing.push(t);
      tasksByDate.set(t.dueDate, existing);
    }
  });

  // M12: goal target dates are shown on the calendar too (previously the
  // goals resource was fetched but never rendered).
  const goalsByDate = new Map<string, Goal[]>();
  (goals.data ?? []).forEach((g) => {
    if (g.targetDate) {
      const existing = goalsByDate.get(g.targetDate) ?? [];
      existing.push(g);
      goalsByDate.set(g.targetDate, existing);
    }
  });
  const dayGoals = goalsByDate.get(selectedDate) ?? [];
  // Tasks with no due date never appear on the calendar — say so (M12).
  const undatedCount = taskList.filter((t) => !t.dueDate).length;

  const dayTasks = tasksByDate.get(selectedDate) ?? [];
  const isToday = selectedDate === todayKey();

  return (
    <>
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Calendar</h2>
            <p className="mt-1 text-body text-muted-foreground">
              View your tasks, deadlines, and milestones across the month.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-heading font-semibold text-foreground">{format(month, 'MMMM yyyy')}</span>
            <Button variant="outline" size="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> Add task
            </Button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 lg:w-1/3">
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  {format(month, 'MMMM yyyy')}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-7 gap-1 px-4 py-2 text-[10px] font-medium text-muted-foreground border-b border-border bg-muted/50 uppercase tracking-wider">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <div key={day} className="text-center">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 p-2">
                  {/* Leading blank cells so the 1st lands under its weekday (week starts Sunday). */}
                  {Array.from({ length: getDay(monthStart) }, (_, i) => (
                    <div key={`blank-${i}`} aria-hidden="true" />
                  ))}
                  {days.map((day) => {
                    const dateStr = toDateKey(day);
                    const dtasks = tasksByDate.get(dateStr) ?? [];
                    const dgoals = goalsByDate.get(dateStr) ?? [];
                    const isCurrentMonth = isSameMonth(day, month);
                    const isTodayCal = isSameDay(day, new Date());
                    const isSelected = dateStr === selectedDate;
                    const hasTasks = dtasks.length > 0;
                    const hasGoals = dgoals.length > 0;

                    return (
                      <div
                        key={dateStr}
                        onClick={() => setSelectedDate(dateStr)}
                        className={cn(
                          'aspect-square flex flex-col items-center justify-center gap-1 rounded-lg cursor-pointer transition-colors',
                          !isCurrentMonth && 'text-muted-foreground/40',
                          isTodayCal && 'ring-2 ring-primary',
                          isSelected && 'bg-primary text-primary-foreground',
                          hasTasks && !isSelected && 'bg-secondary/50',
                        )}
                      >
                        <span className={cn('text-body font-medium', !isCurrentMonth && 'text-muted-foreground/40', isSelected && 'text-primary-foreground')}>
                          {day.getDate()}
                        </span>
                        {hasTasks && !isSelected && (
                          <div className="flex gap-0.5">
                            {dtasks.slice(0, 3).map((_, i) => (
                              <div key={i} className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                            ))}
                            {dtasks.length > 3 && (
                              <span className="text-[10px] font-medium text-primary">{dtasks.length - 3}</span>
                            )}
                          </div>
                        )}
                        {hasGoals && !isSelected && (
                          <div className="flex gap-0.5" title={`${dgoals.length} goal${dgoals.length !== 1 ? 's' : ''} due`}>
                            {dgoals.slice(0, 3).map((g) => (
                              <div key={g.id} className="h-1.5 w-1.5 rounded-full bg-warning" />
                            ))}
                            {dgoals.length > 3 && (
                              <span className="text-[10px] font-medium text-warning">{dgoals.length - 3}</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
              <CardFooter className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-caption text-muted-foreground">{format(month, 'MMMM')}</span>
                  <Button variant="outline" size="sm" onClick={() => setMonth(new Date())} className="px-2">
                    Today
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
          <div className="flex-1 lg:w-2/3">
            <Card className="overflow-hidden">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle>
                    {isToday ? 'Today' : formatDateKey(selectedDate, 'EEEE, MMM d, yyyy')}
                  </CardTitle>
                  <Button onClick={() => setOpenTask(true)} size="sm" className="gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden /> Add task
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                {dayTasks.length === 0 ? (
                  <EmptyState
                    icon={Calendar}
                    title="No tasks scheduled"
                    description={isToday ? "Nothing planned for today. Enjoy your break!" : "No tasks scheduled for this day."}
                    action={
                      <Button variant="outline" size="sm" onClick={() => setOpenTask(true)}>
                        <Plus className="mr-2 h-4 w-4" aria-hidden /> Create task
                      </Button>
                    }
                  />
                ) : (
                  <ul className="space-y-2">
                    {dayTasks.map((task) => (
                      <li key={task.id} className="p-3 rounded-lg border border-border bg-card hover:bg-secondary/50 transition-colors group">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-body font-medium truncate">{task.title}</h4>
                            <p className="mt-1 text-caption text-muted-foreground truncate">{task.description}</p>
                            {task.dueTime && (
                              <span className="text-caption text-muted-foreground">
                                {formatDateKey(task.dueDate ?? selectedDate, 'MMM d')} · {formatTimeKey(task.dueTime)}
                              </span>
                            )}
                          </div>
                          <input
                            type="checkbox"
                            checked={task.status === 'completed'}
                            onChange={async () => {
                              try {
                                await updateTask(task.id, { status: task.status === 'completed' ? 'todo' : 'completed' } as any);
                                invalidate([resourceScopes.tasks, resourceScopes.activity]);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Could not update task');
                              }
                            }}
                            className="h-5 w-5 shrink-0"
                            aria-label={`Mark "${task.title}" as ${task.status === 'completed' ? 'to do' : 'completed'}`}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {dayGoals.length > 0 && (
                  <div className="mt-6">
                    <h3 className="mb-2 flex items-center gap-2 text-body font-medium text-foreground">
                      <Target className="h-4 w-4 text-warning" aria-hidden /> Goals due
                    </h3>
                    <ul className="space-y-2">
                      {dayGoals.map((goal) => (
                        <li key={goal.id} className="p-3 rounded-lg border border-border bg-card">
                          <h4 className="text-body font-medium truncate">{goal.title}</h4>
                          <p className="mt-1 text-caption text-muted-foreground truncate">{goal.description}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {undatedCount > 0 && (
                  <p className="mt-4 text-caption text-muted-foreground">
                    Note: {undatedCount} task{undatedCount !== 1 ? 's have' : ' has'} no due date and {undatedCount !== 1 ? 'don’t' : 'doesn’t'} appear on the calendar.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
