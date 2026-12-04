'use client';

import { MarkdownContent } from '@/components/shared/markdown-content';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatTimestamp } from '@/lib/dates';
import type { Note } from '@backend/types/planner';
import { noteLinkTitles } from '../utils/note-utils';

interface NoteViewDialogProps {
  open: boolean;
  note: Note | null;
  goals: { id: string; title: string }[];
  tasks: { id: string; title: string }[];
  onEdit: (note: Note) => void;
  onOpenChange: (open: boolean) => void;
}

/**
 * Read view for a note. The body is rendered as Markdown via
 * react-markdown — raw HTML in the note body is NOT rendered
 * (react-markdown skips HTML nodes by default), so a malicious/accidental
 * `<script>` stays inert text. AI-generated content will be labelled at
 * the call site when the assistant module arrives (spec §13).
 */
export function NoteViewDialog({ open, note, goals, tasks, onEdit, onOpenChange }: NoteViewDialogProps) {
  if (!note) return null;
  const { goalTitle, taskTitle } = noteLinkTitles(note, goals as never, tasks as never);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-left">{note.title}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="outline">{note.category}</Badge>
              {note.pinned && <Badge variant="secondary">Pinned</Badge>}
              <span className="text-caption">Updated {formatTimestamp(note.updatedAt, 'MMM d, yyyy')}</span>
              {note.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="text-caption">
                  #{tag}
                </Badge>
              ))}
              {goalTitle && <Badge variant="outline">Goal: {goalTitle}</Badge>}
              {taskTitle && <Badge variant="outline">Task: {taskTitle}</Badge>}
            </div>
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0">
          <MarkdownContent>{note.body || '*This note is empty.*'}</MarkdownContent>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => {
            onOpenChange(false);
            onEdit(note);
          }}
        >
          Edit note
        </Button>
      </DialogContent>
    </Dialog>
  );
}
