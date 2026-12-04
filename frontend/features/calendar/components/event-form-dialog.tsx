'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useEvents } from '@/hooks/use-planner-data';
import { toast } from 'sonner';
import { createEvent, findEventConflicts, updateEvent } from '@backend/services/events.service';
import type { CalendarEvent } from '@backend/types/planner';

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present → edit mode; absent → create mode. */
  event?: CalendarEvent | null;
  /** Preselected date (yyyy-MM-dd) when opening from a calendar day. */
  defaultDate?: string;
}

function toDateInputValue(iso: string): string {
  const d = new Date(iso);
  const month = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function toTimeInputValue(iso: string): string {
  const d = new Date(iso);
  return `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`;
}

/** Create/edit dialog for calendar events. Conflict detection (spec
 * Module 05) runs live against the user's other events as the times
 * change — the save is not blocked, but the warning is impossible to
 * miss and lists the colliding events by title and time. */
export function EventFormDialog({ open, onOpenChange, event, defaultDate }: EventFormDialogProps) {
  const events = useEvents();
  const initialDate = defaultDate ?? toDateInputValue(new Date().toISOString());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [allDay, setAllDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const source = event ?? null;
    setTitle(source?.title ?? '');
    setDescription(source?.description ?? '');
    setCategory(source?.category ?? 'General');
    setDate(source ? toDateInputValue(source.startTime) : initialDate);
    setStartTime(source ? toTimeInputValue(source.startTime) : '09:00');
    setEndTime(source ? toTimeInputValue(source.endTime) : '10:00');
    setAllDay(source?.allDay ?? false);
    setError(null);
  }, [open, event, initialDate]);

  const conflicts = useMemo(() => {
    if (!open || allDay) return [];
    const startIso = new Date(`${date}T${startTime}:00`).toISOString();
    const endIso = new Date(`${date}T${endTime}:59`).toISOString();
    if (Date.parse(endIso) < Date.parse(startIso)) return [];
    return findEventConflicts({ startTime: startIso, endTime: endIso, allDay: false, id: event?.id }, events.data ?? []);
  }, [open, allDay, date, startTime, endTime, event?.id, events.data]);

  async function handleSubmit() {
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    const startIso = new Date(`${date}T${allDay ? '00:00' : startTime}:00`).toISOString();
    const endIso = new Date(`${date}T${allDay ? '23:59:59' : `${endTime}:59`}`).toISOString();
    if (Date.parse(endIso) < Date.parse(startIso)) {
      setError('End time cannot be before the start time.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (event) {
        await updateEvent(event.id, { title, description, category, startTime: startIso, endTime: endIso, allDay });
        toast.success('Event updated');
      } else {
        await createEvent({ title, description, category, startTime: startIso, endTime: endIso, allDay });
        toast.success('Event created');
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the event');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{event ? 'Edit event' : 'New event'}</DialogTitle>
          <DialogDescription>Scheduled time on your calendar — distinct from task deadlines.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="event-title">Title</Label>
            <Input
              id="event-title"
              placeholder="e.g. GATE mock test"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-description">Description</Label>
            <Textarea
              id="event-description"
              placeholder="Optional details"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="event-category">Category</Label>
              <Input
                id="event-category"
                placeholder="General"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={50}
              />
            </div>
            <div className="flex items-end pb-1">
              <div className="flex items-center gap-2">
                <Switch id="event-all-day" checked={allDay} onCheckedChange={setAllDay} aria-label="All-day event" />
                <Label htmlFor="event-all-day">All-day event</Label>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="event-date">Date</Label>
              <Input id="event-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            {!allDay && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="event-start">Start</Label>
                  <Input id="event-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="event-end">End</Label>
                  <Input id="event-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </>
            )}
          </div>
          {conflicts.length > 0 && (
            <div role="alert" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 text-warning" aria-hidden /> Schedule conflict
              </p>
              <ul className="mt-1 list-disc pl-5 text-caption text-muted-foreground">
                {conflicts.map((c) => (
                  <li key={c.id}>
                    &ldquo;{c.title}&rdquo; ({toTimeInputValue(c.startTime)}–{toTimeInputValue(c.endTime)})
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-caption text-muted-foreground">You can still save — adjust the times to avoid the overlap.</p>
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving || !title.trim()}>
            {event ? 'Save changes' : 'Create event'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
