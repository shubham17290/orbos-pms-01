'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { fetchHabits, createHabit, updateHabit, deleteHabit, toggleHabitEntry, fetchHabitEntriesForHabits, computeStreak } from '@backend/services/habits.service';
import { todayKey, formatDateKey, toDateKey } from '@/lib/dates';
import { startOfMonth, endOfMonth, eachDayOfInterval, format, isSameMonth, isSameDay, subMonths, addMonths, getDay } from 'date-fns';
import { Repeat, Plus, Clock, Trash2, Edit, Activity, CheckCircle2, Flame, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Habit, HabitEntry } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function HabitsPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<Record<string, HabitEntry[]>>({});
  const [streaks, setStreaks] = useState<Record<string, { current: number; longest: number }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openAdd, setOpenAdd] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const today = todayKey();

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const hs = await fetchHabits();
        if (!active) return;
        setHabits(hs);
        // One batched habit_entries query (was one per habit: 1+N loads).
        const entriesByHabit = await fetchHabitEntriesForHabits(hs.map((h) => h.id));
        if (!active) return;
        setEntries(entriesByHabit);
        const streaksByHabit: Record<string, { current: number; longest: number }> = {};
        await Promise.all(hs.map(async (h) => {
          streaksByHabit[h.id] = await computeStreak(h, entriesByHabit[h.id] ?? [], today);
        }));
        if (!active) return;
        setStreaks(streaksByHabit);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong while loading.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [version, today]);

  async function saveHabit(values: {
    name: string; description: string; category: string; frequency: 'daily' | 'weekly' | 'custom';
    targetDays: number[]; startDate: string;
  }) {
    try {
      if (editingHabit) {
        // reminderPreference is intentionally not touched here: the setting
        // has no delivery mechanism (M3), so an edit must preserve the
        // stored value rather than overwrite it from the (removed) checkbox.
        await updateHabit(editingHabit.id, values);
        toast.success('Habit updated');
      } else {
        await createHabit({ ...values, reminderPreference: false });
        toast.success('Habit created');
      }
      notifyDataChanged();
      setOpenAdd(false);
      setEditingHabit(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save habit');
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
    try {
      await deleteHabit(id);
      toast.success('Habit deleted');
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete habit');
    }
  }

  const monthStart = startOfMonth(selectedMonth);
  const monthEnd = endOfMonth(selectedMonth);
  const monthDays = eachDayOfInterval({ start: monthStart, end: monthEnd });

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

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Habits" description="Build routines that stick with daily check-ins and streaks." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {(openAdd || editingHabit) && (
        <HabitFormDialog
          key={editingHabit?.id ?? 'new'}
          open={openAdd || editingHabit !== null}
          habit={editingHabit}
          onOpenChange={(open) => {
            setOpenAdd(open);
            if (!open) setEditingHabit(null);
          }}
          onSubmit={saveHabit}
        />
      )}
      <ConfirmDialog
        open={deletingHabit !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingHabit(null);
        }}
        title="Delete habit?"
        description={deletingHabit ? `Delete "${deletingHabit.name}" and its history? This cannot be undone.` : 'Delete this habit and its history? This cannot be undone.'}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deletingHabit) await deleteHabitConfirmed(deletingHabit.id);
        }}
      />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Habits</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Track daily habits, build consistency, and watch your streaks grow.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => setSelectedMonth(subMonths(selectedMonth, 1))} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-heading font-semibold text-foreground">{format(selectedMonth, 'MMMM yyyy')}</span>
            <Button variant="outline" size="icon" onClick={() => setSelectedMonth(addMonths(selectedMonth, 1))} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button onClick={() => setOpenAdd(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New habit
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Monthly visualization */}
          <section className="md:col-span-8 lg:col-span-8">
            <div className="card-elevated p-6">
              <SectionHeader
                title="Monthly Completion"
                icon={<Activity className="section-title-icon" />}
              />
              <div className="mt-6">
                <div className="grid grid-cols-7 gap-1 mb-4">
                  {DAYS.map((day) => (
                    <div key={day} className="text-[10px] font-medium text-muted-foreground text-center">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {/* Leading blank cells so the 1st lands under its weekday (week starts Sunday). */}
                  {Array.from({ length: getDay(monthStart) }, (_, i) => (
                    <div key={`blank-${i}`} aria-hidden="true" />
                  ))}
                  {monthDays.map((day) => {
                    const dateKey = toDateKey(day);
                    const isCurrentMonth = isSameMonth(day, selectedMonth);
                    const isTodayCal = isSameDay(day, new Date());
                    const dayHabits = habits.filter(h => {
                      const startsOnOrBefore = new Date(h.startDate) <= new Date(dateKey);
                      const applies = h.frequency === 'daily' ||
                        ((h.frequency === 'weekly' || h.frequency === 'custom') && h.targetDays.includes(day.getDay()));
                      return startsOnOrBefore && applies && h.active;
                    });
                    const completedToday = dayHabits.filter(h => {
                      const entry = getHabitEntrySync(h.id, dateKey);
                      return entry?.completed ?? false;
                    }).length;
                    const totalToday = dayHabits.length;
                    const pct = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;
                    // The cell toggles the first applicable habit for that day,
                    // flipping its current state (so a completed habit can be
                    // un-completed). Future dates cannot be toggled.
                    const isFuture = dateKey > today;
                    const toggleTarget = dayHabits[0] ?? null;
                    const toggleTargetDone = toggleTarget
                      ? (getHabitEntrySync(toggleTarget.id, dateKey)?.completed ?? false)
                      : false;

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        disabled={isFuture || !toggleTarget}
                        className={cn(
                          'aspect-square rounded-lg flex flex-col items-center justify-center gap-1 transition-colors',
                          !isCurrentMonth && 'text-muted-foreground/40',
                          isTodayCal && 'ring-2 ring-primary',
                          pct > 0 && 'bg-success/10 border border-success/20',
                          (isFuture || !toggleTarget) && 'cursor-not-allowed opacity-60',
                        )}
                        onClick={() => {
                          if (toggleTarget) {
                            toggleHabit(toggleTarget, dateKey, !toggleTargetDone);
                          }
                        }}
                        title={`${formatDateKey(dateKey, 'MMM d')}: ${completedToday}/${totalToday} complete`}
                        aria-label={
                          toggleTarget
                            ? `${formatDateKey(dateKey, 'MMM d')}: ${completedToday} of ${totalToday} habits complete. Toggle ${toggleTarget.name} ${toggleTargetDone ? 'to incomplete' : 'to complete'}.`
                            : `${formatDateKey(dateKey, 'MMM d')}: no habits apply on this day.`
                        }
                      >
                        <div
                          className={cn(
                            'h-2 w-2 rounded-full',
                            pct === 0 ? 'bg-muted' : pct < 50 ? 'bg-warning/60' : 'bg-success/60',
                          )}
                        />
                        {pct === 100 && totalToday > 0 && (
                          <span className="text-[9px] font-medium text-success">{completedToday}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Today's check-in */}
            <div className="mt-6 card-elevated p-6">
              <div className="flex items-center justify-between mb-4">
                <SectionHeader title="Today&apos;s check-in" icon={<CheckCircle2 className="section-title-icon" />} />
              </div>
              <div className="space-y-3">
                {habits.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No habits yet"
                    description="Create your first habit to start tracking."
                    action={
                      <Button variant="outline" size="sm" onClick={() => setOpenAdd(true)}>
                        <Plus className="mr-2 h-4 w-4" aria-hidden /> Create habit
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-2">
                    {habits.map((habit) => {
                      const isApplicable = habit.frequency === 'daily' ||
                        ((habit.frequency === 'weekly' || habit.frequency === 'custom') && habit.targetDays.includes(new Date().getDay()));
                      const entry = getHabitEntrySync(habit.id, today);
                      const done = entry?.completed ?? false;
                      return (
                        <div key={habit.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors group">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-foreground shrink-0">
                              <Flame className="h-5 w-5" aria-hidden />
                            </div>
                            <div className="min-w-0">
                              <span className={cn('block text-body font-medium truncate', done && 'text-muted-foreground line-through')}>
                                {habit.name}
                              </span>
                              <span className="block text-caption text-muted-foreground truncate">{habit.description}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={cn('text-caption font-medium', done ? 'text-success' : 'text-muted-foreground')}>
                              {done ? 'Done' : 'Pending'}
                            </span>
                            <Button
                              size="icon"
                              onClick={() => toggleHabit(habit, today, !done)}
                              aria-label={done ? `Mark ${habit.name} incomplete` : `Mark ${habit.name} complete`}
                              disabled={!isApplicable}
                              className={cn('h-8 w-8', !isApplicable && 'opacity-50 cursor-not-allowed')}
                            >
                              {done ? (
                                <CheckCircle2 className="h-5 w-5 text-success" />
                              ) : (
                                <CheckCircle2 className="h-5 w-5 text-muted-foreground group-hover:text-primary" />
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
          </section>

          {/* Habit list + stats sidebar */}
          <section className="md:col-span-4 lg:col-span-4">
            <div className="card-elevated p-6">
              <SectionHeader title="All habits" icon={<Flame className="section-title-icon" />} />
              <div className="p-0">
                {habits.length === 0 ? (
                  <p className="p-6 text-center text-body text-muted-foreground">No habits to manage.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {habits.map((habit) => {
                      const streak = computeStreakSync(habit);
                      return (
                        <div key={habit.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-body font-medium truncate">{habit.name}</h4>
                            <p className="text-caption text-muted-foreground truncate">
                              {habit.category} · {habit.frequency === 'custom'
                                ? `custom · ${habit.targetDays.map((d) => DAYS[d]).join(', ') || 'no days'}`
                                : habit.frequency === 'weekly'
                                  ? `weekly · ${habit.targetDays.map((d) => DAYS[d]).join(', ') || 'no days'}`
                                  : 'daily'}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-caption font-medium text-foreground">{streak.current} day streak</span>
                              <span className="text-caption text-muted-foreground">· {streak.longest} best</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={() => setEditingHabit(habit)} aria-label="Edit habit">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => setDeletingHabit(habit)} aria-label="Delete habit" className="text-muted-foreground hover:text-destructive">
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

            <div className="mt-4 card-elevated p-6">
              <h3 className="text-heading font-semibold text-foreground mb-3">How it works</h3>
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
          </section>
        </div>
      </div>
    </>
  );

  function getHabitEntrySync(habitId: string, date: string): { completed: boolean } | null {
    return (entries[habitId] ?? []).find((e) => e.date === date) ?? null;
  }

  function computeStreakSync(habit: Habit): { current: number; longest: number } {
    return streaks[habit.id] ?? { current: 0, longest: 0 };
  }
}

function HabitFormDialog({ open, onOpenChange, habit = null, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; habit?: Habit | null; onSubmit: (values: any) => void }) {
  const [formData, setFormData] = useState({
    name: habit?.name ?? '',
    description: habit?.description ?? '',
    category: habit?.category ?? 'Personal Development',
    frequency: (habit?.frequency ?? 'daily') as 'daily' | 'weekly' | 'custom',
    targetDays: habit?.targetDays ?? [],
    startDate: habit?.startDate ?? todayKey(),
  });
  const [selectedDays, setSelectedDays] = useState<number[]>(habit?.targetDays ?? []);
  // M4: a weekly habit with no target days can never be checked off, so the
  // form must require at least one (the backend zod rule is added by
  // another group; this is the UI side — show the error, block submit).
  const [targetDaysError, setTargetDaysError] = useState<string | null>(null);

  function handleSubmit() {
    if ((formData.frequency === 'weekly' || formData.frequency === 'custom') && selectedDays.length === 0) {
      setTargetDaysError('Select at least one target day for a weekly or custom habit.');
      return;
    }
    onSubmit({ ...formData, targetDays: selectedDays });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? 'Edit habit' : 'New habit'}</DialogTitle>
          <DialogDescription>{habit ? 'Update the habit details.' : 'Track a habit you want to build.'}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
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
              setFormData({ ...formData, frequency: v as 'daily' | 'weekly' | 'custom' });
              if (v === 'daily') {
                setSelectedDays([]);
                setTargetDaysError(null);
              }
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Select frequency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="custom">Custom days</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(formData.frequency === 'weekly' || formData.frequency === 'custom') && (
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Target days</label>
              <div className="grid grid-cols-7 gap-1">
                {DAYS.map((day, i) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const next = selectedDays.includes(i) ? selectedDays.filter((d) => d !== i) : [...selectedDays, i];
                      setSelectedDays(next);
                      setFormData({ ...formData, targetDays: next });
                      if (next.length > 0) setTargetDaysError(null);
                    }}
                    aria-pressed={selectedDays.includes(i)}
                    aria-label={`Target day ${day}`}
                    className={cn(
                      'h-9 w-9 rounded-md flex items-center justify-center text-caption transition-colors',
                      selectedDays.includes(i) ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                    )}
                  >
                    {day}
                  </button>
                ))}
              </div>
              {targetDaysError && (
                <p role="alert" className="text-sm text-destructive">{targetDaysError}</p>
              )}
            </div>
          )}
          <div className="space-y-2">
            <label className="text-caption font-medium text-foreground">Start date</label>
            <Input type="date" value={formData.startDate} onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} />
          </div>
          {/* M3: the "Enable reminders" checkbox was removed — no reminder
              delivery mechanism exists (no cron, push, or email worker), so
              the setting did nothing. The habits.reminder_preference column
              is left untouched; new habits are created with false. */}
        </div>
        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!formData.name.trim()}>
            {habit ? 'Save changes' : 'Create habit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
