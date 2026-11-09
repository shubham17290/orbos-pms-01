'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { fetchActivities } from '@/services/activity.service';
import { formatDateKey } from '@/lib/dates';
import { Activity, Target, CheckSquare, ListChecks } from 'lucide-react';
import type { ActivityLog } from '@/types/planner';
import { cn } from '@/lib/utils';

const ACTIVITY_TYPES: { value: ActivityLog['type']; label: string; icon: any }[] = [
  { value: 'goal_created', label: 'Goal created', icon: Target },
  { value: 'goal_completed', label: 'Goal completed', icon: Target },
  { value: 'task_created', label: 'Task created', icon: CheckSquare },
  { value: 'task_completed', label: 'Task completed', icon: CheckSquare },
  { value: 'habit_completed', label: 'Habit completed', icon: Activity },
  { value: 'routine_completed', label: 'Routine completed', icon: ListChecks },
];

export default function ActivityPage() {
  const { version, notifyDataChanged } = useDataRefresh();
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | ActivityLog['type']>('all');

  useEffect(() => {
    loadActivities();
  }, [version]);

  async function loadActivities() {
    setLoading(true);
    try {
      const acts = await fetchActivities();
      setActivities(acts);
    } finally {
      setLoading(false);
    }
  }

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

  const filtered = filterType === 'all' ? activities : activities.filter((a) => a.type === filterType);

  return (
    <div className="space-y-6">
      <PageHeader title="Activity" description="Review your completed work and progress history." />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <Select value={filterType} onValueChange={(v) => setFilterType(v as any)}>
                <SelectTrigger>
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
              <span className="text-caption font-medium text-muted-foreground">{filtered.length}</span>
              <span className="text-caption text-muted-foreground">entries</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground mb-3">
                <Activity className="h-6 w-6" aria-hidden />
              </div>
              <p className="text-body text-muted-foreground">No activity yet.</p>
              <p className="text-caption text-muted-foreground">Your completed tasks, goals, and habits will appear here.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((a) => {
                const typeInfo = ACTIVITY_TYPES.find((t) => t.value === a.type);
                return (
                  <div key={a.id} className="flex items-center gap-3 p-3 rounded-lg border border-transparent hover:bg-secondary/50 transition-colors">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted/50 text-muted-foreground shrink-0">
                      {typeInfo?.icon && <typeInfo.icon className="h-4 w-4" aria-hidden />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-body font-medium text-foreground truncate">{a.title}</p>
                      <p className="text-caption text-muted-foreground truncate">{a.description ?? 'No details'}</p>
                    </div>
                    <div className="flex items-end gap-1">
                      <Badge variant="outline" className="text-caption">{typeInfo?.label}</Badge>
                      <span className="text-caption text-muted-foreground">{formatDateKey(a.createdAt, 'MMM d, yyyy · h:mm a')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
