'use client';

import { useEffect, useState } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useGoals, useTasks } from '@/hooks/use-planner-data';
import { toast } from 'sonner';
import { createNote, updateNote } from '@backend/services/notes.service';
import type { Note } from '@backend/types/planner';
import { parseTagsInput } from '../utils/note-utils';

interface NoteFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present → edit mode; absent → create mode. */
  note?: Note | null;
}

/** Create/edit dialog for personal notes. Deliberately an explicit save
 * (no autosave): the spec defers autosave until reliable save confirmation
 * and conflict handling exist. Pinned/archived flags are managed from the
 * note card, not here. */
export function NoteFormDialog({ open, onOpenChange, note }: NoteFormDialogProps) {
  const goals = useGoals();
  const tasks = useTasks();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('General');
  const [tags, setTags] = useState('');
  const [goalId, setGoalId] = useState<string>('none');
  const [taskId, setTaskId] = useState<string>('none');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the form each time the dialog opens (or switches notes).
  useEffect(() => {
    if (!open) return;
    setTitle(note?.title ?? '');
    setBody(note?.body ?? '');
    setCategory(note?.category ?? 'General');
    setTags(note?.tags.join(', ') ?? '');
    setGoalId(note?.goalId ?? 'none');
    setTaskId(note?.taskId ?? 'none');
    setError(null);
  }, [open, note]);

  async function handleSubmit() {
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    setSaving(true);
    setError(null);
    const parsedGoalId = goalId === 'none' ? null : goalId;
    const parsedTaskId = taskId === 'none' ? null : taskId;
    try {
      if (note) {
        await updateNote(note.id, {
          title,
          body,
          category: category.trim() || 'General',
          tags: parseTagsInput(tags),
          goalId: parsedGoalId,
          taskId: parsedTaskId,
        });
        toast.success('Note updated');
      } else {
        await createNote({
          title,
          body,
          category: category.trim() || 'General',
          pinned: false,
          archived: false,
          tags: parseTagsInput(tags),
          goalId: parsedGoalId,
          taskId: parsedTaskId,
        });
        toast.success('Note created');
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the note');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{note ? 'Edit note' : 'New note'}</DialogTitle>
          <DialogDescription>
            Markdown is supported — headings, lists, links and code blocks.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="note-title">Title</Label>
            <Input
              id="note-title"
              placeholder="e.g. DBMS chapter summaries"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="note-body">Note</Label>
            <Textarea
              id="note-body"
              placeholder={'Write anything worth keeping…\n\n## Heading\n- list item\n`code`'}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="note-category">Category</Label>
              <Input
                id="note-category"
                placeholder="General"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={50}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="note-tags">Tags</Label>
              <Input
                id="note-tags"
                placeholder="dbms, exam, revision"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="note-goal">Linked goal</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger id="note-goal" aria-label="Linked goal">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {(goals.data ?? []).map((goal) => (
                    <SelectItem key={goal.id} value={goal.id}>
                      {goal.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="note-task">Linked task</Label>
              <Select value={taskId} onValueChange={setTaskId}>
                <SelectTrigger id="note-task" aria-label="Linked task">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {(tasks.data ?? []).map((task) => (
                    <SelectItem key={task.id} value={task.id}>
                      {task.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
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
            {note ? 'Save changes' : 'Create note'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
