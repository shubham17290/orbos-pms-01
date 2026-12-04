'use client';

import { useEffect, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useGoals, useTasks } from '@/hooks/use-planner-data';
import { fetchHabits, fetchHabitEntriesForHabits } from '@backend/services/habits.service';
import { fetchActivities } from '@backend/services/activity.service';
import { todayKey } from '@/lib/dates';
import { PageHeader } from '@/components/shared/page-header';
import { SectionHeader } from '@/components/shared/section-header';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BarChart3, CheckCircle2, Flame, Target } from 'lucide-react';
import type { Habit, HabitEntry } from '@backend/types/planner';
import {
  activitySummary,
  dailyCompletionSeries,
  goalOverview,
  habitConsistency,
  overdueStats,
  taskCompletionStats,
} from '@/features/insights/utils/insights-metrics';

const ACTIVITY_LABELS: Record<string, string> = {
  goal_created: 'Goals created',
  goal_completed: 'Goals completed',
  task_created: 'Tasks created',
  task_completed: 'Tasks completed',
  habit_completed: 'Habit check-ins',
  routine_completed: 'Routines completed',
};

export default function InsightsPage() {
  const { notifyDataChanged } = useDataRefresh();
  const goals = useGoals();
  const tasks = useTasks();
  const today = todayKey();
  const windowDays = 30;

  const [habits, setHabits] = useState<Habit[]>([]);
  const [entriesByHabit, setEntriesByHabit] = useState<Record<string, HabitEntry[]>>({});
  const [activity, setActivity] = useState<Array<{ type: string; createdAt: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [hs, acts] = await Promise.all([
          fetchHabits().catch(() => [] as Habit[]),
          fetchActivities({ limit: 500 }).catch(() => []),
        ]);
        if (!active) return;
        setHabits(hs);
        setActivity(acts.map((a) => ({ type: a.type, createdAt: a.createdAt })));
        // One batched entries load (covers the consistency window; the
        // service returns each habit's full entry history).
        const grouped = await fetchHabitEntriesForHabits(hs.map((h) => h.id));
        if (!active) return;
        setEntriesByHabit(grouped);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [notifyDataChanged, today]);

  const taskStats = taskCompletionStats(tasks.data ?? [], today, windowDays);
  const overdue = overdueStats(tasks.data ?? [], today);
  const goalsOverview = goalOverview(goals.data ?? [], tasks.data ?? [], today, windowDays);
  const consistency = habitConsistency(habits, entriesByHabit, today, windowDays);
  const series = dailyCompletionSeries(tasks.data ?? [], today, windowDays);
  const activities = activitySummary(activity, today, windowDays);

  const hasAnyData =
    (goals.data?.length ?? 0) > 0 || (tasks.data?.length ?? 0) > 0 || habits.length > 0;

  const showSkeleton = loading && habits.length === 0 && (goals.loading || tasks.loading);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        description="What your own records say about the last 30 days — every metric's definition is written out; nothing is estimated."
      />

      {showSkeleton ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="space-y-3 p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !hasAnyData ? (
        <EmptyState
          icon={BarChart3}
          title="No data to analyze yet"
          description="Insights are computed from your own goals, tasks, habits and activity history. Create a few and this page will tell you the real story."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={<CheckCircle2 className="h-5 w-5" />} title="Completion rate (30d)" value={`${taskStats.completionRate}%`} />
            <StatCard icon={<Activity className="h-5 w-5" />} title="Overdue tasks" value={overdue.count} />
            <StatCard icon={<Target className="h-5 w-5" />} title="Avg active goal progress" value={`${goalsOverview.averageActiveProgress}%`} />
            <StatCard
              icon={<Flame className="h-5 w-5" />}
              title="Habit check-ins (30d)"
              value={consistency.reduce((sum, h) => sum + h.completed, 0)}
            />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <SectionHeader
                title="Daily task completions — last 30 days"
                icon={<BarChart3 className="section-title-icon" />}
                action={<span className="text-caption text-muted-foreground">by completed date</span>}
              />
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} interval={4} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <ChartTooltip
                    contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="count" name="Tasks completed" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <SectionHeader title="Habit consistency (30 days)" icon={<Flame className="section-title-icon" />} />
              </CardHeader>
              <CardContent className="space-y-4">
                {consistency.length === 0 ? (
                  <p className="text-body text-muted-foreground">
                    No habits yet — consistency measures completed check-ins against the days each habit actually applies to.
                  </p>
                ) : (
                  consistency.map((h) => (
                    <div key={h.habitId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 flex-1 truncate text-body font-medium">{h.habitName}</span>
                        <span className="shrink-0 text-caption text-muted-foreground">
                          {h.completed}/{h.applicable} applicable days · {h.percent}%
                        </span>
                      </div>
                      <Progress value={h.percent} />
                    </div>
                  ))
                )}
                <p className="text-caption text-muted-foreground">
                  Definition: completed check-ins ÷ days the habit applied (daily = every day since it started; weekly = only target weekdays) inside the window.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <SectionHeader title="Activity history (30 days)" icon={<Activity className="section-title-icon" />} />
              </CardHeader>
              <CardContent className="space-y-4">
                {activities.length === 0 ? (
                  <p className="text-body text-muted-foreground">No recorded activity in the last 30 days.</p>
                ) : (
                  <ul className="space-y-2">
                    {activities.map((a) => (
                      <li key={a.type} className="flex items-center justify-between gap-3">
                        <span className="text-body">{ACTIVITY_LABELS[a.type] ?? a.type}</span>
                        <Badge variant="secondary">{a.count}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-caption text-muted-foreground">
                  Counts come straight from your activity history — the same records shown on the Activity page.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <SectionHeader title="Definitions" icon={<Target className="section-title-icon" />} />
            </CardHeader>
            <CardContent className="space-y-1.5 text-caption text-muted-foreground">
              <p>
                <strong className="text-foreground">Completion rate</strong> = completed-in-window ÷ (completed-in-window + currently open). Cancelled tasks are excluded (not pending work).
              </p>
              <p>
                <strong className="text-foreground">Overdue</strong> = open tasks whose due date is before today (subtasks excluded — the parent tracks them).
              </p>
              <p>
                <strong className="text-foreground">Avg active goal progress</strong> = mean of each non-finished goal&rsquo;s derived progress (milestones-% → linked-task-% → manual — the one shared rule).
              </p>
              <p>All figures come from your own records; the app never estimates or fabricates a productivity score.</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
