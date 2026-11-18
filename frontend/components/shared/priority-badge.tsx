import { cn } from '@/lib/utils';
import type { Priority } from '@backend/types/planner';
import { PRIORITIES } from '@backend/constants/planner';

const PRIORITY_STYLES: Record<Priority, string> = {
  low: 'border-border bg-muted/60 text-muted-foreground',
  medium: 'border-border bg-accent text-foreground',
  high: 'border-warning/25 bg-warning/10 text-warning',
  urgent: 'border-destructive/30 bg-destructive/10 text-destructive',
};

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const label = PRIORITIES.find((p) => p.value === priority)?.label ?? priority;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-caption font-medium',
        PRIORITY_STYLES[priority],
        className,
      )}
    >
      {label}
    </span>
  );
}
