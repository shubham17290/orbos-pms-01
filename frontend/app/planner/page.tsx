'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTasks, useGoals, useEvents } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { formatDateKey, todayKey, formatTimeKey, toDateKey, formatTimestamp } from '@/lib/dates';
import { Calendar, ChevronLeft, ChevronRight, List, Target, Clock, Flag } from 'lucide-react';
import { getCurrentUser } from '@backend/services/auth.service';
import { updateTask } from '@backend/services/tasks.service';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { addDays, addMonths, startOfWeek, endOfWeek, format, isWithinInterval } from 'date-fns';
import { cn } from '@/lib/utils';
import type { CalendarEvent, Task, TaskStatus } from '@backend/types/planner';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { MonthView } from '@/features/planner/components/month-view';
import { sortTimeline, type TimelineEntry } from '@/features/planner/utils/planner-layout';

export default function PlannerPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const tasks = useTasks();
  const goals = useGoals();
  const events = useEvents();
  const [openTask, setOpenTask] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [view, setView] = useState<'day' | 'week' | 'month'>('day');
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

  const taskList = useMemo(
    () => (tasks.data ?? []).filter((t) => t.parentTaskId === null),
    [tasks.data],
  );
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events.data ?? []) {
      const key = toDateKey(new Date(event.startTime));
      const existing = map.get(key) ?? [];
      existing.push(event);
      map.set(key, existing);
    }
    return map;
  }, [events.data]);

  if (tasks.loading || goals.loading || events.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Planner" description="Plan your days and weeks in one timeline." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (tasks.error || goals.error || events.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Planner" description="Plan your days and weeks in one timeline." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{tasks.error ?? goals.error ?? events.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const today = todayKey();
  const dayTasks = taskList.filter((t) => t.dueDate === selectedDate && t.status !== 'completed' && t.status !== 'cancelled');
  const weekStart = startOfWeek(new Date(selectedDate), { weekStartsOn });
  const weekEnd = endOfWeek(new Date(selectedDate), { weekStartsOn });
  const weekTasks = taskList.filter((t) => t.dueDate !== null && isWithinInterval(new Date(t.dueDate), { start: weekStart, end: weekEnd }) && t.status !== 'completed' && t.status !== 'cancelled');
  const monthDate = new Date(selectedDate);

  const monthTasksByDate: Record<string, number> = {};
  for (const task of taskList) {
    if (!task.dueDate || task.status === 'completed' || task.status === 'cancelled') continue;
    if (task.dueDate.slice(0, 7) !== format(monthDate, 'yyyy-MM')) continue;
    monthTasksByDate[task.dueDate] = (monthTasksByDate[task.dueDate] ?? 0) + 1;
  }
  const monthEventsByDate: Record<string, Array<{ id: string; title: string }>> = {};
  Array.from(eventsByDate.entries()).forEach(([key, dayEvents]) => {
    if (key.slice(0, 7) !== format(monthDate, 'yyyy-MM')) return;
    monthEventsByDate[key] = (dayEvents ?? []).map((event) => ({ id: event.id, title: event.title }));
  });

  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    return { date: toDateKey(d), label: dayLabels[d.getDay()], full: format(d, 'MMM d') };
  });

  function step(direction: -1 | 1) {
    if (view === 'week') {
      setSelectedDate(toDateKey(addDays(new Date(selectedDate), 7 * direction)));
    } else if (view === 'month') {
      setSelectedDate(toDateKey(addMonths(new Date(selectedDate), direction)));
    } else {
      setSelectedDate(toDateKey(addDays(new Date(selectedDate), direction)));
    }
  }

  async function toggleTask(id: string, current: TaskStatus) {
    try {
      await updateTask(id, { status: current === 'completed' ? 'todo' : 'completed' });
      notifyDataChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the task');
    }
  }

  return (
    <>
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} defaultGoalId={undefined} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Planner</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Organize your tasks across days, weeks and months.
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
                {/* M11: step ±7 days in Week view, ±1 day in Day view, ±1 month in Month view. */}
                <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label={view === 'week' ? 'Previous week' : view === 'month' ? 'Previous month' : 'Previous day'}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {view !== 'month' && (
                  <h3 className="text-heading font-semibold text-foreground">
                    {view === 'day' ? formatDateKey(selectedDate, 'EEEE, MMM d, yyyy') : `Week of ${formatDateKey(toDateKey(weekStart), 'MMM d')} – ${formatDateKey(toDateKey(weekEnd), 'MMM d, yyyy')}`}
                  </h3>
                )}
                {/* MonthView renders its own header with month stepping. */}
                <Button variant="outline" size="icon" onClick={() => step(1)} aria-label={view === 'week' ? 'Next week' : view === 'month' ? 'Next month' : 'Next day'}>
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
                <Button variant={view === 'month' ? 'default' : 'outline'} size="sm" onClick={() => setView('month')} aria-label="Month view">
                  <Calendar className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {view === 'day' ? (
              <DayView
                date={selectedDate}
                tasks={dayTasks}
                dayEvents={eventsByDate.get(selectedDate) ?? []}
                today={today}
                onAdd={() => setOpenTask(true)}
                onToggle={toggleTask}
              />
            ) : view === 'week' ? (
              <WeekView
                days={weekDays}
                tasks={weekTasks}
                eventsByDate={Object.fromEntries(
                  weekDays.map((d) => [d.date, (eventsByDate.get(d.date) ?? []).map((event) => ({ id: event.id, title: event.title }))]),
                )}
                today={today}
                onToggle={toggleTask}
              />
            ) : (
              <MonthView
                monthDate={monthDate}
                weekStartsOn={weekStartsOn}
                today={today}
                selectedDate={selectedDate}
                eventsByDate={monthEventsByDate}
                tasksByDate={monthTasksByDate}
                onSelectDay={(dateKey) => {
                  setSelectedDate(dateKey);
                  setView('day');
                }}
                onPreviousMonth={() => setSelectedDate(toDateKey(addMonths(new Date(selectedDate), -1)))}
                onNextMonth={() => setSelectedDate(toDateKey(addMonths(new Date(selectedDate), 1)))}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function DayView({
  date,
  tasks,
  dayEvents,
  today,
  onAdd,
  onToggle,
}: {
  date: string;
  tasks: Task[];
  dayEvents: Array<{ id: string; title: string; startTime: string; endTime: string; allDay: boolean; category: string }>;
  today: string;
  onAdd: () => void;
  onToggle: (id: string, status: TaskStatus) => void;
}) {
  const isToday = date === today;

  // The planner distinguishes SCHEDULED TIME (events: fixed commitments)
  // from TASK DEADLINES (things due). The timeline keeps them separate.
  const timeline: TimelineEntry[] = [
    ...dayEvents.map((event) => ({
      kind: 'event' as const,
      id: event.id,
      title: event.title,
      timeLabel: event.allDay ? 'All day' : formatTimestamp(event.startTime, 'h:mm a'),
      meta: event.category,
      completed: false,
    })),
    ...tasks.map((task) => ({
      kind: 'task' as const,
      id: task.id,
      title: task.title,
      timeLabel: task.dueTime ? formatTimeKey(task.dueTime) : null,
      meta: task.priority,
      completed: task.status === 'completed',
    })),
  ];
  const ordered = sortTimeline(timeline, date);
  const scheduledCount = dayEvents.length;
  const deadlineCount = tasks.length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 px-4 py-2 text-caption font-medium text-muted-foreground border-b border-border">
        {isToday ? <span className="flex items-center gap-1 text-primary font-medium">● Today</span> : <span>{formatDateKey(date, 'EEEE, MMM d, yyyy')}</span>}
        <span className="ml-auto">
          {scheduledCount} event{scheduledCount !== 1 ? 's' : ''} scheduled · {deadlineCount} deadline{deadlineCount !== 1 ? 's' : ''}
        </span>
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={List}
          title="Nothing planned"
          description={isToday ? 'Enjoy your free time!' : 'Nothing scheduled or due this day.'}
          action={
            <Button variant="outline" size="sm" onClick={onAdd}>
              Add task
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {ordered.map((entry) => (
            <li key={`${entry.kind}-${entry.id}`} className="p-3 hover:bg-secondary/50 transition-colors">
              <div className="flex items-center gap-3">
                {entry.kind === 'task' ? (
                  <input
                    type="checkbox"
                    checked={entry.completed}
                    onChange={() => onToggle(entry.id, entry.completed ? 'todo' : 'completed')}
                    className="h-5 w-5 shrink-0"
                    aria-label={`Mark "${entry.title}" as ${entry.completed ? 'to do' : 'completed'}`}
                  />
                ) : (
                  <Clock className="h-5 w-5 shrink-0 text-primary" aria-label="Scheduled event" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className={cn('text-body font-medium truncate', entry.completed && 'text-muted-foreground line-through')}>
                      {entry.title}
                    </h4>
                    <Badge
                      variant="outline"
                      className={cn('shrink-0 text-[10px]', entry.kind === 'event' ? 'text-primary' : 'text-muted-foreground')}
                    >
                      {entry.kind === 'event' ? 'Scheduled' : 'Deadline'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {entry.timeLabel && <span>{entry.timeLabel} · </span>}
                    {entry.kind === 'event' ? `Event · ${entry.meta}` : `Priority: ${entry.meta}`}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WeekView({
  days,
  tasks,
  eventsByDate,
  today,
  onToggle,
}: {
  days: Array<{ date: string; label: string; full: string }>;
  tasks: Task[];
  eventsByDate: Record<string, Array<{ id: string; title: string }>>;
  today: string;
  onToggle: (id: string, status: TaskStatus) => void;
}) {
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
        const dayEvents = eventsByDate[d.date] ?? [];
        return (
          <div key={d.date} className="flex flex-col gap-2 min-h-[400px] border border-border rounded-lg p-3 hover:bg-secondary/50 transition-colors">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className={cn('text-caption font-medium', d.date === today ? 'text-primary' : 'text-muted-foreground')}>
                {d.full}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {dayEvents.length} event{dayEvents.length !== 1 ? 's' : ''} · {dayTasks.length} due
              </span>
            </div>
            {dayEvents.length > 0 && (
              <ul className="space-y-1">
                {dayEvents.map((event) => (
                  <li key={event.id} className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-2 py-1">
                    <Clock className="h-3 w-3 shrink-0 text-primary" aria-hidden />
                    <span className="text-xs truncate text-primary">{event.title}</span>
                  </li>
                ))}
              </ul>
            )}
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
