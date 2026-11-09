'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { fetchRoutines, createRoutine, updateRoutine, deleteRoutine } from '@/services/routines.service';
import { ListChecks, Plus, Clock, Trash2, Edit, Play, CheckCircle2 } from 'lucide-react';
import type { Routine } from '@/types/planner';
import { cn } from '@/lib/utils';

export default function RoutinesPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [openAdd, setOpenAdd] = useState(false);
  const [selectedRoutine, setSelectedRoutine] = useState<Routine | null>(null);

  useEffect(() => {
    loadRoutines();
  }, [version]);

  async function loadRoutines() {
    setLoading(true);
    try {
      const rs = await fetchRoutines();
      setRoutines(rs);
    } finally {
      setLoading(false);
    }
  }

  async function addRoutine(values: { name: string; description: string; activities: { title: string; durationMinutes: number }[] }) {
    try {
      await createRoutine({ ...values, active: true });
      toast.success('Routine created');
      notifyDataChanged();
      setOpenAdd(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create routine');
    }
  }

  async function deleteRoutineConfirmed(id: string) {
    if (!window.confirm('Delete this routine?')) return;
    try {
      await deleteRoutine(id);
      toast.success('Routine deleted');
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete routine');
    }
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

  return (
    <>
      <RoutineFormDialog open={openAdd} onOpenChange={setOpenAdd} onSubmit={addRoutine} />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-display text-foreground">Routines</h2>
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
          <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground mx-auto mb-3">
              <ListChecks className="h-6 w-6" aria-hidden />
            </div>
            <h3 className="text-body text-foreground">No routines yet</h3>
            <p className="text-caption text-muted-foreground">Create your first routine to structure your day.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-12">
            {routines.map((routine) => (
              <section key={routine.id} className="md:col-span-6 lg:col-span-4 rounded-lg border bg-card text-card-foreground shadow-card overflow-hidden">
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
                  <div className="space-y-2">
                    {routine.activities.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 p-2 rounded-md bg-muted/50">
                        <span className="text-caption text-muted-foreground">{a.order}</span>
                        <span className="text-caption text-foreground truncate">{a.title}</span>
                        <span className="ml-auto text-caption text-muted-foreground">{a.durationMinutes} min</span>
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
                    <Button variant="outline" size="sm" onClick={() => setSelectedRoutine(routine)} className="flex-1 gap-1.5">
                      <Edit className="h-3.5 w-3.5" aria-hidden /> Edit
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => deleteRoutineConfirmed(routine.id)} className="h-9 p-2" aria-label="Delete routine">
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

function RoutineFormDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (values: any) => void }) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    activities: [{ title: '', durationMinutes: 10 }],
  });

  return (
    <div>
      <div className="fixed inset-0 z-50 flex items-center justify-center" aria-hidden={!open}>
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => onOpenChange(false)} />
        <div className="relative w-full max-w-md mx-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>New routine</CardTitle>
              <CardDescription>Add ordered activities with durations.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
                        setFormData({ ...formData, activities: next });
                      }} placeholder="Activity" className="flex-1" />
                      <Input type="number" value={a.durationMinutes} onChange={(e) => {
                        const next = [...formData.activities];
                        next[i] = { ...next[i], durationMinutes: Math.max(1, Number(e.target.value) || 1) };
                        setFormData({ ...formData, activities: next });
                      }} placeholder="min" className="w-20" />
                      <Button variant="ghost" size="icon" onClick={() => {
                        const next = [...formData.activities];
                        next.splice(i, 1);
                        setFormData({ ...formData, activities: next });
                      }} aria-label="Remove activity">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={() => {
                    setFormData({ ...formData, activities: [...formData.activities, { title: '', durationMinutes: 10 }] });
                  }} className="w-fit">
                    <Plus className="h-3 w-3" aria-hidden /> Add activity
                  </Button>
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => onSubmit({ name: formData.name, description: formData.description, activities: formData.activities.filter((a: { title: string }) => a.title.trim()) })} disabled={!formData.name.trim()}>
                Create routine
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
