import type { ActivityLog } from '@/types/planner';
import { store } from '@/services/store';

export async function fetchActivities(): Promise<ActivityLog[]> {
  return store.getActivities();
}

export async function addActivityLog(input: {
  type: ActivityLog['type'];
  entityType: ActivityLog['entityType'];
  entityId: string;
  title: string;
  description: string | null;
}): Promise<ActivityLog> {
  return store.addActivity(input);
}
