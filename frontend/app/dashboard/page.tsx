'use client';

import { useEffect, useMemo, useState } from 'react';
import { useGoals, useTasks, useEvents } from '@/hooks/use-planner-data';
import { buildDashboardStats } from '@/features/dashboard/utils/dashboard-stats';
import { todayKey, formatDateKey, formatTimeKey, toDateKey, formatTimestamp } from '@/lib/dates';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { TaskItem } from '@/features/tasks/components/task-item';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import { Plus, CheckCircle2, Clock, Target, Activity, TrendingUp, Calendar, RefreshCw, Flame } from 'lucide-react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { toggleHabitEntry, fetchHabits, fetchHabitEntriesForHabits } from '@backend/services/habits.service';
import { calculateStreak } from '@backend/services/streaks';
import type { Habit, HabitEntry } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { StatCard } from '@/components/shared/stat-card';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';
import { List } from 'lucide-react';

export default function DashboardPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const goals = useGoals();
  const tasks = useTasks();
  const events = useEvents();
  const today = todayKey();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [todayEntries, setTodayEntries] = useState<Record<string, HabitEntry>>({});
  const [allEntries, setAllEntries] = useState<Record<string, HabitEntry[]>>({});
  const [habitLoading, setHabitLoading] = useState(true);
  const [openTask, setOpenTask] = useState(false);
  const [editingTask, setEditingTask] = useState<import('@backend/types/planner').Task | null>(null);
  const [openGoal, setOpenGoal] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setHabitLoading(true);
      try {
        const hs = await fetchHabits();
        if (!active) return;
        setHabits(hs);
        // One batched habit_entries query per dashboard view (was one
        // getHabitEntry per habit: 1+N loads). The unfiltered fetch powers
        // both today's checkboxes and the streak chips, so no second load.
        const grouped = await fetchHabitEntriesForHabits(hs.map((h) => h.id));
        const entries: Record<string, HabitEntry> = {};
        for (const h of hs) {
          const entry = (grouped[h.id] ?? []).find((e) => e.date === today);
          if (entry) entries[h.id] = entry;
        }
        if (!active) return;
        setTodayEntries(entries);
        setAllEntries(grouped);
      } finally {
        if (active) setHabitLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [version, today]);

  // Memoized: buildDashboardStats is pure, so it only recomputes when the
  // underlying data changes. This must stay above the early returns below —
  // hooks cannot be called conditionally.
  const stats = useMemo(
    () => buildDashboardStats(goals.data ?? [], tasks.data ?? [], today),
    [goals.data, tasks.data, today],
  );

  // Streak chips must respect the habit's frequency (spec: custom
  // frequencies handled correctly — calculateStreak is frequency-aware).
  const streaks = useMemo(() => {
    const map: Record<string, { current: number; longest: number }> = {};
    for (const habit of habits) {
      map[habit.id] = calculateStreak(habit, allEntries[habit.id] ?? [], today);
    }
    return map;
  }, [habits, allEntries, today]);

  const todayEvents = useMemo(
    () => (events.data ?? []).filter((event) => toDateKey(new Date(event.startTime)) === today),
    [events.data, today],
  );

  // Stale-while-revalidate: show the skeleton only when there is no data yet,
  // so a refresh keeps the current dashboard visible instead of flashing.
  if ((goals.loading && !goals.data) || (tasks.loading && !tasks.data) || (habitLoading && habits.length === 0)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" description="Your personal command center" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-28">
              <CardContent className="p-5">
                <div className="skeleton-shimmer h-3 w-20" />
                <div className="skeleton-shimmer mt-4 h-6 w-12" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <Card className="md:col-span-8 h-72">
            <CardContent className="p-6">
              <div className="skeleton-shimmer h-4 w-36" />
              <div className="mt-6 space-y-3">
                {[1, 2, 3].map((i) => <div key={i} className="skeleton-shimmer h-12 w-full" />)}
              </div>
            </CardContent>
          </Card>
          <Card className="md:col-span-4 h-72">
            <CardContent className="p-6">
              <div className="skeleton-shimmer h-4 w-32" />
              <div className="mt-6 space-y-3">
                {[1, 2, 3].map((i) => <div key={i} className="skeleton-shimmer h-3 w-full" />)}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (goals.error || tasks.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" description="Your personal command center" />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{goals.error ?? tasks.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  async function toggleHabit(habitId: string, date: string, completed: boolean) {
    try {
      const entry = await toggleHabitEntry(habitId, date, completed);
      setTodayEntries((prev) => ({ ...prev, [habitId]: entry }));
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update habit');
    }
  }

  return (
    <>
      <TaskFormDialog
        open={openTask || editingTask !== null}
        onOpenChange={(open) => {
          setOpenTask(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
      />
      <GoalFormDialog open={openGoal} onOpenChange={setOpenGoal} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-in">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Overview</h2>
            <p className="mt-1 text-body text-muted-foreground">
              {formatDateKey(today, 'EEEE, MMM d, yyyy')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => notifyDataChanged()} size="icon" variant="outline" className="hidden md:flex" aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New task
            </Button>
            <Button variant="outline" onClick={() => setOpenGoal(true)} className="gap-1.5 sm:px-4">
              <Target className="h-4 w-4" aria-hidden /> New goal
            </Button>
          </div>
        </div>

        {/* Overview Statistics */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 animate-fade-in" style={{ animationDelay: '0.05s' }}>
          <StatCard
            title="Active Goals"
            value={stats.activeGoals}
            icon={<Target className="h-5 w-5" />}
          />
          <StatCard
            title="Pending Tasks"
            value={stats.pendingTasks}
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            title="Completed Today"
            value={stats.completedTasks}
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
          <StatCard
            title="Weekly Completion"
            value={`${stats.weeklyCompletionPercent}%`}
            trend={{ label: '', value: stats.weeklyCompletionPercent, positive: stats.weeklyCompletionPercent >= 50 }}
            icon={<TrendingUp className="h-5 w-5" />}
          />
        </section>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Today's Tasks */}
          <section className="md:col-span-8 lg:col-span-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Today&apos;s Tasks"
                icon={<Calendar className="section-title-icon" />}
                action={<a href="/tasks" className="text-caption text-primary hover:underline font-medium">View all</a>}
              />
              <CardContent className="p-6">
                {stats.todaysTasks.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No tasks due today"
                    description="Great job! Add a task to get started."
                    action={
                      <Button variant="outline" size="sm" onClick={() => setOpenTask(true)}>
                        <Plus className="mr-2 h-4 w-4" aria-hidden /> Create task
                      </Button>
                    }
                  />
                ) : (
                  <ul className="space-y-2">
                    {stats.todaysTasks.map((task) => {
                      const due = task.dueTime ? `${formatDateKey(task.dueDate ?? today, 'MMM d')}, ${formatTimeKey(task.dueTime)}` : formatDateKey(task.dueDate ?? today, 'MMM d');
                      return (
                        <div key={task.id} className="animate-fade-in" style={{ animationDelay: '0.05s' }}>
                          <TaskItem
                            task={task}
                            today={today}
                            onToggle={async (t) => {
                              try {
                                const { updateTask } = await import('@backend/services/tasks.service');
                                await updateTask(t.id, { status: t.status === 'completed' ? 'todo' : 'completed' } as any);
                                notifyDataChanged();
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Could not update task');
                              }
                            }}
                            onEdit={(t) => setEditingTask(t)}
                            onDelete={async () => {
                              try {
                                const { deleteTask } = await import('@backend/services/tasks.service');
                                await deleteTask(task.id);
                                notifyDataChanged();
                                toast.success('Task deleted');
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Could not delete task');
                              }
                            }}
                          />
                        </div>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Today's Schedule: calendar events (scheduled TIME — distinct
              from the task deadlines above, spec Module 10). */}
          <section className="md:col-span-8 lg:col-span-8 animate-fade-in" style={{ animationDelay: '0.12s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Today&apos;s Schedule"
                icon={<Calendar className="section-title-icon" />}
                action={<Button variant="outline" size="sm" asChild><a href="/calendar">Open calendar</a></Button>}
              />
              <CardContent className="p-6">
                {todayEvents.length === 0 ? (
                  <EmptyState
                    icon={Calendar}
                    title="No events scheduled"
                    description="Your schedule is clear today. Add events from the calendar."
                  />
                ) : (
                  <ul className="space-y-2">
                    {todayEvents.map((event) => (
                      <li key={event.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                        <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <span className="block text-body font-medium truncate">{event.title}</span>
                          <span className="text-caption text-muted-foreground">
                            {event.allDay ? 'All day' : `${formatTimestamp(event.startTime, 'h:mm a')} – ${formatTimestamp(event.endTime, 'h:mm a')}`} · {event.category}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Goals Overview */}
          <section className="md:col-span-4 lg:col-span-4 animate-fade-in" style={{ animationDelay: '0.15s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Goals Overview"
                icon={<Target className="section-title-icon" />}
              />
              <CardContent className="p-6">
                {stats.activeGoalProgress.length === 0 ? (
                  <EmptyState
                    icon={Target}
                    title="No active goals"
                    description="Create your first goal to start tracking progress."
                    action={
                      <Button variant="outline" size="sm" asChild>
                        <a href="/goals">Create goal</a>
                      </Button>
                    }
                  />
                ) : (
                  <ul className="space-y-4">
                    {stats.activeGoalProgress.map(({ goal, progress }) => (
                      <li key={goal.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="block text-body font-medium text-foreground truncate">{goal.title}</span>
                          <span className="text-caption font-medium text-foreground">{progress.percent}%</span>
                        </div>
                        <Progress value={progress.percent} className="h-2.5" />
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4">
                  <Button variant="outline" asChild size="sm" className="w-full">
                    <a href="/goals">Manage goals</a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Habit Tracker */}
          <section className="md:col-span-6 lg:col-span-4 mt-6 md:mt-0 animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Today&apos;s Habits"
                icon={<Activity className="section-title-icon" />}
                action={<Button variant="outline" size="sm" asChild><a href="/habits">Manage</a></Button>}
              />
              <CardContent className="p-6">
                {habits.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No habits yet"
                    description="Create your first habit to start tracking consistency."
                    action={
                      <Button variant="outline" size="sm" asChild>
                        <a href="/habits">Create habit</a>
                      </Button>
                    }
                  />
                ) : (
                  <ul className="space-y-3">
                    {habits.map((habit) => {
                      const isApplicable = habit.frequency === 'daily' ||
                        ((habit.frequency === 'weekly' || habit.frequency === 'custom') && habit.targetDays.includes(new Date().getDay()));
                      const entry = getHabitEntrySync(habit.id, today);
                      const done = entry?.completed ?? false;
                      return (
                        <li key={habit.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors group">
                          <div className="min-w-0 flex items-center gap-2.5 flex-1">
                            <span className={cn('block text-body truncate', done && 'text-muted-foreground line-through')}>
                              {habit.name}
                            </span>
                            {!isApplicable && (
                              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Not today</span>
                            )}
                            {isApplicable && (streaks[habit.id]?.current ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary" title="Current streak">
                                <Flame className="h-3 w-3" aria-hidden /> {streaks[habit.id].current}
                              </span>
                            )}
                          </div>
                          <Button
                            size="icon"
                            onClick={() => toggleHabit(habit.id, today, !done)}
                            aria-label={done ? `Mark ${habit.name} incomplete` : `Mark ${habit.name} complete`}
                            disabled={!isApplicable}
                            className={cn('h-8 w-8', !isApplicable && 'opacity-50 cursor-not-allowed')}
                          >
                            {done ? (
                              <CheckCircle2 className="h-5 w-5 text-success" />
                            ) : (
                              <CheckCircle2 className="h-5 w-5 text-muted-foreground group-hover:text-primary" />
                            )}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Upcoming Schedule */}
          <section className="md:col-span-8 lg:col-span-8 mt-6 md:mt-0 animate-fade-in" style={{ animationDelay: '0.25s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Upcoming Schedule"
                icon={<Calendar className="section-title-icon" />}
              />
              <CardContent className="p-6">
                {stats.upcomingTasks.length === 0 ? (
                  <EmptyState
                    icon={Calendar}
                    title="No upcoming tasks"
                    description="Everything is under control for now."
                  />
                ) : (
                  <ul className="space-y-2">
                    {stats.upcomingTasks.slice(0, 5).map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                        <div className="min-w-0 flex items-center gap-2 flex-1">
                          <span className="block text-body truncate">{task.title}</span>
                          <span className="text-caption text-muted-foreground">
                            {formatDateKey(task.dueDate ?? today, 'MMM d')}
                            {task.dueTime && ` · ${formatTimeKey(task.dueTime)}`}
                          </span>
                        </div>
                        <Badge variant="outline" className="font-medium">
                          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                        </Badge>
                      </li>
                    ))}
                    {stats.upcomingTasks.length > 5 && (
                      <li className="text-center py-3 text-caption text-muted-foreground">
                        +{stats.upcomingTasks.length - 5} more
                      </li>
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Productivity Analytics */}
          <section className="md:col-span-6 lg:col-span-4 mt-6 md:mt-0 animate-fade-in" style={{ animationDelay: '0.3s' }}>
            <Card className="overflow-hidden">
              <SectionHeader
                title="Weekly Activity"
                icon={<TrendingUp className="section-title-icon" />}
              />
              <CardContent className="p-6">
                <div className="h-48 flex items-end gap-2">
                  {(() => {
                    // Hoisted out of the per-day map: the max is the same for
                    // every bar, so compute it once for the whole chart.
                    const max = Math.max(1, ...stats.dailyCompletions.map((d) => d.completed));
                    const isZero = stats.weeklyCompletedCount === 0;
                    return stats.dailyCompletions.map((day) => (
                      <div key={day.date} className="flex h-full w-full flex-col items-center justify-end gap-1.5" style={{ flex: 1 }}>
                        {!isZero && (
                          <div
                            className="w-full rounded-t-[3px] bg-primary transition-all duration-300"
                            style={{ height: `${(day.completed / max) * 100}%` }}
                          />
                        )}
                        <div className="h-1.5 w-full border-t border-border" aria-hidden />
                        <span className="text-[10px] text-muted-foreground">{day.label}</span>
                      </div>
                    ));
                  })()}
                </div>
                {stats.weeklyCompletedCount === 0 && (
                  <p className="mt-2 text-center text-caption text-muted-foreground">No completions logged this week yet.</p>
                )}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-body">
                    <span className="text-muted-foreground">Completed this week</span>
                    <span className="font-medium text-foreground">{stats.weeklyCompletedCount}</span>
                  </div>
                  <div className="flex justify-between text-body">
                    <span className="text-muted-foreground">Weekly completion</span>
                    <span className="font-medium text-foreground">{stats.weeklyCompletionPercent}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </>
  );

  function getHabitEntrySync(habitId: string, date: string): { completed: boolean } | null {
    const entry = todayEntries[habitId];
    return entry && entry.date === date ? entry : null;
  }
}
