'use client';

import { CheckCircle2, CircleOff, Loader2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { AiAction } from '@backend/types/planner';

const TOOL_LABELS: Record<string, string> = {
  create_task: 'Create task',
  create_goal: 'Create goal',
  create_milestone: 'Add milestone',
  update_task: 'Update task',
  create_calendar_event: 'Create event',
};

interface ActionCardProps {
  action: AiAction;
  onApprove: (action: AiAction) => void;
  onReject: (action: AiAction) => void;
  busy?: boolean;
}

/** One proposed write action (spec §13: "AI-generated recommendations must
 * be distinguishable from actual records", "Important actions require user
 * confirmation"). Shows the full arguments before approval and the actual
 * outcome after execution — never a fabricated success. */
export function ActionCard({ action, onApprove, onReject, busy }: ActionCardProps) {
  const pending = action.status === 'pending';
  const statusBadge =
    action.status === 'executed' ? (
      <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" /> Executed</Badge>
    ) : action.status === 'failed' ? (
      <Badge variant="destructive" className="gap-1"><XCircle className="h-3 w-3" /> Failed</Badge>
    ) : action.status === 'approved' ? (
      <Badge variant="secondary" className="gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Executing…</Badge>
    ) : action.status === 'rejected' ? (
      <Badge variant="outline" className="gap-1"><CircleOff className="h-3 w-3" /> Rejected</Badge>
    ) : (
      <Badge variant="secondary" className="gap-1">Proposal</Badge>
    );

  return (
    <Card className={pending ? 'border-primary/40' : 'opacity-90'}>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-body font-medium">{TOOL_LABELS[action.toolName] ?? action.toolName}</span>
          {statusBadge}
        </div>
        <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 text-caption">
          {JSON.stringify(action.arguments, null, 2)}
        </pre>
        {action.result && (
          <p className="text-caption text-muted-foreground">
            {action.status === 'failed'
              ? `Execution failed: ${String((action.result as { error?: string }).error ?? 'unknown error')}`
              : `Outcome: ${JSON.stringify(action.result)}`}
          </p>
        )}
        {pending && (
          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => onApprove(action)}>
              <CheckCircle2 className="h-4 w-4" /> Approve
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => onReject(action)}>
              <XCircle className="h-4 w-4" /> Reject
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
