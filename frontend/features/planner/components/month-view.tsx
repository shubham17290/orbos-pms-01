'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { addMonths, format } from 'date-fns';
import { buildMonthGrid, isInMonth } from '../utils/planner-layout';

interface MonthEventChip {
  id: string;
  title: string;
}

interface MonthViewProps {
  monthDate: Date;
  weekStartsOn: 0 | 1;
  today: string;
  selectedDate: string;
  /** Events grouped by date key (already localized to day buckets). */
  eventsByDate: Record<string, MonthEventChip[]>;
  /** Open task deadlines grouped by date key. */
  tasksByDate: Record<string, number>;
  onSelectDay: (dateKey: string) => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

const WEEK_LABELS_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_LABELS_SUN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Monthly planner: shows both scheduled events (chips) and task deadline
 * counts per day — the two are visibly different, per spec Module 10.
 * Clicking a day opens it in the Day view. */
export function MonthView({
  monthDate,
  weekStartsOn,
  today,
  selectedDate,
  eventsByDate,
  tasksByDate,
  onSelectDay,
  onPreviousMonth,
  onNextMonth,
}: MonthViewProps) {
  const weeks = buildMonthGrid(monthDate, weekStartsOn);
  const labels = weekStartsOn === 1 ? WEEK_LABELS_MON : WEEK_LABELS_SUN;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-heading font-semibold text-foreground">{format(monthDate, 'MMMM yyyy')}</h3>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={onPreviousMonth} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={onNextMonth} aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-border pb-1 text-center text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {labels.map((label) => (
          <div key={label} role="columnheader">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-rows-6 gap-1">
        {weeks.map((week, weekIndex) => (
          <div key={`week-${weekIndex}`} className="grid grid-cols-7 gap-1">
            {week.map((dateKey) => {
              const inMonth = isInMonth(dateKey, monthDate);
              const dayEvents = eventsByDate[dateKey] ?? [];
              const deadlineCount = tasksByDate[dateKey] ?? 0;
              const dayNumber = Number(dateKey.slice(8, 10));
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onSelectDay(dateKey)}
                  className={cn(
                    'flex min-h-[72px] flex-col gap-1 rounded-md border border-border p-1.5 text-left transition-colors hover:bg-secondary/60',
                    !inMonth && 'opacity-40',
                    dateKey === today && 'border-primary/60',
                    dateKey === selectedDate && 'bg-secondary',
                  )}
                  aria-label={`${format(new Date(dateKey), 'MMMM d')} — ${dayEvents.length} events, ${deadlineCount} tasks due`}
                >
                  <span
                    className={cn(
                      'text-caption font-medium',
                      dateKey === today ? 'text-primary' : 'text-foreground',
                    )}
                  >
                    {dayNumber}
                  </span>
                  {dayEvents.slice(0, 2).map((event) => (
                    <span
                      key={event.id}
                      className="truncate rounded-sm bg-primary/15 px-1 text-[10px] text-primary"
                    >
                      {event.title}
                    </span>
                  ))}
                  {dayEvents.length > 2 && (
                    <span className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</span>
                  )}
                  {deadlineCount > 0 && (
                    <span className="text-[10px] text-muted-foreground">
                      {deadlineCount} task{deadlineCount !== 1 ? 's' : ''} due
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export { addMonths };
