import { z } from 'zod';
import { WRITE_TOOLS, writeToolsPrompt, type ReadToolContext } from './tools';
import type { AiToolName } from '../../types/planner';
import { ApiError } from '../errors';

/**
 * The orchestration layer (spec §13 "AI ACTION WORKFLOW"): receive the
 * user's request → retrieve authorized context (read tools) → build a
 * grounded system prompt → call the LLM → extract PROPOSED actions from
 * the documented JSON block → validate each against the write tool's real
 * schema → return { reply, proposals } for the client to persist and for
 * the user to approve/reject. This module NEVER executes a write action.
 */

const proposalSchema = z.object({
  tool: z.string(),
  arguments: z.record(z.unknown()),
  reason: z.string().optional(),
});

/** Extracts ```json … ``` blocks and any bare {...} "actions" object the
 * model emitted. Tolerant on purpose: providers differ in how strictly
 * they follow the format, and an unparsable block must not lose the reply
 * text (it just yields no proposals). */
export function extractProposals(reply: string): Array<{ tool: AiToolName; arguments: Record<string, unknown>; reason?: string }> {
  const proposals: Array<{ tool: AiToolName; arguments: Record<string, unknown>; reason?: string }> = [];
  const fencePattern = /```(?:json)?\s*([\s\S]*?)```/g;
  const candidates: string[] = [];
  let match = fencePattern.exec(reply);
  while (match !== null) {
    candidates.push(match[1]);
    match = fencePattern.exec(reply);
  }

  const parseCandidate = (candidate: string): number => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { actions?: unknown[] }).actions)
          ? (parsed as { actions: unknown[] }).actions
          : [];
      for (const item of list) {
        const parsedItem = proposalSchema.safeParse(item);
        if (!parsedItem.success) continue;
        const toolName = parsedItem.data.tool as AiToolName;
        if (!(toolName in WRITE_TOOLS)) continue;
        proposals.push({ tool: toolName, arguments: parsedItem.data.arguments, reason: parsedItem.data.reason });
      }
      return list.length;
    } catch {
      // Non-JSON block: ignore — the plain reply text still stands.
      return 0;
    }
  };

  let fencedFound = 0;
  for (const candidate of candidates) {
    fencedFound += parseCandidate(candidate);
  }
  // Fallback for models that emit a bare JSON object without fencing —
  // only when no fenced block produced anything (avoids double-parsing).
  if (fencedFound === 0) {
    const actionObject = reply.match(/\{[\s\S]*"actions"[\s\S]*\}/);
    if (actionObject) parseCandidate(actionObject[0]);
  }
  return proposals;
}

/** Validates a proposal against the write tool's REAL schema. Invalid
 * proposals never become pending actions (spec §13 step 6: "Validate
 * action arguments"). Throws ApiError('validation_error')-shaped errors
 * via ValidationError in the service layer; here we return null instead
 * so a single bad proposal doesn't sink its siblings. */
export function validateProposal(
  tool: AiToolName,
  args: Record<string, unknown>,
): Record<string, unknown> | null {
  const spec = WRITE_TOOLS[tool];
  if (!spec) return null;
  const parsed = spec.argsSchema.safeParse(args);
  return parsed.success ? (parsed.data as Record<string, unknown>) : null;
}

export interface OrchestratorDeps {
  today: string;
  readContext: Record<string, unknown>;
  llmChat: (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) => Promise<{ content: string }>;
}

export interface OrchestratorResult {
  reply: string;
  proposals: Array<{ tool: AiToolName; arguments: Record<string, unknown>; reason?: string; validated: Record<string, unknown> | null }>;
  toolContext: Record<string, unknown>;
}

function buildSystemPrompt(today: string, readContext: Record<string, unknown>): string {
  return [
    'You are the Orb OS Personal Assistant. You help the user manage THEIR OWN goals, tasks, milestones, habits, events and plans.',
    '',
    'GROUND RULES (non-negotiable):',
    '- Use ONLY the data in the <user_context> block below. Never invent personal history, tasks, goals or dates. If something is not in the context, say you do not know.',
    '- Distinguish recommendations from records: when you summarize, say what is a recorded fact vs what you suggest.',
    '- You CANNOT modify anything directly. To create or change anything, PROPOSE an action and wait for the user to approve it.',
    '- To propose one or more actions, end your reply with a ```json block containing {"actions": [{"tool": "<tool_name>", "arguments": {...}, "reason": "why"}]}.',
    '- Available write tools (proposal-only):',
    writeToolsPrompt(),
    "- Keep replies concise and practical. Today's date is " + today + '.',
    '',
    '<user_context>',
    JSON.stringify(readContext),
    '</user_context>',
  ].join('\n');
}

export async function runAssistantTurn(
  userMessage: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  deps: OrchestratorDeps & ReadToolContext,
): Promise<OrchestratorResult> {
  if (!userMessage.trim()) {
    throw new ApiError('validation_error', 'Message cannot be empty');
  }
  const systemPrompt = buildSystemPrompt(deps.today, deps.readContext);
  const llmMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user' as const, content: userMessage },
  ];
  const completion = await deps.llmChat(llmMessages);
  const rawProposals = extractProposals(completion.content);
  const proposals = rawProposals.map((proposal) => ({
    ...proposal,
    validated: validateProposal(proposal.tool, proposal.arguments),
  }));
  return {
    reply: completion.content,
    proposals,
    toolContext: deps.readContext,
  };
}
