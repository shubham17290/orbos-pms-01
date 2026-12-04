'use client';

import { CalendarDays, Repeat, ChevronRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { dueLabel } from '@/features/tasks/utils/task-query';
import { TASK_STATUSES } from '@backend/constants/planner';
import { cn } from '@/lib/utils';
import type { Task, TaskStatus } from '@backend/types/planner';

interface TaskKanbanProps {
  tasks: Task[];
  today: string;
  goalTitles: Map<string, string>;
  onMove: (task: Task, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const COLUMN_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-muted-foreground',
  in_progress: 'bg-primary',
  completed: 'bg-success',
  cancelled: 'bg-destructive',
};

export function TaskKanban({ tasks, today, goalTitles, onMove, onEdit, onDelete }: TaskKanbanProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-4">
      {TASK_STATUSES.map((column) => {
        const columnTasks = tasks.filter((t) => t.status === column.value);
        return (
          <section key={column.value} aria-label={column.label} className="flex min-h-[240px] flex-col rounded-lg bg-muted/60 p-3">
            <header className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', COLUMN_STYLES[column.value])} aria-hidden />
                <h3 className="text-body font-semibold text-foreground">{column.label}</h3>
              </div>
              <span className="rounded-full bg-card px-2 py-0.5 text-caption font-medium text-muted-foreground">{columnTasks.length}</span>
            </header>
            <ul className="space-y-2">
              {columnTasks.map((task) => {
                const due = dueLabel(task, today);
                const goalTitle = task.goalId ? goalTitles.get(task.goalId) : undefined;
                return (
                  <li key={task.id} className="rounded-md border border-border bg-card p-3 shadow-card transition-shadow hover:shadow-md">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(task)}
                        className="min-w-0 text-left text-body font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                      >
                        <span className="line-clamp-2">{task.title}</span>
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="-mr-1 -mt-1 h-7 w-7 shrink-0" aria-label={`Actions for ${task.title}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel>Move to</DropdownMenuLabel>
                          {TASK_STATUSES.filter((s) => s.value !== task.status).map((s) => (
                            <DropdownMenuItem key={s.value} onSelect={() => onMove(task, s.value)} className="gap-2">
                              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden /> {s.label}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => onEdit(task)} className="gap-2">
                            <Pencil className="h-4 w-4" aria-hidden /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onDelete(task)} className="gap-2 text-destructive focus:text-destructive">
                            <Trash2 className="h-4 w-4" aria-hidden /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                      <PriorityBadge priority={task.priority} />
                      {due && (
                        <span className={cn('inline-flex items-center gap-1', due.overdue && task.status !== 'completed' && 'text-destructive')}>
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                          {due.label}
                        </span>
                      )}
                      {goalTitle && <span className="block max-w-full truncate">{goalTitle}</span>}
                      {task.recurrence && (
                        <span className="inline-flex items-center gap-1" title={`Repeats ${task.recurrence}`}>
                          <Repeat className="h-3.5 w-3.5" aria-hidden />
                          Repeats {task.recurrence}
                        </span>
                      )}
                      <Badge variant="outline" className="font-medium">
                        {task.category}
                      </Badge>
                    </div>
                  </li>
                );
              })}
              {columnTasks.length === 0 && (
                <li className="rounded-md border border-dashed border-border px-3 py-6 text-center text-caption text-muted-foreground">
                  No tasks here
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
