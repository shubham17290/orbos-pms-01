import { requireUserId } from '../lib/current-user';
import { NotFoundError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  noteInputSchema,
  notePatchSchema,
  parseInput,
  uuidSchema,
} from '../lib/validation';
import type { Note } from '../types/planner';
import { mapNote, type NoteRow } from './mappers';
import { toApiError, unwrap } from './result';

export interface NoteInput {
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  archived: boolean;
  tags: string[];
  goalId: string | null;
  taskId: string | null;
}

export type NotePatch = Partial<NoteInput>;

export interface FetchNotesOptions {
  /** Archived notes are hidden by default; pass true to list only archived
   * ones or false for only active ones. `undefined` lists everything. */
  archived?: boolean;
  /** Case-insensitive substring match against title or body. */
  search?: string;
  /** Tag equality: notes whose tags array contains this tag. */
  tag?: string;
  category?: string;
  goalId?: string;
  taskId?: string;
}

/** Characters that are syntax inside a PostgREST `or=` filter list. The
 * search term is user input, so strip them before embedding it — otherwise
 * a term like `a),title.eq.b` would change the filter expression. RLS still
 * scopes every query to the caller, so this is correctness hygiene, not a
 * security boundary. */
function sanitizeSearchTerm(term: string): string {
  return term.replace(/[(),*]/g, ' ').trim().slice(0, 80);
}

async function fetchNoteRow(id: string, userId: string): Promise<NoteRow | null> {
  const { data, error } = await getSupabase()
    .from('notes')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as NoteRow | null) ?? null;
}

async function requireNoteRow(id: string, userId: string): Promise<NoteRow> {
  const row = await fetchNoteRow(id, userId);
  if (!row) throw new NotFoundError('Note', id);
  return row;
}

/**
 * Notes for the current user, pinned first, then most recently edited.
 * Filters are server-side (`.eq` / `.contains` / `.or(ilike)`); the page
 * may additionally narrow client-side without reloading.
 */
export async function fetchNotes(options?: FetchNotesOptions): Promise<Note[]> {
  const userId = await requireUserId();
  let query = getSupabase().from('notes').select('*').eq('user_id', userId);
  if (options?.archived !== undefined) query = query.eq('archived', options.archived);
  if (options?.category) query = query.eq('category', options.category);
  if (options?.goalId) query = query.eq('goal_id', options.goalId);
  if (options?.taskId) query = query.eq('task_id', options.taskId);
  if (options?.tag) query = query.contains('tags', [options.tag]);
  const search = options?.search ? sanitizeSearchTerm(options.search) : '';
  if (search) {
    query = query.or(`title.ilike.%${search}%,body.ilike.%${search}%`);
  }
  query = query.order('pinned', { ascending: false }).order('updated_at', { ascending: false });
  const rows = unwrap(await query) as NoteRow[];
  return rows.map(mapNote);
}

export async function fetchNote(id: string): Promise<Note | null> {
  const noteId = parseInput(uuidSchema, id, 'Note id');
  const userId = await requireUserId();
  const row = await fetchNoteRow(noteId, userId);
  return row ? mapNote(row) : null;
}

export async function createNote(input: NoteInput): Promise<Note> {
  const values = parseInput(noteInputSchema, input, 'Note');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('notes')
      .insert({
        user_id: userId,
        title: values.title,
        body: values.body,
        category: values.category,
        pinned: values.pinned,
        archived: values.archived,
        tags: values.tags,
        goal_id: values.goalId,
        task_id: values.taskId,
      })
      .select('*')
      .single(),
  ) as NoteRow;
  return mapNote(row);
}

export async function updateNote(id: string, patch: NotePatch): Promise<void> {
  const noteId = parseInput(uuidSchema, id, 'Note id');
  const values = parseInput(notePatchSchema, patch, 'Note');
  const userId = await requireUserId();
  await requireNoteRow(noteId, userId);
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.title !== undefined) update.title = values.title;
  if (values.body !== undefined) update.body = values.body;
  if (values.category !== undefined) update.category = values.category;
  if (values.pinned !== undefined) update.pinned = values.pinned;
  if (values.archived !== undefined) update.archived = values.archived;
  if (values.tags !== undefined) update.tags = values.tags;
  if (values.goalId !== undefined) update.goal_id = values.goalId;
  if (values.taskId !== undefined) update.task_id = values.taskId;
  if (Object.keys(update).length > 1) {
    const { error } = await getSupabase()
      .from('notes')
      .update(update)
      .eq('id', noteId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
}

export async function deleteNote(id: string): Promise<void> {
  const noteId = parseInput(uuidSchema, id, 'Note id');
  const userId = await requireUserId();
  await requireNoteRow(noteId, userId);
  const { error } = await getSupabase()
    .from('notes')
    .delete()
    .eq('id', noteId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}
