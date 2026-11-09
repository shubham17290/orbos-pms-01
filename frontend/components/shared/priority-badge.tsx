import { cn } from '@/lib/utils';
import type { Priority } from '@backend/types/planner';
import { PRIORITIES } from '@backend/constants/planner';

const PRIORITY_STYLES: Record<Priority, string> = {
  low: 'bg-secondary text-secondary-foreground',
  medium: 'bg-accent text-accent-foreground',
  high: 'bg-warning/15 text-warning',
  urgent: 'bg-destructive/15 text-destructive',
};

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const label = PRIORITIES.find((p) => p.value === priority)?.label ?? priority;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium',
        PRIORITY_STYLES[priority],
        className,
      )}
    >
      {label}
    </span>
  );
}
