'use client';

import ReactMarkdown from 'react-markdown';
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
          <ReactMarkdown
            components={{
              h1: (props) => <h1 className="mb-2 mt-4 text-xl font-semibold first:mt-0" {...props} />,
              h2: (props) => <h2 className="mb-2 mt-4 text-lg font-semibold first:mt-0" {...props} />,
              h3: (props) => <h3 className="mb-1.5 mt-3 font-semibold first:mt-0" {...props} />,
              p: (props) => <p className="mb-3 leading-relaxed last:mb-0" {...props} />,
              ul: (props) => <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0" {...props} />,
              ol: (props) => <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0" {...props} />,
              li: (props) => <li className="leading-relaxed" {...props} />,
              blockquote: (props) => (
                <blockquote className="mb-3 border-l-2 border-border pl-3 text-muted-foreground" {...props} />
              ),
              code: ({ className, children, ...props }) =>
                className ? (
                  <code className={`block overflow-x-auto rounded-md bg-muted p-3 text-sm ${className}`} {...props}>
                    {children}
                  </code>
                ) : (
                  <code className="rounded bg-muted px-1 py-0.5 text-sm" {...props}>
                    {children}
                  </code>
                ),
              pre: (props) => <pre className="mb-3 last:mb-0" {...props} />,
              a: (props) => <a className="text-primary underline underline-offset-2" target="_blank" rel="noreferrer" {...props} />,
              hr: () => <hr className="my-4 border-border" />,
            }}
          >
            {note.body || '*This note is empty.*'}
          </ReactMarkdown>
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
