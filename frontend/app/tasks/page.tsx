'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTasks, useGoals } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Plus, List, Kanban, CheckSquare, Pencil } from 'lucide-react';
import { todayKey } from '@/lib/dates';
import { PRIORITIES, TASK_STATUSES, DEFAULT_TASK_CATEGORIES } from '@backend/constants/planner';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceScopes } from '@/lib/resource-keys';
import { toast } from 'sonner';
import { deleteTask, updateTask } from '@backend/services/tasks.service';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { TaskKanban } from '@/features/tasks/components/task-kanban';
import type { Task } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/shared/empty-state';

export default function TasksPage() {
  return (
    <Suspense fallback={<p className="py-8 text-center text-caption text-muted-foreground">Loading…</p>}>
      <TasksPageContent />
    </Suspense>
  );
}

function TasksPageContent() {
  const { version, notifyDataChanged, invalidate } = useDataRefresh();
  const tasks = useTasks();
  const goals = useGoals();
  // M6: the global search deep-links here as /tasks?task=<id> — read it so
  // the linked task is shown and highlighted instead of being ignored.
  const searchParams = useSearchParams();
  const highlightTaskId = searchParams.get('task');
  const [openTask, setOpenTask] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [view, setView] = useState<'list' | 'kanban'>('list');
  const [filterView, setFilterView] = useState<'all' | 'today' | 'upcoming' | 'overdue' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Scroll the deep-linked task into view once the list has loaded.
  useEffect(() => {
    if (highlightTaskId && !tasks.loading && (tasks.data ?? []).some((t) => t.id === highlightTaskId)) {
      document.getElementById(`task-${highlightTaskId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightTaskId, tasks.loading, tasks.data]);

  if ((tasks.loading && !tasks.data) || (goals.loading && !goals.data)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Tasks" description="Manage your daily tasks and to-dos." />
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
        <PageHeader title="Tasks" description="Manage your daily tasks and to-dos." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load tasks.</p>
          <p className="text-sm">{tasks.error ?? goals.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const today = todayKey();
  const taskList = (tasks.data ?? []).filter((t) => t.parentTaskId === null).filter((t) => {
    // The deep-linked task is always shown, whatever filter is active.
    if (highlightTaskId && t.id === highlightTaskId) return true;
    if (filterView === 'today' && !(t.dueDate === today && t.status !== 'completed')) return false;
    if (filterView === 'upcoming' && !(t.dueDate !== null && t.dueDate > today && t.status !== 'completed')) return false;
    if (filterView === 'overdue' && !(t.dueDate !== null && t.dueDate < today && t.status !== 'completed')) return false;
    if (filterView === 'completed' && t.status !== 'completed') return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    }
    return true;
  });

  const goalTitles = new Map((goals.data ?? []).map((g) => [g.id, g.title]));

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
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Tasks</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Capture what needs doing, set priorities, and track progress one task at a time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New task
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden">
          <CardHeader className="pb-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                />
              </div>
              <ViewFilter
                value={filterView}
                onChange={(v) => setFilterView(v as any)}
              />
              <div className="flex items-center gap-2">
                <span className="text-caption text-muted-foreground">View</span>
                <div className="inline-flex" role="group">
                  <Button variant={view === 'list' ? 'default' : 'outline'} size="sm" onClick={() => setView('list')} aria-label="List view">
                    <List className="h-4 w-4" />
                  </Button>
                  <Button variant={view === 'kanban' ? 'default' : 'outline'} size="sm" onClick={() => setView('kanban')} aria-label="Kanban view">
                    <Kanban className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {view === 'list' ? (
              <TasksListView tasks={taskList} goalTitles={goalTitles} highlightTaskId={highlightTaskId} onCreate={() => setOpenTask(true)} onToggle={async (id, status) => { try { await updateTask(id, { status } as any); invalidate([resourceScopes.tasks, resourceScopes.activity]); } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not update task'); } }} onEdit={(task) => setEditingTask(task)} onDelete={async (id) => { try { await deleteTask(id); invalidate([resourceScopes.tasks, resourceScopes.activity]); toast.success('Task deleted'); } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not delete task'); } }} />
            ) : (
              <TaskKanban tasks={taskList} today={today} goalTitles={goalTitles} onMove={(task, status) => { updateTask(task.id, { status } as any).then(() => invalidate([resourceScopes.tasks, resourceScopes.activity])).catch((err) => toast.error(err instanceof Error ? err.message : 'Could not move task')); }} onEdit={(task) => setEditingTask(task)} onDelete={(task) => { deleteTask(task.id).then(() => { invalidate([resourceScopes.tasks, resourceScopes.activity]); toast.success('Task deleted'); }).catch((err) => toast.error(err instanceof Error ? err.message : 'Could not delete task')); }} />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ViewFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const options = [
    { value: 'all', label: 'All tasks' },
    { value: 'today', label: 'Today' },
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'completed', label: 'Completed' },
  ];
  return (
    <div className="flex flex-col gap-1">
      <label className="text-caption font-medium text-muted-foreground">Filter</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as any)}
        className="h-10 rounded-md border border-border bg-muted/50 px-3 text-body text-foreground transition-colors hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function TasksListView({ tasks, goalTitles, highlightTaskId, onCreate, onToggle, onEdit, onDelete }: { tasks: Task[]; goalTitles: Map<string, string>; highlightTaskId: string | null; onCreate: () => void; onToggle: (id: string, status: string) => void; onEdit: (t: Task) => void; onDelete: (id: string) => void }) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={CheckSquare}
        title="No tasks match your filters"
        description="Try adjusting your filters or create a new task."
        action={
          <Button variant="outline" size="sm" onClick={onCreate}>Create task</Button>
        }
      />
    );
  }

  return (
    <ul className="divide-y divide-border">
      {tasks.map((task) => {
        const done = task.status === 'completed';
        const goalTitle = task.goalId ? goalTitles.get(task.goalId) : undefined;
        const highlighted = highlightTaskId !== null && task.id === highlightTaskId;
        return (
          <li key={task.id} id={`task-${task.id}`} className={cn('p-3 hover:bg-secondary/50 transition-colors', highlighted && 'bg-primary/10 ring-2 ring-primary rounded-lg')}>
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={done}
                onChange={() => onToggle(task.id, done ? 'todo' : 'completed')}
                className="h-5 w-5 shrink-0 mt-0.5"
                aria-label={`Mark "${task.title}" as ${done ? 'to do' : 'completed'}`}
              />
              <div className="flex-1 min-w-0">
                <h4 className={cn('text-body font-medium truncate', done && 'text-muted-foreground line-through')}>
                  {task.title}
                </h4>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted-foreground">
                  {task.dueDate && (
                    <span className="inline-flex items-center gap-1">
                      <time className={done ? 'text-muted-foreground' : 'text-foreground'}>{task.dueDate}</time>
                    </span>
                  )}
                  {goalTitle && (
                    <span className="inline-flex items-center gap-1 max-w-[200px]">
                      <span className="block truncate">{goalTitle}</span>
                    </span>
                  )}
                  <span className="font-medium">{task.category}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium', done ? 'bg-secondary text-secondary-foreground' : { urgent: 'bg-destructive/15 text-destructive', high: 'bg-warning/15 text-warning', medium: 'bg-accent text-accent-foreground', low: 'bg-secondary text-secondary-foreground' }[task.priority] ?? 'bg-secondary text-secondary-foreground')}>
                  {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                </span>
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  className="h-7 w-7 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                  aria-label="Edit task"
                >
                  <Pencil className="h-3.5 w-3.5 mx-auto" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  className="h-7 w-7 rounded-md text-muted-foreground hover:bg-secondary hover:text-destructive transition-colors"
                  aria-label="Delete task"
                >
                  ×
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
