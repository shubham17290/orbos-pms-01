'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { fetchRoutines, createRoutine, updateRoutine, deleteRoutine, reorderRoutineActivities, logRoutineCompletion } from '@backend/services/routines.service';
import { ListChecks, Plus, Clock, Trash2, Edit, Play, CheckCircle2, MoveHorizontal, ChevronUp, ChevronDown } from 'lucide-react';
import type { Routine, RoutineActivity } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/shared/section-header';
import { EmptyState } from '@/components/shared/empty-state';

export default function RoutinesPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openAdd, setOpenAdd] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [deletingRoutine, setDeletingRoutine] = useState<Routine | null>(null);
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [dragSource, setDragSource] = useState<{ routineId: string; activityId: string } | null>(null);

  useEffect(() => {
    loadRoutines();
  }, [version]);

  async function loadRoutines() {
    setLoading(true);
    setError(null);
    try {
      const rs = await fetchRoutines();
      setRoutines(rs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load routines');
    } finally {
      setLoading(false);
    }
  }

  async function saveRoutine(values: { name: string; description: string; activities: { title: string; durationMinutes: number }[] }) {
    try {
      if (editingRoutine) {
        await updateRoutine(editingRoutine.id, { ...values });
        toast.success('Routine updated');
      } else {
        await createRoutine({ ...values, active: true });
        toast.success('Routine created');
      }
      notifyDataChanged();
      setOpenAdd(false);
      setEditingRoutine(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save routine');
    }
  }

  async function deleteRoutineConfirmed(id: string) {
    try {
      await deleteRoutine(id);
      toast.success('Routine deleted');
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete routine');
    }
  }

  // M1: routines can now actually be run — logs a routine_completed activity.
  async function runRoutine(routine: Routine) {
    setRunningRoutineId(routine.id);
    try {
      await logRoutineCompletion(routine.id);
      toast.success(`Routine "${routine.name}" completed`);
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not log routine completion');
    } finally {
      setRunningRoutineId(null);
    }
  }

  async function reorderActivities(routineId: string, activities: RoutineActivity[]) {
    const orderedIds = activities.map((a) => a.id);
    try {
      await reorderRoutineActivities(routineId, orderedIds);
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reorder activities');
    }
  }

  function applyReorder(routine: Routine, activities: RoutineActivity[]) {
    activities.forEach((act, i) => { act.order = i + 1; });
    reorderActivities(routine.id, activities);
  }

  function moveActivity(routine: Routine, activityId: string, direction: -1 | 1) {
    const activities = [...routine.activities];
    const index = activities.findIndex((act) => act.id === activityId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= activities.length) return;
    const [moved] = activities.splice(index, 1);
    activities.splice(target, 0, moved);
    applyReorder(routine, activities);
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Routines" description="Design morning, study and evening routines step by step." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Routines" description="Design morning, study and evening routines step by step." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load routines.</p>
          <p className="text-sm">{error}</p>
          <Button onClick={() => loadRoutines()} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {(openAdd || editingRoutine) && (
        <RoutineFormDialog
          key={editingRoutine?.id ?? 'new'}
          open={openAdd || editingRoutine !== null}
          routine={editingRoutine}
          onOpenChange={(open) => {
            setOpenAdd(open);
            if (!open) setEditingRoutine(null);
          }}
          onSubmit={saveRoutine}
        />
      )}
      <ConfirmDialog
        open={deletingRoutine !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingRoutine(null);
        }}
        title="Delete routine?"
        description={deletingRoutine ? `Delete "${deletingRoutine.name}" and its activities? This cannot be undone.` : 'Delete this routine and its activities? This cannot be undone.'}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deletingRoutine) await deleteRoutineConfirmed(deletingRoutine.id);
        }}
      />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[1.55rem] font-normal uppercase leading-[1.1] tracking-[0.03em] text-foreground">Routines</h2>
            <p className="mt-1 text-body text-muted-foreground">
              Build structured routines for mornings, evenings, study sessions, and more.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setOpenAdd(true)} className="gap-1.5 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden /> New routine
            </Button>
          </div>
        </div>

        {routines.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No routines yet"
            description="Create your first routine to structure your day."
            action={
              <Button variant="outline" size="sm" onClick={() => setOpenAdd(true)}>
                <Plus className="mr-2 h-4 w-4" aria-hidden /> Create routine
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {routines.map((routine) => (
              <section key={routine.id} className="md:col-span-6 lg:col-span-4 card-elevated overflow-hidden animate-fade-in" style={{ animationDelay: '0.05s' }}>
                <div className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className={cn('text-body font-medium', routine.active ? 'text-foreground' : 'text-muted-foreground')}>
                      {routine.name}
                    </h4>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                      {routine.activities.length} steps
                    </span>
                  </div>
                  <p className="text-caption text-muted-foreground mb-4 line-clamp-2">{routine.description}</p>
                  <div className="space-y-1">
                    {routine.activities.map((a, idx) => (
                      <div
                        key={a.id}
                        className={cn(
                          'group flex items-center gap-3 p-2.5 rounded-lg border transition-colors duration-200 cursor-grab active:cursor-grabbing',
                          dragSource?.routineId === routine.id && dragSource?.activityId === a.id
                            ? 'opacity-50 bg-primary/10 border-primary'
                            : 'bg-transparent hover:bg-secondary/50',
                        )}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('routineId', routine.id);
                          e.dataTransfer.setData('activityId', a.id);
                          setDragSource({ routineId: routine.id, activityId: a.id });
                        }}
                        onDragEnd={() => setDragSource(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceRoutineId = e.dataTransfer.getData('routineId');
                          const sourceActivityId = e.dataTransfer.getData('activityId');
                          if (sourceRoutineId === routine.id && sourceActivityId !== a.id) {
                            const activities = [...routine.activities];
                            const sourceIndex = activities.findIndex((act) => act.id === sourceActivityId);
                            const targetIndex = activities.findIndex((act) => act.id === a.id);
                            if (sourceIndex >= 0 && targetIndex >= 0) {
                              const [moved] = activities.splice(sourceIndex, 1);
                              activities.splice(targetIndex, 0, moved);
                              applyReorder(routine, activities);
                            }
                          }
                          setDragSource(null);
                        }}
                      >
                        <span className="text-caption text-muted-foreground shrink-0">{a.order}</span>
                        <span className="block text-caption text-foreground truncate">{a.title}</span>
                        <span className="ml-auto text-caption text-muted-foreground">{a.durationMinutes} min</span>
                        <span className="flex shrink-0 items-center">
                          <button
                            type="button"
                            onClick={() => moveActivity(routine, a.id, -1)}
                            disabled={idx === 0}
                            className="h-7 w-7 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors disabled:opacity-30 disabled:pointer-events-none opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                            aria-label={`Move ${a.title} up`}
                          >
                            <ChevronUp className="h-4 w-4 mx-auto" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveActivity(routine, a.id, 1)}
                            disabled={idx === routine.activities.length - 1}
                            className="h-7 w-7 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors disabled:opacity-30 disabled:pointer-events-none opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                            aria-label={`Move ${a.title} down`}
                          >
                            <ChevronDown className="h-4 w-4 mx-auto" aria-hidden />
                          </button>
                        </span>
                        <MoveHorizontal className="h-4 w-4 text-muted-foreground group-hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden />
                      </div>
                    ))}
                    <div className="mt-3 flex items-center justify-between pt-3 border-t border-border">
                      <span className="text-caption font-medium text-foreground">Total</span>
                      <span className="text-body font-semibold text-foreground">
                        {routine.activities.reduce((sum, a) => sum + a.durationMinutes, 0)} min
                      </span>
                    </div>
                  </div>
                </div>
                <CardFooter className="p-4">
                  <div className="flex gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => runRoutine(routine)}
                      disabled={routine.activities.length === 0 || runningRoutineId === routine.id}
                      className="flex-1 gap-1.5"
                      aria-label={`Run ${routine.name}`}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden /> {runningRoutineId === routine.id ? 'Running…' : 'Run'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditingRoutine(routine)} className="flex-1 gap-1.5">
                      <Edit className="h-3.5 w-3.5" aria-hidden /> Edit
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => setDeletingRoutine(routine)} className="h-9 p-2" aria-label="Delete routine">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardFooter>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function RoutineFormDialog({ open, onOpenChange, routine = null, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; routine?: Routine | null; onSubmit: (values: any) => void }) {
  const [formData, setFormData] = useState({
    name: routine?.name ?? '',
    description: routine?.description ?? '',
    activities: routine?.activities.map((a) => ({ title: a.title, durationMinutes: a.durationMinutes })) ?? [{ title: '', durationMinutes: 10 }],
  });
  // M5: a routine with zero activities is a "0 steps" card, so the form
  // must require at least one non-blank activity (the backend zod rule is
  // added by another group; this is the UI side — show the error, block submit).
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  function handleSubmit() {
    const activities = formData.activities.filter((a: { title: string }) => a.title.trim());
    if (activities.length === 0) {
      setActivitiesError('Add at least one activity to the routine.');
      return;
    }
    onSubmit({ name: formData.name, description: formData.description, activities });
  }

  function updateActivities(next: { title: string; durationMinutes: number }[]) {
    setFormData({ ...formData, activities: next });
    if (next.some((a) => a.title.trim())) setActivitiesError(null);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{routine ? 'Edit routine' : 'New routine'}</DialogTitle>
          <DialogDescription>{routine ? 'Update the routine and its activities.' : 'Add ordered activities with durations.'}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-caption font-medium text-foreground">Routine name</label>
            <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Morning routine" />
          </div>
          <div className="space-y-2">
            <label className="text-caption font-medium text-foreground">Description</label>
            <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={2} placeholder="Optional details" />
          </div>
          <div className="space-y-2">
            <label className="text-caption font-medium text-foreground">Activities</label>
            <div className="space-y-2">
              {formData.activities.map((a: { title: string; durationMinutes: number }, i: number) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={a.title} onChange={(e) => {
                    const next = [...formData.activities];
                    next[i] = { ...next[i], title: e.target.value };
                    updateActivities(next);
                  }} placeholder="Activity" className="flex-1" />
                  <Input type="number" value={a.durationMinutes} onChange={(e) => {
                    const next = [...formData.activities];
                    next[i] = { ...next[i], durationMinutes: Math.max(1, Number(e.target.value) || 1) };
                    setFormData({ ...formData, activities: next });
                  }} placeholder="min" className="w-20" />
                  <Button variant="ghost" size="icon" onClick={() => {
                    const next = [...formData.activities];
                    next.splice(i, 1);
                    updateActivities(next);
                  }} aria-label="Remove activity">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => {
                updateActivities([...formData.activities, { title: '', durationMinutes: 10 }]);
              }} className="w-fit">
                <Plus className="h-3 w-3" aria-hidden /> Add activity
              </Button>
              {activitiesError && (
                <p role="alert" className="text-sm text-destructive">{activitiesError}</p>
              )}
            </div>
          </div>
        </div>
        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!formData.name.trim()}>
            {routine ? 'Save changes' : 'Create routine'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
