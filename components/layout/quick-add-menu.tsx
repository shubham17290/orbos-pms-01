'use client';

import { useState } from 'react';
import { CheckSquare, Plus, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';

export function QuickAddMenu() {
  const [taskOpen, setTaskOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="gap-1.5 px-3 sm:px-4" aria-label="Quick add">
            <Plus className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Quick add</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>Create new</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setTaskOpen(true)} className="gap-2">
            <CheckSquare className="h-4 w-4 text-muted-foreground" aria-hidden />
            New task
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setGoalOpen(true)} className="gap-2">
            <Target className="h-4 w-4 text-muted-foreground" aria-hidden />
            New goal
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <TaskFormDialog open={taskOpen} onOpenChange={setTaskOpen} />
      <GoalFormDialog open={goalOpen} onOpenChange={setGoalOpen} />
    </>
  );
}
