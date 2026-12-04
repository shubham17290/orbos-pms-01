'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useGoal, useTasks } from '@/hooks/use-planner-data';
import { computeGoalProgress } from '@/features/goals/utils/goal-progress';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { deleteGoal, createMilestone, updateMilestone, deleteMilestone } from '@backend/services/goals.service';
import { milestoneFormSchema, type MilestoneFormValues } from '@/lib/validations/planner';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { useRouter } from 'next/navigation';
import { notFound } from 'next/navigation';
import { Target, Plus, Edit, Trash2, CheckCircle2, Clock, Calendar, ArrowLeft } from 'lucide-react';
import type { Goal, Milestone, Task } from '@backend/types/planner';
import { cn } from '@/lib/utils';

export default function GoalDetailPage({ params, searchParams }: { params: { id: string }; searchParams: { [key: string]: string | string[] | undefined } }) {
  const { version, notifyDataChanged } = useDataRefresh();
  const goal = useGoal(params.id);
  // M2: progress is one shared rule (milestones-% -> linked-task-% -> manual),
  // so the detail page needs the tasks too — for the progress and the list.
  const tasks = useTasks();
  const [openEdit, setOpenEdit] = useState(false);
  const [openTask, setOpenTask] = useState(false);
  const [openMilestone, setOpenMilestone] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
  const [pendingDeleteMilestone, setPendingDeleteMilestone] = useState<Milestone | null>(null);
  const router = useRouter();

  if (goal.loading || tasks.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Goal" description="" />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  // M13: a transient load failure is not a 404 — show an error/retry panel.
  // Only a successful load with no goal is "not found".
  if (goal.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Goal" description="" />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load this goal.</p>
          <p className="text-sm">{goal.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  if (!goal.data) {
    notFound();
  }

  const g = goal.data;
  // M2: one shared progress rule — milestones-% -> linked-task-% -> manual.
  const goalProgress = computeGoalProgress(g, tasks.data ?? []).percent;
  const linkedTasks: Task[] = (tasks.data ?? []).filter(
    (t) => t.goalId === g.id && t.parentTaskId === null,
  );

  return (
    <>
      <GoalFormDialog open={openEdit} onOpenChange={setOpenEdit} goal={g} />
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} defaultGoalId={g.id} />
      <MilestoneFormDialog
        open={openMilestone}
        onOpenChange={(open) => {
          setOpenMilestone(open);
          if (!open) setEditingMilestone(null);
        }}
        goalId={g.id}
        milestone={editingMilestone}
      />
      {/* M10: milestone delete uses the shared ConfirmDialog, not window.confirm. */}
      <ConfirmDialog
        open={pendingDeleteMilestone !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteMilestone(null);
        }}
        title="Delete milestone?"
        description={
          pendingDeleteMilestone
            ? `Delete "${pendingDeleteMilestone.title}"? This cannot be undone.`
            : 'Delete this milestone? This cannot be undone.'
        }
        confirmLabel="Delete milestone"
        onConfirm={async () => {
          const milestone = pendingDeleteMilestone;
          if (!milestone) return;
          try {
            await deleteMilestone(milestone.id);
            notifyDataChanged();
            toast.success('Milestone deleted');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the milestone');
          }
        }}
      />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {/* Spec §4: breadcrumb navigation on detail pages. */}
            <Breadcrumb className="mb-2">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <a href="/goals" className="text-caption hover:text-foreground">My Goals</a>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="max-w-[16rem] truncate text-caption sm:max-w-xs">{g.title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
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
                    <span className="text-body font-medium text-foreground">{goalProgress}%</span>
                  </div>
                  <Progress value={goalProgress} className="h-3" />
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
                  <Button variant="outline" size="sm" onClick={() => { setEditingMilestone(null); setOpenMilestone(true); }}>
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
                      <div key={m.id} className="group flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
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
                        <div className="flex shrink-0 items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                          <Button variant="ghost" size="icon" className="focus-visible:opacity-100" onClick={(e) => { e.stopPropagation(); editMilestone(m); }} aria-label="Edit milestone">
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setPendingDeleteMilestone(m); }} aria-label="Delete milestone" className="text-muted-foreground hover:text-destructive focus-visible:opacity-100">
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
                {tasks.error ? (
                  <p className="text-sm text-destructive mb-3">
                    Could not load linked tasks: {tasks.error}
                  </p>
                ) : linkedTasks.length === 0 ? (
                  <p className="text-body text-muted-foreground mb-3">
                    No tasks linked to this goal yet.
                  </p>
                ) : (
                  <ul className="space-y-2 mb-3">
                    {linkedTasks.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                        <span className={cn('block min-w-0 flex-1 truncate text-body', t.status === 'completed' && 'text-muted-foreground line-through')}>
                          {t.title}
                        </span>
                        <span className="shrink-0 text-caption text-muted-foreground">
                          {t.status === 'completed' ? 'Done' : t.dueDate ? `Due ${t.dueDate}` : 'No due date'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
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
                      try {
                        await deleteGoal(g.id);
                        notifyDataChanged();
                        toast.success('Goal deleted');
                        router.push('/goals');
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Could not delete the goal');
                      }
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

  function editMilestone(m: Milestone) {
    setEditingMilestone(m);
    setOpenMilestone(true);
  }
}

function MilestoneFormDialog({ open, onOpenChange, goalId, milestone }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalId: string;
  milestone?: Milestone | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && (
          <MilestoneForm
            key={milestone?.id ?? 'new'}
            goalId={goalId}
            milestone={milestone ?? null}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MilestoneForm({ goalId, milestone, onDone }: { goalId: string; milestone: Milestone | null; onDone: () => void }) {
  const { notifyDataChanged } = useDataRefresh();
  const [saving, setSaving] = useState(false);
  const form = useForm<MilestoneFormValues>({
    resolver: zodResolver(milestoneFormSchema),
    defaultValues: {
      title: milestone?.title ?? '',
      dueDate: milestone?.dueDate ?? '',
    },
  });

  useEffect(() => {
    form.setFocus('title');
  }, [form]);

  const onSubmit = async (values: MilestoneFormValues) => {
    setSaving(true);
    try {
      if (milestone) {
        await updateMilestone(milestone.id, { title: values.title, dueDate: values.dueDate || null });
        toast.success('Milestone updated');
      } else {
        await createMilestone({ goalId, title: values.title, dueDate: values.dueDate || null });
        toast.success('Milestone added');
      }
      notifyDataChanged();
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the milestone');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{milestone ? 'Edit milestone' : 'New milestone'}</DialogTitle>
        <DialogDescription>
          {milestone ? 'Update the milestone details.' : 'Break the goal into a concrete step with an optional due date.'}
        </DialogDescription>
      </DialogHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Finish the first draft" autoComplete="off" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="dueDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Due date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : milestone ? 'Save changes' : 'Add milestone'}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
