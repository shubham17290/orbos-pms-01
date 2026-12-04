'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_TASK_CATEGORIES, PRIORITIES, TASK_STATUSES } from '@backend/constants/planner';
import { taskFormSchema, type TaskFormValues } from '@/lib/validations/planner';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useGoals } from '@/hooks/use-planner-data';
import { createTask, updateTask, type TaskInput } from '@backend/services/tasks.service';
import { SubtaskList } from '@/features/tasks/components/subtask-list';
import type { Task } from '@backend/types/planner';

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  defaultGoalId?: string | null;
}

export function TaskFormDialog({ open, onOpenChange, task = null, defaultGoalId = null }: TaskFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {open && (
          <TaskForm
            key={task?.id ?? 'new'}
            task={task}
            defaultGoalId={defaultGoalId}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function toFormValues(task: Task | null, defaultGoalId: string | null): TaskFormValues {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: task?.status ?? 'todo',
    priority: task?.priority ?? 'medium',
    category: task?.category ?? 'General',
    dueDate: task?.dueDate ?? '',
    dueTime: task?.dueTime ?? '',
    goalId: task?.goalId ?? defaultGoalId ?? '',
    recurrence: task?.recurrence ?? '',
  };
}

function toTaskInput(values: TaskFormValues): TaskInput {
  return {
    title: values.title,
    description: values.description,
    status: values.status as any,
    priority: values.priority as any,
    category: values.category,
    dueDate: values.dueDate || null,
    dueTime: values.dueTime || null,
    goalId: values.goalId || null,
    recurrence: values.recurrence === '' ? null : values.recurrence,
  };
}

function TaskForm({ task, defaultGoalId, onDone }: { task: Task | null; defaultGoalId: string | null; onDone: () => void }) {
  const { notifyDataChanged } = useDataRefresh();
  const goals = useGoals();
  const [saving, setSaving] = useState(false);
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: toFormValues(task, defaultGoalId),
  });

  const categoryOptions = useMemo(() => {
    const options: string[] = [...DEFAULT_TASK_CATEGORIES];
    if (task && !options.includes(task.category)) options.push(task.category);
    return options;
  }, [task]);

  useEffect(() => {
    form.setFocus('title');
  }, [form]);

  const onSubmit = async (values: TaskFormValues) => {
    setSaving(true);
    try {
      if (task) {
        await updateTask(task.id, toTaskInput(values));
        toast.success('Task updated');
      } else {
        await createTask(toTaskInput(values));
        toast.success('Task created');
      }
      notifyDataChanged();
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the task');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
        <DialogDescription>
          {task ? 'Update the details, or manage its subtasks below.' : 'Capture what needs doing and when it is due.'}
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
                  <Input placeholder="e.g. Finish chapter 4 reading" autoComplete="off" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea rows={3} placeholder="Add useful context (optional)" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="priority"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Priority</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PRIORITIES.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TASK_STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {categoryOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="goalId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Goal</FormLabel>
                  <Select value={field.value || 'none'} onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="No goal" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">No goal</SelectItem>
                      {(goals.data ?? []).map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="recurrence"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Repeat</FormLabel>
                  <Select value={field.value || 'none'} onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="One-off task" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">One-off</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                  {/* Module 5: completing a recurring task spawns the next
                      occurrence automatically (due date advances). */}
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
            <FormField
              control={form.control}
              name="dueTime"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Due time</FormLabel>
                  <FormControl>
                    <Input type="time" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : task ? 'Save changes' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </Form>

      {task && (
        <div className="border-t border-border pt-5">
          <SubtaskList parent={task} />
        </div>
      )}
    </>
  );
}
