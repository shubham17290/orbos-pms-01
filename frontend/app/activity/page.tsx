'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { fetchActivities } from '@backend/services/activity.service';
import { formatTimestamp } from '@/lib/dates';
import { Activity, Target, CheckSquare, ListChecks } from 'lucide-react';
import type { ActivityLog } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/shared/empty-state';

const ACTIVITY_TYPES: { value: ActivityLog['type']; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'goal_created', label: 'Goal created', icon: Target },
  { value: 'goal_completed', label: 'Goal completed', icon: Target },
  { value: 'task_created', label: 'Task created', icon: CheckSquare },
  { value: 'task_completed', label: 'Task completed', icon: CheckSquare },
  { value: 'habit_completed', label: 'Habit completed', icon: Activity },
  { value: 'routine_completed', label: 'Routine completed', icon: ListChecks },
];

const PAGE_SIZE = 100;

export default function ActivityPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | ActivityLog['type']>('all');
  // Server-side period filter: 'all' loads everything, 7/30 restrict with
  // created_at >= now - N days.
  const [filterPeriod, setFilterPeriod] = useState<'all' | '7' | '30'>('all');
  const [hasMore, setHasMore] = useState(false);

  // A filter change resets to page 1 (offset 0); a data refresh does too.
  // `currentLength` is passed in by the caller so the loader does not
  // depend on `activities` (which would re-trigger the effect on every page).
  const loadActivities = useCallback(
    async (reset: boolean, currentLength = 0) => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        // Server-side type filter + .range() page: activity_logs is
        // append-only, so the page no longer loads and renders every row.
        const from = reset ? 0 : currentLength;
        const since =
          filterPeriod === 'all'
            ? undefined
            : new Date(Date.now() - Number(filterPeriod) * 24 * 60 * 60 * 1000).toISOString();
        const acts = await fetchActivities({
          type: filterType === 'all' ? undefined : filterType,
          since,
          from,
          limit: PAGE_SIZE,
        });
        setActivities((prev) => (reset ? acts : [...prev, ...acts]));
        setHasMore(acts.length === PAGE_SIZE);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load activity');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filterType, filterPeriod],
  );

  useEffect(() => {
    loadActivities(true);
  }, [version, loadActivities]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Activity" description="Review your completed work and progress history." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Activity" description="Review your completed work and progress history." />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
          <p className="font-medium">Unable to load activity.</p>
          <p className="text-sm">{error}</p>
          <Button onClick={() => loadActivities(true)} size="sm">Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Activity" description="Review your completed work and progress history." />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <Select value={filterPeriod} onValueChange={(v) => setFilterPeriod(v as 'all' | '7' | '30')}>
                <SelectTrigger aria-label="Filter by period" className="w-[150px]">
                  <SelectValue placeholder="All time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterType} onValueChange={(v) => setFilterType(v as any)}>
                <SelectTrigger aria-label="Filter by type">
                  <SelectValue placeholder="All activity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All activity</SelectItem>
                  {ACTIVITY_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-caption font-medium text-muted-foreground">{activities.length}</span>
              <span className="text-caption text-muted-foreground">entries</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity yet"
              description="Your completed tasks, goals, and habits will appear here."
            />
          ) : (
            <div className="space-y-2">
              {activities.map((a) => {
                const typeInfo = ACTIVITY_TYPES.find((t) => t.value === a.type);
                return (
                  <div key={a.id} className="flex items-center gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted/50 text-muted-foreground shrink-0">
                      {typeInfo && <typeInfo.icon className="h-4 w-4" aria-hidden />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-body font-medium text-foreground truncate">{a.title}</p>
                      <p className="text-caption text-muted-foreground truncate">{a.description ?? 'No details'}</p>
                    </div>
                    <div className="flex items-end gap-1">
                      <Badge variant="outline" className="text-caption">{typeInfo?.label}</Badge>
                      <span className="text-caption text-muted-foreground">{formatTimestamp(a.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
              {hasMore && (
                <div className="pt-2 text-center">
                  <Button variant="outline" size="sm" onClick={() => loadActivities(false, activities.length)} disabled={loadingMore}>
                    {loadingMore ? 'Loading…' : 'Load more'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
