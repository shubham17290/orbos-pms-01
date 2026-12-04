import { requireUserId } from '../lib/current-user';
import { NotFoundError, ValidationError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  eventInputSchema,
  eventPatchSchema,
  parseInput,
  uuidSchema,
} from '../lib/validation';
import type { CalendarEvent } from '../types/planner';
import { mapCalendarEvent, type CalendarEventRow } from './mappers';
import { toApiError, unwrap } from './result';

export interface EventInput {
  title: string;
  description: string;
  category: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
}

export type EventPatch = Partial<EventInput>;

export interface FetchEventsRange {
  /** Inclusive lower bound on `start_time` (ISO string). */
  from?: string;
  /** Inclusive upper bound on `start_time` (ISO string). */
  to?: string;
}

/** The stored row shape needed for overlap checks (subset). */
export type ConflictSource = Pick<CalendarEvent, 'id' | 'title' | 'startTime' | 'endTime' | 'allDay'>;

/**
 * Pure overlap rule (spec Module 05 "Schedule conflict detection"): two
 * timed events conflict when each starts before the other ends. All-day
 * events block the whole day in display but are deliberately excluded
 * from conflict warnings — they carry no times a timed event could
 * "collide" with more specifically than the day itself already shows.
 */
export function eventsOverlap(a: ConflictSource, b: ConflictSource): boolean {
  if (a.allDay || b.allDay) return false;
  const aStart = Date.parse(a.startTime);
  const aEnd = Date.parse(a.endTime);
  const bStart = Date.parse(b.startTime);
  const bEnd = Date.parse(b.endTime);
  return aStart < bEnd && bStart < aEnd;
}

/** Conflicts for a candidate event against a set of the user's events,
 * excluding itself (for edits). Candidate all-day events never conflict. */
export function findEventConflicts(
  candidate: { startTime: string; endTime: string; allDay: boolean; id?: string },
  events: ConflictSource[],
): CalendarEvent[] {
  return events.filter(
    (event) =>
      event.id !== candidate.id &&
      eventsOverlap(
        { id: candidate.id ?? '', title: '', startTime: candidate.startTime, endTime: candidate.endTime, allDay: candidate.allDay },
        event,
      ),
  ) as CalendarEvent[];
}

async function fetchEventRow(id: string, userId: string): Promise<CalendarEventRow | null> {
  const { data, error } = await getSupabase()
    .from('calendar_events')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as CalendarEventRow | null) ?? null;
}

async function requireEventRow(id: string, userId: string): Promise<CalendarEventRow> {
  const row = await fetchEventRow(id, userId);
  if (!row) throw new NotFoundError('Event', id);
  return row;
}

/**
 * Events for the current user, soonest first. Optional inclusive range on
 * `start_time` for month/week/day reads (spec: "Date-based retrieval").
 */
export async function fetchEvents(range?: FetchEventsRange): Promise<CalendarEvent[]> {
  const userId = await requireUserId();
  let query = getSupabase().from('calendar_events').select('*').eq('user_id', userId);
  if (range?.from) query = query.gte('start_time', range.from);
  if (range?.to) query = query.lte('start_time', range.to);
  query = query.order('start_time', { ascending: true });
  const rows = unwrap(await query) as CalendarEventRow[];
  return rows.map(mapCalendarEvent);
}

export async function fetchEvent(id: string): Promise<CalendarEvent | null> {
  const eventId = parseInput(uuidSchema, id, 'Event id');
  const userId = await requireUserId();
  const row = await fetchEventRow(eventId, userId);
  return row ? mapCalendarEvent(row) : null;
}

export async function createEvent(input: EventInput): Promise<CalendarEvent> {
  const values = parseInput(eventInputSchema, input, 'Event');
  if (Date.parse(values.endTime) < Date.parse(values.startTime)) {
    throw new ValidationError('End time cannot be before the start time.', [
      'endTime: End time cannot be before the start time',
    ]);
  }
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('calendar_events')
      .insert({
        user_id: userId,
        title: values.title,
        description: values.description,
        category: values.category,
        start_time: new Date(values.startTime).toISOString(),
        end_time: new Date(values.endTime).toISOString(),
        all_day: values.allDay,
      })
      .select('*')
      .single(),
  ) as CalendarEventRow;
  return mapCalendarEvent(row);
}

export async function updateEvent(id: string, patch: EventPatch): Promise<void> {
  const eventId = parseInput(uuidSchema, id, 'Event id');
  const values = parseInput(eventPatchSchema, patch, 'Event');
  const userId = await requireUserId();
  const current = await requireEventRow(eventId, userId);
  const effectiveStart = values.startTime ?? current.start_time;
  const effectiveEnd = values.endTime ?? current.end_time;
  if (Date.parse(effectiveEnd) < Date.parse(effectiveStart)) {
    throw new ValidationError('End time cannot be before the start time.', [
      'endTime: End time cannot be before the start time',
    ]);
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.title !== undefined) update.title = values.title;
  if (values.description !== undefined) update.description = values.description;
  if (values.category !== undefined) update.category = values.category;
  if (values.startTime !== undefined) update.start_time = new Date(values.startTime).toISOString();
  if (values.endTime !== undefined) update.end_time = new Date(values.endTime).toISOString();
  if (values.allDay !== undefined) update.all_day = values.allDay;
  if (Object.keys(update).length > 1) {
    const { error } = await getSupabase()
      .from('calendar_events')
      .update(update)
      .eq('id', eventId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
}

export async function deleteEvent(id: string): Promise<void> {
  const eventId = parseInput(uuidSchema, id, 'Event id');
  const userId = await requireUserId();
  await requireEventRow(eventId, userId);
  const { error } = await getSupabase()
    .from('calendar_events')
    .delete()
    .eq('id', eventId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}
