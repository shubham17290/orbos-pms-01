'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useGoal } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { deleteGoal, updateGoal, createMilestone, updateMilestone, deleteMilestone } from '@backend/services/goals.service';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { useRouter } from 'next/navigation';
import { notFound } from 'next/navigation';
import { Target, Plus, Edit, Trash2, CheckCircle2, Clock, Calendar, ArrowLeft } from 'lucide-react';
import type { Goal } from '@backend/types/planner';
import { cn } from '@/lib/utils';

export default function GoalDetailPage({ params, searchParams }: { params: { id: string }; searchParams: { [key: string]: string | string[] | undefined } }) {
  const { version, notifyDataChanged } = useDataRefresh();
  const goal = useGoal(params.id);
  const [openEdit, setOpenEdit] = useState(false);
  const [openTask, setOpenTask] = useState(false);
  const [openMilestone, setOpenMilestone] = useState(false);
  const router = useRouter();

  if (goal.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Goal" description="" />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (goal.error || !goal.data) {
    notFound();
  }

  const g = goal.data;
  const milestoneProgress = g.milestones.length > 0
    ? Math.round((g.milestones.filter((m) => m.completed).length / g.milestones.length) * 100)
    : g.progress;

  return (
    <>
      <GoalFormDialog open={openEdit} onOpenChange={setOpenEdit} goal={g} />
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} defaultGoalId={g.id} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) {
                  router.back();
                } else {
                  router.push('/goals');
                }
              }}
              className="inline-flex items-center text-caption text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden /> Back
            </button>
            <h1 className={cn('font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground', g.status === 'completed' && 'text-muted-foreground')}>
              {g.title}
            </h1>
            <p className="mt-1 text-body text-muted-foreground">{g.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenEdit(true)} className="gap-1.5 sm:px-4">
              <Edit className="h-4 w-4" aria-hidden /> Edit
            </Button>
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> Add task
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <section className="md:col-span-8 lg:col-span-8">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="p-6">
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <Badge variant={g.priority === 'urgent' ? 'destructive' : g.priority === 'high' ? 'default' : 'outline'}>
                    {g.priority.charAt(0).toUpperCase() + g.priority.slice(1)} priority
                  </Badge>
                  <Badge variant="secondary">
                    {g.category.replace(/_/g, ' ')}
                  </Badge>
                  {g.status === 'completed' && (
                    <Badge variant="secondary">Completed</Badge>
                  )}
                  {g.status === 'archived' && (
                    <Badge variant="outline">Archived</Badge>
                  )}
                </div>
                <div className="flex items-center gap-4 text-caption text-muted-foreground mb-6">
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" aria-hidden />
                    <span>{g.startDate ? `Started: ${g.startDate}` : 'No start date'}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" aria-hidden />
                    <span>{g.targetDate ? `Target: ${g.targetDate}` : 'No target date'}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-body font-medium text-foreground">Progress</span>
                    <span className="text-body font-medium text-foreground">{milestoneProgress}%</span>
                  </div>
                  <Progress value={milestoneProgress} className="h-3" />
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-muted-foreground" />
                    <h3 className="text-heading font-semibold text-foreground">Milestones</h3>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setOpenMilestone(true)}>
                    <Plus className="h-4 w-4" aria-hidden /> Add milestone
                  </Button>
                </div>
              </div>
              <div className="p-6">
                {g.milestones.length === 0 ? (
                  <p className="text-body text-muted-foreground">No milestones yet. Add your first milestone to break this goal into steps.</p>
                ) : (
                  <ul className="space-y-3">
                    {g.milestones.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={m.completed}
                            onChange={() => toggleMilestone(m.id, !m.completed)}
                            className="h-5 w-5 shrink-0 mt-0.5"
                            aria-label={`Mark "${m.title}" as ${m.completed ? 'incomplete' : 'complete'}`}
                          />
                          <div className="min-w-0">
                            <span className={cn('block truncate text-body', m.completed && 'text-muted-foreground line-through')}>
                              {m.title}
                            </span>
                            {m.dueDate && (
                              <span className="text-caption text-muted-foreground">Due: {m.dueDate}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); editMilestone(m); }} aria-label="Edit milestone">
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); deleteMilestoneConfirmed(m.id); }} aria-label="Delete milestone" className="text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          <section className="md:col-span-4 lg:col-span-4">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <h3 className="text-heading font-semibold text-foreground">Linked tasks</h3>
              </div>
              <div className="p-6">
                <p className="text-caption text-muted-foreground text-sm mb-3">
                  Tasks associated with this goal roll up into its progress.
                </p>
                <Button variant="outline" onClick={() => setOpenTask(true)} className="w-full gap-1.5">
                  <Plus className="h-4 w-4" aria-hidden /> Create linked task
                </Button>
              </div>
            </div>

            <div className="mt-4 rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <h3 className="text-heading font-semibold text-foreground">Actions</h3>
              </div>
              <div className="p-6 space-y-3">
                <Button variant="outline" onClick={() => setOpenEdit(true)} className="w-full gap-1.5">
                  <Edit className="h-4 w-4" aria-hidden /> Edit goal details
                </Button>
                <Button
                  variant="destructive"
                  onClick={async () => {
                    if (window.confirm('Delete this goal and all its milestones?')) {
                      await deleteGoal(g.id);
                      notifyDataChanged();
                      toast.success('Goal deleted');
                      router.push('/goals');
                    }
                  }}
                  className="w-full gap-1.5"
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> Delete goal
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );

  function toggleMilestone(id: string, completed: boolean) {
    updateMilestone(id, { completed }).then(() => {
      notifyDataChanged();
    }).catch((err) => {
      toast.error(err instanceof Error ? err.message : 'Could not update milestone');
    });
  }

  function editMilestone(m: { id: string; title: string; dueDate: string | null }) {
    const title = window.prompt('Edit milestone title', m.title);
    if (title !== null && title.trim()) {
      updateMilestone(m.id, { title: title.trim() }).then(() => {
        notifyDataChanged();
      }).catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Could not update milestone');
      });
    }
  }

  async function deleteMilestoneConfirmed(id: string) {
    if (window.confirm('Delete this milestone?')) {
      await deleteMilestone(id);
      notifyDataChanged();
      toast.success('Milestone deleted');
    }
  }
}
