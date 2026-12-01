'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceScopes } from '@/lib/resource-keys';
import { useTasks } from '@/hooks/use-planner-data';
import { quickTaskSchema, type QuickTaskValues } from '@/lib/validations/planner';
import { createTask, deleteTask, updateTask } from '@backend/services/tasks.service';
import type { Task } from '@backend/types/planner';
import { cn } from '@/lib/utils';

export function SubtaskList({ parent }: { parent: Task }) {
  const { invalidate } = useDataRefresh();
  const tasks = useTasks();
  const subtasks = (tasks.data ?? []).filter((t) => t.parentTaskId === parent.id);
  const completedCount = subtasks.filter((s) => s.status === 'completed').length;
  const form = useForm<QuickTaskValues>({
    resolver: zodResolver(quickTaskSchema),
    defaultValues: { title: '' },
  });

  const addSubtask = async (values: QuickTaskValues) => {
    try {
      await createTask({
        title: values.title,
        description: '',
        status: 'todo',
        priority: parent.priority,
        category: parent.category,
        dueDate: null,
        dueTime: null,
        goalId: parent.goalId,
        parentTaskId: parent.id,
      });
      form.reset({ title: '' });
      invalidate([resourceScopes.tasks, resourceScopes.activity]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add the subtask');
    }
  };

  const toggleSubtask = async (subtask: Task) => {
    const nextStatus = subtask.status === 'completed' ? 'todo' : 'completed';
    try {
      await updateTask(subtask.id, { status: nextStatus });
      invalidate([resourceScopes.tasks, resourceScopes.activity]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the subtask');
    }
  };

  const removeSubtask = async (subtask: Task) => {
    try {
      await deleteTask(subtask.id);
      toast.success('Subtask deleted');
      invalidate([resourceScopes.tasks, resourceScopes.activity]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the subtask');
    }
  };

  return (
    <section aria-labelledby="subtasks-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 id="subtasks-heading" className="text-body font-semibold text-foreground">
          Subtasks
        </h3>
        {subtasks.length > 0 && (
          <span className="text-caption text-muted-foreground">
            {completedCount} of {subtasks.length} done
          </span>
        )}
      </div>

      {tasks.error && <p className="text-caption text-destructive">Could not load subtasks.</p>}

      {subtasks.length > 0 && (
        <ul className="space-y-1">
          {subtasks.map((subtask) => {
            const done = subtask.status === 'completed';
            return (
              <li key={subtask.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-secondary">
                <Checkbox
                  id={`subtask-${subtask.id}`}
                  checked={done}
                  onCheckedChange={() => toggleSubtask(subtask)}
                  aria-label={`Mark "${subtask.title}" as ${done ? 'to do' : 'done'}`}
                />
                <label
                  htmlFor={`subtask-${subtask.id}`}
                  className={cn('min-w-0 flex-1 cursor-pointer truncate text-body', done && 'text-muted-foreground line-through')}
                >
                  {subtask.title}
                </label>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-100 text-muted-foreground hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  onClick={() => removeSubtask(subtask)}
                  aria-label={`Delete subtask ${subtask.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(addSubtask)} className="flex items-start gap-2" noValidate>
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem className="flex-1 space-y-1">
                <FormControl>
                  <Input placeholder="Add a subtask" aria-label="Subtask title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" variant="secondary" className="gap-1.5" disabled={form.formState.isSubmitting}>
            <Plus className="h-4 w-4" aria-hidden />
            Add
          </Button>
        </form>
      </Form>
      {subtasks.length > 0 && completedCount === subtasks.length && (
        <p className="flex items-center gap-1.5 text-caption text-success">
          <Check className="h-3.5 w-3.5" aria-hidden /> All subtasks are done
        </p>
      )}
    </section>
  );
}
