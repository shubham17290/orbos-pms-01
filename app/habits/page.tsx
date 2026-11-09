'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { fetchHabits, fetchAllHabits, createHabit, updateHabit, deleteHabit, toggleHabitEntry, getHabitEntry, computeStreak } from '@/services/habits.service';
import { todayKey, formatDateKey } from '@/lib/dates';
import { Repeat, Plus, Clock, Trash2, Edit, Activity, CheckCircle2, Flame } from 'lucide-react';
import type { Habit } from '@/types/planner';
import { cn } from '@/lib/utils';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function HabitsPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [openAdd, setOpenAdd] = useState(false);
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const today = todayKey();

  useEffect(() => {
    loadHabits();
  }, [version]);

  async function loadHabits() {
    setLoading(true);
    try {
      const hs = await fetchAllHabits();
      setHabits(hs);
    } finally {
      setLoading(false);
    }
  }

  async function addHabit(values: {
    name: string; description: string; category: string; frequency: 'daily' | 'weekly';
    targetDays: number[]; startDate: string; reminderPreference: boolean;
  }) {
    try {
      await createHabit(values);
      toast.success('Habit created');
      notifyDataChanged();
      setOpenAdd(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create habit');
    }
  }

  async function toggleHabit(habit: Habit, date: string, completed: boolean) {
    try {
      await toggleHabitEntry(habit.id, date, completed);
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update habit entry');
    }
  }

  async function deleteHabitConfirmed(id: string) {
    if (!window.confirm('Delete this habit and its history?')) return;
    try {
      await deleteHabit(id);
      toast.success('Habit deleted');
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete habit');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Habits" description="Build routines that stick with daily check-ins and streaks." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  return (
    <>
      <HabitFormDialog open={openAdd} onOpenChange={setOpenAdd} onSubmit={addHabit} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-display text-foreground">Habits</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Track daily habits, build consistency, and watch your streaks grow.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenAdd(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New habit
            </Button>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          <section className="md:col-span-8 lg:col-span-8">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <h3 className="text-heading font-semibold text-foreground">Today&apos;s check-in</h3>
              </div>
              <div className="p-6">
                {habits.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground mb-3">
                      <Activity className="h-6 w-6" aria-hidden />
                    </div>
                    <p className="text-body text-muted-foreground">No habits yet.</p>
                    <p className="text-caption text-muted-foreground">Create your first habit to start tracking.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {habits.map((habit) => {
                      const isApplicable = habit.frequency === 'daily' ||
                        (habit.frequency === 'weekly' && habit.targetDays.includes(new Date().getDay()));
                      const entry = getHabitEntrySync(habit.id, today);
                      const done = entry?.completed ?? false;
                      return (
                        <div key={habit.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                          <div className="flex items-center gap-3 flex-1">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-foreground shrink-0">
                              <Flame className="h-5 w-5" aria-hidden />
                            </div>
                            <div className="min-w-0">
                              <span className={cn('block text-body font-medium truncate', done && 'text-muted-foreground line-through')}>
                                {habit.name}
                              </span>
                              <span className="text-caption text-muted-foreground truncate">{habit.description}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className={cn('text-caption font-medium', done ? 'text-success' : 'text-muted-foreground')}>
                              {done ? 'Done' : 'Pending'}
                            </span>
                            <Button
                              size="icon"
                              onClick={() => toggleHabit(habit, today, !done)}
                              aria-label={done ? `Mark ${habit.name} incomplete` : `Mark ${habit.name} complete`}
                              disabled={!isApplicable}
                            >
                              {done ? (
                                <CheckCircle2 className="h-5 w-5 text-success" />
                              ) : (
                                <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-2">
                  <Flame className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-heading font-semibold text-foreground">All habits</h3>
                </div>
              </div>
              <div className="p-6">
                {habits.length === 0 ? (
                  <p className="text-body text-muted-foreground">No habits to manage.</p>
                ) : (
                  <div className="space-y-2">
                    {habits.map((habit) => {
                      const streak = computeStreakSync(habit);
                      return (
                        <div key={habit.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/50 hover:bg-secondary/100 transition-colors">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-body font-medium truncate">{habit.name}</h4>
                            <p className="text-caption text-muted-foreground truncate">{habit.category} · {habit.frequency}</p>
                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-caption font-medium text-foreground">{streak.current} day streak</span>
                              <span className="text-caption text-muted-foreground">· {streak.longest} best</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={() => setSelectedHabit(habit)} aria-label="View habit details">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => deleteHabitConfirmed(habit.id)} aria-label="Delete habit" className="text-muted-foreground hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="md:col-span-4 lg:col-span-4">
            <div className="rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
              <div className="p-6">
                <h3 className="text-heading font-semibold text-foreground mb-4">How it works</h3>
                <ul className="space-y-3 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" />
                    <span>Check off habits daily to build consistency.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Flame className="h-4 w-4 shrink-0 mt-0.5 text-warning" />
                    <span>Maintain streaks by completing habits on consecutive days.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Clock className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                    <span>Set weekly habits for specific days of the week.</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );

  function getHabitEntrySync(habitId: string, date: string): { completed: boolean } | null {
    return null;
  }

  function computeStreakSync(habit: Habit): { current: number; longest: number } {
    return { current: 0, longest: 0 };
  }
}

function HabitFormDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (values: any) => void }) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'Personal Development',
    frequency: 'daily' as 'daily' | 'weekly',
    targetDays: [] as number[],
    startDate: todayKey(),
    reminderPreference: true,
  });
  const [selectedDays, setSelectedDays] = useState<number[]>([]);

  return (
    <div>
      <div className="fixed inset-0 z-50 flex items-center justify-center" aria-hidden={!open}>
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => onOpenChange(false)} />
        <div className="relative w-full max-w-md mx-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>New habit</CardTitle>
              <CardDescription>Track a habit you want to build.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-caption font-medium text-foreground">Habit name</label>
                <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Read 20 pages" />
              </div>
              <div className="space-y-2">
                <label className="text-caption font-medium text-foreground">Description</label>
                <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={2} placeholder="Optional details" />
              </div>
              <div className="space-y-2">
                <label className="text-caption font-medium text-foreground">Category</label>
                <Input value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} placeholder="e.g. Health" />
              </div>
              <div className="space-y-2">
                <label className="text-caption font-medium text-foreground">Frequency</label>
                <Select value={formData.frequency} onValueChange={(v) => {
                  setFormData({ ...formData, frequency: v as 'daily' | 'weekly' });
                  if (v === 'daily') setSelectedDays([]);
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select frequency" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formData.frequency === 'weekly' && (
                <div className="space-y-2">
                  <label className="text-caption font-medium text-foreground">Target days</label>
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS.map((day, i) => (
                      <button
                        key={day}
                        onClick={() => {
                          const next = selectedDays.includes(i) ? selectedDays.filter((d) => d !== i) : [...selectedDays, i];
                          setSelectedDays(next);
                          setFormData({ ...formData, targetDays: next });
                        }}
                        className={cnClasses(
                          'h-9 w-9 rounded-md flex items-center justify-center text-caption transition-colors',
                          selectedDays.includes(i) ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                        )}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <label className="text-caption font-medium text-foreground">Start date</label>
                <Input type="date" value={formData.startDate} onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="reminder"
                  type="checkbox"
                  checked={formData.reminderPreference}
                  onChange={(e) => setFormData({ ...formData, reminderPreference: e.target.checked })}
                  className="h-4 w-4 shrink-0"
                />
                <label htmlFor="reminder" className="text-caption text-muted-foreground">Enable reminders</label>
              </div>
            </CardContent>
            <CardFooter className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => onSubmit({ ...formData, targetDays: selectedDays })} disabled={!formData.name.trim()}>
                Create habit
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}

function cnClasses(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
