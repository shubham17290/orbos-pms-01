'use client';

import { useRouter } from 'next/navigation';
import { CheckSquare, Target } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { NAV_ITEMS } from '@/config/navigation';
import { useGoals, useTasks } from '@/hooks/use-planner-data';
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
      <CommandInput placeholder="Search pages, tasks and goals..." />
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

  return (
    <>
      {tasks.data && tasks.data.length > 0 && (
        <CommandGroup heading="Tasks">
          {tasks.data.map((task) => (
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
        </CommandGroup>
      )}
      {goals.data && goals.data.length > 0 && (
        <CommandGroup heading="Goals">
          {goals.data.map((goal) => (
            <CommandItem key={goal.id} value={`goal ${goal.title} ${goal.category}`} onSelect={() => onNavigate(`/goals/${goal.id}`)}>
              <Target className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="block truncate">{goal.title}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
    </>
  );
}
