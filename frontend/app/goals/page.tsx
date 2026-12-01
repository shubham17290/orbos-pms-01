'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useGoals, useTasks } from '@/hooks/use-planner-data';
import { computeGoalProgress } from '@/features/goals/utils/goal-progress';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Plus, List, Target, Trash2 } from 'lucide-react';
import { GOAL_CATEGORIES, GOAL_STATUSES } from '@backend/constants/planner';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceScopes } from '@/lib/resource-keys';
import { toast } from 'sonner';
import { deleteGoal, updateGoal } from '@backend/services/goals.service';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import type { Goal, Task } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Progress } from '@/components/ui/progress';

export default function GoalsListPage() {
  const { version, notifyDataChanged, invalidate } = useDataRefresh();
  const goals = useGoals();
  // M2: progress is one shared rule (milestones-% -> linked-task-% -> manual),
  // so the list needs the tasks too — computeGoalProgress falls back to them.
  const tasks = useTasks();
  const [openGoal, setOpenGoal] = useState(false);
  const [filterCategory, setFilterCategory] = useState<'all' | string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  if ((goals.loading && !goals.data) || (tasks.loading && !tasks.data)) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Goals" description="Manage your long-term goals and track progress." />
        <div role="status" aria-live="polite" className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <span className="sr-only">Loading…</span>
          <div aria-hidden="true" className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (goals.error || tasks.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Goals" description="Manage your long-term goals and track progress." />
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load goals.</p>
          <p className="text-sm">{goals.error ?? tasks.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const goalList = (goals.data ?? []).filter((g) => {
    if (filterCategory !== 'all' && g.category !== filterCategory) return false;
    if (filterStatus !== 'all' && g.status !== filterStatus) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <>
      <GoalFormDialog open={openGoal} onOpenChange={setOpenGoal} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">My Goals</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Organize your ambitions, set milestones, and track progress toward what matters.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenGoal(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New goal
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden">
          <CardHeader className="pb-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search goals..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-caption font-medium text-muted-foreground">Category</label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as 'all' | string)}
                  className="h-10 rounded-md border border-border bg-muted/50 px-3 text-body text-foreground transition-colors hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">All categories</option>
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-caption font-medium text-muted-foreground">Status</label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'all' | string)}
                  className="h-10 rounded-md border border-border bg-muted/50 px-3 text-body text-foreground transition-colors hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">All statuses</option>
                  {GOAL_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <GoalsListView goals={goalList} tasks={tasks.data ?? []} onCreate={() => setOpenGoal(true)} onDelete={async (id) => { try { await deleteGoal(id); invalidate([resourceScopes.goals, resourceScopes.tasks, resourceScopes.activity]); toast.success('Goal deleted'); } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not delete the goal'); } }} onToggleStatus={async (id, status) => { try { await updateGoal(id, { status } as any); invalidate([resourceScopes.goals, resourceScopes.activity]); } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not update the goal'); } }} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function GoalsListView({ goals, tasks, onCreate, onDelete, onToggleStatus }: { goals: Goal[]; tasks: Task[]; onCreate: () => void; onDelete: (id: string) => void; onToggleStatus: (id: string, status: string) => void }) {
  if (goals.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="No goals match your filters"
        description="Try adjusting your filters or create a new goal."
        action={
          <Button variant="outline" size="sm" onClick={onCreate}>Create goal</Button>
        }
      />
    );
  }

  return (
    <ul className="divide-y divide-border">
      {goals.map((goal) => {
        // M2: one shared progress rule — milestones-% -> linked-task-% -> manual.
        const progress = computeGoalProgress(goal, tasks).percent;
        return (
          <li key={goal.id} className="p-4 hover:bg-secondary/50 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-col gap-1">
                <Link
                  href={`/goals/${goal.id}`}
                  className={cn('text-body font-medium truncate hover:underline', goal.status === 'completed' && 'text-muted-foreground line-through')}
                >
                  {goal.title}
                </Link>
                <p className="text-caption text-muted-foreground truncate">{goal.description}</p>
                <div className="flex items-center gap-2 text-caption text-muted-foreground">
                  <span>{goal.category.replace(/_/g, ' ')}</span>
                  <span>·</span>
                  <span>{goal.targetDate ? `Target: ${goal.targetDate}` : 'No target date'}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Progress value={progress} className="h-2.5 w-32" />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onToggleStatus(goal.id, goal.status === 'completed' ? 'active' : 'completed')}
                  aria-label={goal.status === 'completed' ? 'Reopen goal' : 'Mark goal complete'}
                >
                  {goal.status === 'completed' ? 'Reopen' : 'Complete'}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(goal.id)}
                  aria-label={`Delete goal ${goal.title}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
