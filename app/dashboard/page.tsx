'use client';

import { useEffect, useState } from 'react';
import { useGoals, useTasks } from '@/hooks/use-planner-data';
import { buildDashboardStats } from '@/features/dashboard/utils/dashboard-stats';
import { todayKey, formatDateKey, formatTimeKey } from '@/lib/dates';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { TaskItem } from '@/features/tasks/components/task-item';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import { Plus, CheckCircle2, Clock, Target, Activity, TrendingUp, Calendar, RefreshCw } from 'lucide-react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { toggleHabitEntry, getHabitEntry, fetchHabits } from '@/services/habits.service';
import type { Habit } from '@/types/planner';
import { cn } from '@/lib/utils';

export default function DashboardPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const goals = useGoals();
  const tasks = useTasks();
  const today = todayKey();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLoading, setHabitLoading] = useState(true);
  const [openTask, setOpenTask] = useState(false);
  const [openGoal, setOpenGoal] = useState(false);

  useEffect(() => {
    fetchHabits().then((h) => { setHabits(h); setHabitLoading(false); });
  }, [version]);

  if (goals.loading || tasks.loading || habitLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" description="Your personal command center" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="h-48">
              <CardContent className="p-6">
                <div className="flex h-full items-center justify-center">
                  <div className="skeleton-shimmer h-8 w-24" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (goals.error || tasks.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" description="Your personal command center" />
        <div className="rounded-lg border border-destructive/50 bg-destructive/50 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{goals.error ?? tasks.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const stats = buildDashboardStats(goals.data ?? [], tasks.data ?? [], today);

  async function toggleHabit(habitId: string, date: string, completed: boolean) {
    try {
      await toggleHabitEntry(habitId, date, completed);
      setHabits(prev => prev.map(h => {
        if (h.id !== habitId) return h;
        const entry = getHabitEntrySync(h.id, date);
        return { ...h };
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update habit');
    }
  }

  function getHabitEntrySync(habitId: string, date: string): { completed: boolean } | null {
    return null;
  }

  return (
    <>
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} />
      <GoalFormDialog open={openGoal} onOpenChange={setOpenGoal} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-display text-foreground">Overview</h2>
            <p className="mt-1 text-body text-muted-foreground">
              {formatDateKey(new Date().toISOString().slice(0, 10), 'EEEE, MMM d, yyyy')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => notifyDataChanged()} size="icon" className="hidden md:flex" aria-label="Refresh">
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

        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Active Goals" value={stats.activeGoals} icon={<Target className="h-5 w-5" />} />
          <StatCard title="Pending Tasks" value={stats.pendingTasks} icon={<Clock className="h-5 w-5" />} />
          <StatCard title="Completed" value={stats.completedTasks} icon={<CheckCircle2 className="h-5 w-5" />} />
          <StatCard title="Weekly Completion" value={`${stats.weeklyCompletionPercent}%`} icon={<TrendingUp className="h-5 w-5" />} />
        </section>

        <div className="grid gap-6 md:grid-cols-12">
          <section className="md:col-span-8 lg:col-span-8">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">Today&apos;s Tasks</h3>
                </div>
                <a href="/tasks" className="text-body text-primary hover:underline">View all</a>
              </div>
              <div className="p-6">
                {stats.todaysTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <CheckCircle2 className="h-10 w-10 text-muted-foreground" />
                    <p className="mt-2 text-body text-muted-foreground">No tasks due today</p>
                    <p className="text-caption text-muted-foreground">Great job! Add a task to get started.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {stats.todaysTasks.map((task) => {
                      const due = task.dueTime ? `${formatDateKey(task.dueDate ?? today, 'MMM d')}, ${formatTimeKey(task.dueTime)}` : formatDateKey(task.dueDate ?? today, 'MMM d');
                      return (
                        <li key={task.id}>
                          <TaskItem
                            task={task}
                            today={today}
                            onToggle={() => {
                              import('@/services/tasks.service').then(({ updateTask }) => {
                                updateTask(task.id, { status: task.status === 'completed' ? 'todo' : 'completed' } as any);
                                notifyDataChanged();
                              });
                            }}
                            onEdit={() => setOpenTask(true)}
                            onDelete={async () => {
                              const { deleteTask } = await import('@/services/tasks.service');
                              await deleteTask(task.id);
                              notifyDataChanged();
                              toast.success('Task deleted');
                            }}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </section>

          <section className="md:col-span-4 lg:col-span-4">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">Goals Overview</h3>
                </div>
              </div>
              <div className="p-6">
                {stats.activeGoalProgress.length === 0 ? (
                  <p className="text-body text-muted-foreground">No active goals.</p>
                ) : (
                  <ul className="space-y-4">
                    {stats.activeGoalProgress.map(({ goal, progress }) => (
                      <li key={goal.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-body font-medium text-foreground truncate">{goal.title}</span>
                          <span className="text-caption font-medium text-foreground">{progress.percent}%</span>
                        </div>
                        <Progress value={progress.percent} className="h-3" />
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4">
                  <Button variant="outline" asChild size="sm">
                    <a href="/goals">Manage goals</a>
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <section className="md:col-span-4 lg:col-span-4 mt-6 md:mt-0">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">Today&apos;s Habits</h3>
                </div>
              </div>
              <div className="p-6">
                {habits.length === 0 ? (
                  <p className="text-body text-muted-foreground">No habits yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {habits.map((habit) => {
                      return (
                        <li key={habit.id} className="flex items-center justify-between gap-3 p-2 rounded-md hover:bg-secondary/50 transition-colors">
                          <div className="min-w-0 flex items-center gap-2 flex-1">
                            <span className={cn('text-body truncate', false && 'text-muted-foreground line-through')}>
                              {habit.name}
                            </span>
                          </div>
                          <Button
                            size="icon"
                            onClick={() => toggleHabit(habit.id, today, false)}
                            aria-label={`Mark ${habit.name} as complete`}
                          >
                            <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-4">
                  <Button variant="outline" asChild size="sm">
                    <a href="/habits">Manage habits</a>
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <section className="md:col-span-8 lg:col-span-8 mt-6 md:mt-0">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">Upcoming Schedule</h3>
                </div>
              </div>
              <div className="p-6">
                {stats.upcomingTasks.length === 0 ? (
                  <p className="text-body text-muted-foreground">No upcoming tasks.</p>
                ) : (
                  <ul className="space-y-2">
                    {stats.upcomingTasks.slice(0, 5).map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-3 p-3 rounded-md bg-muted/50">
                        <div className="min-w-0 flex items-center gap-2 flex-1">
                          <span className="text-body truncate">{task.title}</span>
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
                  </ul>
                )}
              </div>
            </div>
          </section>

          <section className="md:col-span-4 lg:col-span-4 mt-6 md:mt-0">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">Weekly Activity</h3>
                </div>
              </div>
              <div className="p-6">
                <div className="h-48 flex items-end gap-2">
                  {stats.dailyCompletions.map((day) => (
                    <div key={day.date} className="flex flex-col items-center gap-1.5 w-full" style={{ flex: 1 }}>
                      <div
                        className="rounded-t-md bg-primary"
                        style={{
                          height: `${(day.completed / Math.max(1, Math.max(...stats.dailyCompletions.map((d) => d.completed)))) * 100}%`,
                        }}
                      />
                      <span className="text-caption text-muted-foreground">{day.label}</span>
                    </div>
                  ))}
                </div>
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
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function StatCard({ title, value, icon }: { title: string; value: React.ReactNode; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-caption font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold text-foreground">{value}</span>
        </div>
      </CardContent>
      <CardFooter className="pt-4">
        <div className="flex items-center gap-2">
          {icon}
        </div>
      </CardFooter>
    </Card>
  );
}
