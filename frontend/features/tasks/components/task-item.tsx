'use client';

import { CalendarDays, MoreHorizontal, Pencil, Target, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { dueLabel } from '@/features/tasks/utils/task-query';
import { cn } from '@/lib/utils';
import { memo } from 'react';
import type { Task } from '@backend/types/planner';

export interface TaskItemActions {
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

interface TaskItemProps extends TaskItemActions {
  task: Task;
  today: string;
  goalTitle?: string;
  subtaskProgress?: { done: number; total: number };
}

export const TaskItem = memo(function TaskItem({ task, today, goalTitle, subtaskProgress, onToggle, onEdit, onDelete }: TaskItemProps) {
  const done = task.status === 'completed';
  const due = dueLabel(task, today);

  return (
    <li className="group flex items-start gap-3 rounded-lg border border-border bg-card p-4 shadow-card transition-all duration-150 hover:-translate-y-px hover:border-primary/30 hover:shadow-md sm:items-center">
      <div className="pt-0.5 sm:pt-0">
        <Checkbox
          checked={done}
          onCheckedChange={() => onToggle(task)}
          aria-label={`Mark "${task.title}" as ${done ? 'to do' : 'completed'}`}
          className="h-5 w-5"
        />
      </div>

      <button
        type="button"
        onClick={() => onEdit(task)}
        className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn('block truncate text-body font-medium text-foreground', done && 'text-muted-foreground line-through')}>
          {task.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
          {due && (
            <span className={cn('inline-flex items-center gap-1', due.overdue && !done && 'font-medium text-destructive')}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {due.label}
            </span>
          )}
          {goalTitle && (
            <span className="inline-flex max-w-[200px] items-center gap-1">
              <Target className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="block truncate">{goalTitle}</span>
            </span>
          )}
          {subtaskProgress && subtaskProgress.total > 0 && (
            <span>
              {subtaskProgress.done}/{subtaskProgress.total} subtasks
            </span>
          )}
          <Badge variant="outline" className="font-medium">
            {task.category}
          </Badge>
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-2">
        <PriorityBadge priority={task.priority} className="hidden sm:inline-flex" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${task.title}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(task)} className="gap-2">
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onDelete(task)} className="gap-2 text-destructive focus:text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
});
