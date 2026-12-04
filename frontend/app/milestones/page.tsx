'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Flag, ChevronRight, CircleDashed, CheckCircle2, CalendarClock } from 'lucide-react';
import { useGoals } from '@/hooks/use-planner-data';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { PageHeader } from '@/components/shared/page-header';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { updateMilestone } from '@backend/services/goals.service';
import { formatDateKey, todayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  filterMilestones,
  flattenMilestones,
  milestoneStats,
  sortMilestones,
  type MilestoneFilter,
  type MilestoneWithGoal,
} from '@/features/milestones/utils/milestones-overview';

const FILTERS: Array<{ id: MilestoneFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
  { id: 'overdue', label: 'Overdue' },
];

export default function MilestonesPage() {
  const { notifyDataChanged } = useDataRefresh();
  const goals = useGoals();
  const [filter, setFilter] = useState<MilestoneFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const milestones = useMemo(() => sortMilestones(flattenMilestones(goals.data ?? [])), [goals.data]);
  const today = todayKey();
  const stats = useMemo(() => milestoneStats(milestones, today), [milestones, today]);
  const visible = useMemo(() => filterMilestones(milestones, filter, today), [milestones, filter, today]);

  async function toggle(milestone: MilestoneWithGoal) {
    setBusyId(milestone.id);
    try {
      await updateMilestone(milestone.id, { completed: !milestone.completed });
      notifyDataChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the milestone');
    } finally {
      setBusyId(null);
    }
  }

  if (goals.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Milestones" description="Every milestone across your goals, in one place." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (goals.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Milestones" description="Every milestone across your goals, in one place." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load milestones.</p>
          <p className="text-sm">{goals.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Milestones"
        description="Every milestone across your goals, in one place. Completing one updates the goal's progress."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total" value={stats.total} icon={<Flag className="h-4 w-4" />} />
        <StatCard title="Pending" value={stats.pending} icon={<CircleDashed className="h-4 w-4" />} />
        <StatCard title="Completed" value={stats.completed} icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard title="Overdue" value={stats.overdue} icon={<CalendarClock className="h-4 w-4" />} />
      </div>

      <div className="flex items-center gap-2">
        {FILTERS.map((option) => (
          <Button
            key={option.id}
            variant={filter === option.id ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter(option.id)}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {milestones.length === 0 ? (
        <EmptyState
          icon={Flag}
          title="No milestones yet"
          description="Break a goal into milestones to see them here."
          action={
            <Link href="/goals" className="inline-block">
              <Button size="sm">Go to My Goals</Button>
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-body text-muted-foreground">
            No milestones match this filter.
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2">
          {visible.map((milestone) => {
            const overdue = !milestone.completed && milestone.dueDate !== null && milestone.dueDate < today;
            return (
              <li key={milestone.id}>
                <Card className={cn('p-4', overdue && 'border-destructive/40')}>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={milestone.completed}
                      disabled={busyId === milestone.id}
                      onChange={() => toggle(milestone)}
                      className="h-5 w-5 shrink-0"
                      aria-label={`Mark "${milestone.title}" as ${milestone.completed ? 'pending' : 'completed'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className={cn('text-body font-medium truncate', milestone.completed && 'text-muted-foreground line-through')}>
                        {milestone.title}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                        <Link href={`/goals/${milestone.goalId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                          {milestone.goalTitle} <ChevronRight className="h-3 w-3" />
                        </Link>
                        {milestone.dueDate && (
                          <span className={overdue ? 'font-medium text-destructive' : undefined}>
                            Due {formatDateKey(milestone.dueDate, 'MMM d, yyyy')}
                          </span>
                        )}
                        {overdue && <Badge variant="destructive" className="text-[10px]">Overdue</Badge>}
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
