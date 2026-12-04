'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckSquare, StickyNote, Target } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { NAV_ITEMS } from '@/config/navigation';
import { useGoals, useNotes, useTasks } from '@/hooks/use-planner-data';
import { formatDateKey } from '@/lib/dates';

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const router = useRouter();

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, tasks, goals and notes..." />
      <CommandList>
        <CommandEmpty>No matches found.</CommandEmpty>
        <CommandGroup heading="Pages">
          {NAV_ITEMS.map((item) => (
            <CommandItem key={item.href} value={`page ${item.label}`} onSelect={() => navigate(item.href)}>
              <item.icon className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        {open && <SearchResults onNavigate={navigate} />}
      </CommandList>
    </CommandDialog>
  );
}

function SearchResults({ onNavigate }: { onNavigate: (href: string) => void }) {
  const goals = useGoals();
  const tasks = useTasks();
  const notes = useNotes();
  /* Each section shows at most 10 rows; "Show all" expands that section in
     place. Without the cap a large task list renders hundreds of rows. */
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [showAllGoals, setShowAllGoals] = useState(false);
  const [showAllNotes, setShowAllNotes] = useState(false);
  const visibleTasks = showAllTasks ? (tasks.data ?? []) : (tasks.data ?? []).slice(0, 10);
  const visibleGoals = showAllGoals ? (goals.data ?? []) : (goals.data ?? []).slice(0, 10);
  const visibleNotes = showAllNotes ? (notes.data ?? []) : (notes.data ?? []).slice(0, 10);

  return (
    <>
      {tasks.data && tasks.data.length > 0 && (
        <CommandGroup heading="Tasks">
          {visibleTasks.map((task) => (
            <CommandItem
              key={task.id}
              value={`task ${task.title} ${task.category}`}
              onSelect={() => onNavigate(`/tasks?task=${task.id}`)}
            >
              <CheckSquare className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="block truncate">{task.title}</span>
              {task.dueDate && (
                <span className="ml-auto pl-3 text-caption text-muted-foreground">{formatDateKey(task.dueDate, 'MMM d')}</span>
              )}
            </CommandItem>
          ))}
          {!showAllTasks && tasks.data.length > 10 && (
            <CommandItem value="show all tasks" onSelect={() => setShowAllTasks(true)}>
              <span className="text-caption font-medium text-primary">Show all {tasks.data.length} tasks</span>
            </CommandItem>
          )}
        </CommandGroup>
      )}
      {goals.data && goals.data.length > 0 && (
        <CommandGroup heading="Goals">
          {visibleGoals.map((goal) => (
            <CommandItem key={goal.id} value={`goal ${goal.title} ${goal.category}`} onSelect={() => onNavigate(`/goals/${goal.id}`)}>
              <Target className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="block truncate">{goal.title}</span>
            </CommandItem>
          ))}
          {!showAllGoals && goals.data.length > 10 && (
            <CommandItem value="show all goals" onSelect={() => setShowAllGoals(true)}>
              <span className="text-caption font-medium text-primary">Show all {goals.data.length} goals</span>
            </CommandItem>
          )}
        </CommandGroup>
      )}
      {notes.data && notes.data.length > 0 && (
        <CommandGroup heading="Notes">
          {visibleNotes.map((note) => (
            <CommandItem
              key={note.id}
              value={`note ${note.title} ${note.category} ${note.tags.join(' ')}`}
              onSelect={() => onNavigate(`/notes?note=${note.id}`)}
            >
              <StickyNote className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="block truncate">{note.title}</span>
              {note.pinned && (
                <span className="ml-auto pl-3 text-caption text-muted-foreground">Pinned</span>
              )}
            </CommandItem>
          ))}
          {!showAllNotes && notes.data.length > 10 && (
            <CommandItem value="show all notes" onSelect={() => setShowAllNotes(true)}>
              <span className="text-caption font-medium text-primary">Show all {notes.data.length} notes</span>
            </CommandItem>
          )}
        </CommandGroup>
      )}
    </>
  );
}
