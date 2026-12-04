'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Archive, ArchiveRestore, Pin, PinOff, Plus, Search, SquarePen, StickyNote, Trash2 } from 'lucide-react';
import { useNotes, useGoals, useTasks } from '@/hooks/use-planner-data';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { formatTimestamp } from '@/lib/dates';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SectionHeader } from '@/components/shared/section-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { deleteNote, updateNote } from '@backend/services/notes.service';
import type { Note } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { NoteFormDialog } from '@/features/notes/components/note-form-dialog';
import { NoteViewDialog } from '@/features/notes/components/note-view-dialog';
import { noteCategories, noteLinkTitles, noteSnippet, noteTagCloud } from '@/features/notes/utils/note-utils';

export default function NotesPage() {
  const { notifyDataChanged } = useDataRefresh();
  const notes = useNotes();
  const goals = useGoals();
  const tasks = useTasks();
  const searchParams = useSearchParams();
  const deepLinkNoteId = searchParams.get('note');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [openForm, setOpenForm] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [viewingNote, setViewingNote] = useState<Note | null>(null);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);

  // Global search deep-links here as /notes?note=<id> — open the view
  // dialog once the list has loaded (same pattern as /tasks?task=).
  useEffect(() => {
    if (deepLinkNoteId && !notes.loading) {
      const target = (notes.data ?? []).find((n) => n.id === deepLinkNoteId);
      if (target) setViewingNote(target);
    }
  }, [deepLinkNoteId, notes.loading, notes.data]);

  // Memoized so the filter/useMemo chains below see a stable reference.
  const allNotes = useMemo(() => notes.data ?? [], [notes.data]);
  const categories = useMemo(() => noteCategories(allNotes), [allNotes]);
  const tags = useMemo(() => noteTagCloud(allNotes).slice(0, 12), [allNotes]);

  const visibleNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allNotes
      .filter((note) => note.archived === showArchived)
      .filter((note) => categoryFilter === 'all' || note.category === categoryFilter)
      .filter((note) => !tagFilter || note.tags.includes(tagFilter))
      .filter(
        (note) =>
          !query ||
          note.title.toLowerCase().includes(query) ||
          note.body.toLowerCase().includes(query) ||
          note.tags.some((tag) => tag.toLowerCase().includes(query)),
      );
  }, [allNotes, showArchived, categoryFilter, tagFilter, searchQuery]);

  async function togglePinned(note: Note) {
    try {
      await updateNote(note.id, { pinned: !note.pinned });
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the note');
    }
  }

  async function toggleArchived(note: Note) {
    try {
      await updateNote(note.id, { archived: !note.archived });
      toast.success(note.archived ? 'Note restored' : 'Note archived');
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the note');
    }
  }

  async function handleDelete() {
    const note = deletingNote;
    if (!note) return;
    try {
      await deleteNote(note.id);
      toast.success('Note deleted');
      setDeletingNote(null);
      notifyDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the note');
    }
  }

  function openEdit(note: Note) {
    setEditingNote(note);
    setOpenForm(true);
  }

  function openCreate() {
    setEditingNote(null);
    setOpenForm(true);
  }

  const showSkeleton = notes.loading && !notes.data;
  const hasAnyNotes = allNotes.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Notes" description="Your personal knowledge — searchable, taggable and linked to your work." />

      <NoteFormDialog open={openForm} onOpenChange={setOpenForm} note={editingNote} />
      <NoteViewDialog
        open={viewingNote !== null}
        note={viewingNote}
        goals={goals.data ?? []}
        tasks={tasks.data ?? []}
        onEdit={(note) => {
          setViewingNote(null);
          openEdit(note);
        }}
        onOpenChange={(open) => {
          if (!open) setViewingNote(null);
        }}
      />
      <ConfirmDialog
        open={deletingNote !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingNote(null);
        }}
        title="Delete note?"
        description={
          deletingNote
            ? `Delete "${deletingNote.title}"? This cannot be undone.`
            : 'Delete this note? This cannot be undone.'
        }
        confirmLabel="Delete note"
        onConfirm={handleDelete}
      />

      {showSkeleton ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="space-y-3 p-5">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : notes.error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load data.</p>
          <p className="text-sm">{notes.error}</p>
          <Button onClick={() => notifyDataChanged()} size="sm">
            Retry
          </Button>
        </div>
      ) : !hasAnyNotes ? (
        <EmptyState
          icon={StickyNote}
          title="No notes yet"
          description="Capture formulas, ideas, summaries and anything else worth keeping — with Markdown, tags and links to goals and tasks."
          action={
            <Button onClick={openCreate} size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" /> New note
            </Button>
          }
        />
      ) : (
        <>
          {/* Search + filters */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                placeholder="Search title, body, tags…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
                aria-label="Search notes"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[150px]" aria-label="Filter by category">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant={showArchived ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setShowArchived((v) => !v)}
                className="gap-1.5"
              >
                <Archive className="h-4 w-4" />
                {showArchived ? 'Viewing archived' : 'Show archived'}
              </Button>
              <Button onClick={openCreate} size="sm" className="gap-1.5 sm:px-4">
                <Plus className="h-4 w-4" /> New note
              </Button>
            </div>
          </div>

          {/* Tag chips */}
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTagFilter(null)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-caption transition-colors',
                  tagFilter === null
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                All
              </button>
              {tags.map(({ tag, count }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-caption transition-colors',
                    tagFilter === tag
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  #{tag} <span className="text-muted-foreground/60">{count}</span>
                </button>
              ))}
            </div>
          )}

          {visibleNotes.length === 0 ? (
            <EmptyState
              icon={Search}
              title={showArchived ? 'No archived notes' : 'No notes match'}
              description={
                showArchived
                  ? 'Notes you archive are kept here, out of the way.'
                  : 'Try a different search term, tag or category filter.'
              }
            />
          ) : (
            <div className="space-y-4">
              <SectionHeader
                title={showArchived ? 'Archived notes' : 'All notes'}
                icon={<StickyNote className="section-title-icon" />}
                action={<span className="text-caption text-muted-foreground">{visibleNotes.length} note{visibleNotes.length === 1 ? '' : 's'}</span>}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleNotes.map((note) => {
                  const { goalTitle, taskTitle } = noteLinkTitles(note, goals.data ?? [], tasks.data ?? []);
                  return (
                    <Card
                      key={note.id}
                      className={cn(
                        'group cursor-pointer transition-colors hover:border-primary/40',
                        note.pinned && 'border-primary/40',
                      )}
                      onClick={() => setViewingNote(note)}
                      id={`note-${note.id}`}
                    >
                      <CardContent className="space-y-3 p-5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="min-w-0 flex-1 truncate font-medium" title={note.title}>
                            {note.title}
                          </h3>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePinned(note);
                              }}
                            >
                              {note.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label="Edit note"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEdit(note);
                              }}
                            >
                              <SquarePen className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={note.archived ? 'Restore note' : 'Archive note'}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleArchived(note);
                              }}
                            >
                              {note.archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              aria-label="Delete note"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingNote(note);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-3">{noteSnippet(note.body) || 'Empty note'}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">{note.category}</Badge>
                          {note.tags.slice(0, 3).map((tag) => (
                            <Badge key={tag} variant="secondary" className="text-caption">
                              #{tag}
                            </Badge>
                          ))}
                          {note.tags.length > 3 && (
                            <Badge variant="secondary" className="text-caption">
                              +{note.tags.length - 3}
                            </Badge>
                          )}
                        </div>
                        {(goalTitle || taskTitle) && (
                          <p className="truncate text-caption text-muted-foreground" title={[goalTitle, taskTitle].filter(Boolean).join(' · ')}>
                            {goalTitle && <>Goal: {goalTitle}</>}
                            {goalTitle && taskTitle && ' · '}
                            {taskTitle && <>Task: {taskTitle}</>}
                          </p>
                        )}
                        <p className="text-caption text-muted-foreground/70">
                          {note.pinned && <Pin className="mr-1 inline h-3 w-3 text-primary" aria-label="Pinned" />}
                          Updated {formatTimestamp(note.updatedAt, 'MMM d')}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
