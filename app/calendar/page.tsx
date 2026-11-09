'use client';

import { useEffect, useState } from 'react';
import { useTasks, useGoals } from '@/hooks/use-planner-data';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DayPicker } from 'react-day-picker';
import { format, startOfMonth, endOfMonth, addMonths, subMonths, eachDayOfInterval, isSameMonth, isSameDay } from 'date-fns';
import { TaskFormDialog } from '@/features/tasks/components/task-form-dialog';
import { formatDateKey, todayKey } from '@/lib/dates';
import { Calendar, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { updateTask } from '@/services/tasks.service';
import type { Task } from '@/types/planner';

function formatTimeKey(timeKey: string): string {
  const [hours, minutes] = timeKey.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function CalendarPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const tasks = useTasks();
  const goals = useGoals();
  const [openTask, setOpenTask] = useState(false);
  const [month, setMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(todayKey());

  if (tasks.loading || goals.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Calendar" description="See tasks, deadlines and events across the month." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (tasks.error || goals.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Calendar" description="See tasks, deadlines and events across the month." />
        <div className="rounded-lg border border-destructive/50 bg-destructive/50 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{tasks.error ?? goals.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  const taskList = (tasks.data ?? []).filter((t) => t.parentTaskId === null);
  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const tasksByDate = new Map<string, Task[]>();
  taskList.forEach((t) => {
    if (t.dueDate) {
      const existing = tasksByDate.get(t.dueDate) ?? [];
      existing.push(t);
      tasksByDate.set(t.dueDate, existing);
    }
  });

  const dayTasks = tasksByDate.get(selectedDate) ?? [];
  const isToday = selectedDate === todayKey();

  return (
    <>
      <TaskFormDialog open={openTask} onOpenChange={setOpenTask} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-display text-foreground">Calendar</h2>
            <p className="mt-1 text-body text-muted-foreground">
              View your tasks, deadlines, and milestones across the month.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-heading font-semibold text-foreground">{format(month, 'MMMM yyyy')}</span>
            <Button variant="outline" size="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button onClick={() => setOpenTask(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> Add event
            </Button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 lg:w-1/3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  {format(month, 'MMMM yyyy')}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-7 gap-1 px-4 py-2 text-caption font-medium text-muted-foreground border-b border-border bg-muted/50">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <div key={day} className="text-center">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 p-3">
                  {days.map((day) => {
                    const dtasks = tasksByDate.get(formatDateKey(day.toISOString().slice(0, 10))) ?? [];
                    const isCurrentMonth = isSameMonth(day, month);
                    const isTodayCal = isSameDay(day, new Date());
                    const isSelected = formatDateKey(day.toISOString().slice(0, 10)) === selectedDate;
                    const hasTasks = dtasks.length > 0;

                    return (
                      <div
                        key={formatDateKey(day.toISOString().slice(0, 10))}
                        onClick={() => setSelectedDate(formatDateKey(day.toISOString().slice(0, 10)))}
                        className={cnClasses(
                          'aspect-square flex flex-col items-center justify-center gap-1 rounded-lg cursor-pointer transition-colors',
                          !isCurrentMonth && 'text-muted-foreground/50',
                          isTodayCal && 'ring-2 ring-primary',
                          isSelected && 'bg-primary text-primary-foreground',
                          hasTasks && !isSelected && 'bg-secondary/50',
                        )}
                      >
                        <span className={cnClasses('text-body font-medium', !isCurrentMonth && 'text-muted-foreground/50', isSelected && 'text-primary-foreground')}>
                          {day.getDate()}
                        </span>
                        {hasTasks && !isSelected && (
                          <div className="flex gap-0.5">
                            {dtasks.slice(0, 3).map((_, i) => (
                              <div key={i} className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                            ))}
                            {dtasks.length > 3 && (
                              <span className="text-[10px] font-medium text-primary">{dtasks.length - 3}</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
              <CardFooter className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-caption text-muted-foreground">{format(month, 'MMMM')}</span>
                  <Button variant="outline" size="sm" onClick={() => setMonth(new Date())} className="px-2">
                    Today
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
          <div className="flex-1 lg:w-2/3">
            <Card className="overflow-hidden">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle>
                    {isToday ? 'Today' : formatDateKey(selectedDate, 'EEEE, MMM d, yyyy')}
                  </CardTitle>
                  <Button onClick={() => setOpenTask(true)} size="sm" className="gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden /> Add task
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                {dayTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground mb-3">
                      <Calendar className="h-6 w-6" aria-hidden />
                    </div>
                    <p className="text-body text-muted-foreground">No tasks scheduled for this day.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {dayTasks.map((task) => (
                      <li key={task.id} className="p-3 rounded-lg border border-border bg-card hover:bg-secondary/50 transition-colors">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-body font-medium truncate">{task.title}</h4>
                            <p className="mt-1 text-caption text-muted-foreground truncate">{task.description}</p>
                            {task.dueTime && (
                              <span className="text-caption text-muted-foreground">
                                {formatDateKey(task.dueDate ?? selectedDate, 'MMM d')} · {formatTimeKey(task.dueTime)}
                              </span>
                            )}
                          </div>
                          <input
                            type="checkbox"
                            checked={task.status === 'completed'}
                            onChange={() => {
                              updateTask(task.id, { status: task.status === 'completed' ? 'todo' : 'completed' } as any).then(() => {
                                notifyDataChanged();
                              });
                            }}
                            className="h-5 w-5 shrink-0"
                            aria-label={`Mark "${task.title}" as ${task.status === 'completed' ? 'to do' : 'completed'}`}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}

function cnClasses(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
