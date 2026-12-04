import { describe, expect, it } from 'vitest';
import { extractProposals, runAssistantTurn, validateProposal } from '../orchestrator';

describe('extractProposals', () => {
  it('parses the documented ```json actions block', () => {
    const reply = [
      'Sure — I suggest these two steps.',
      '```json',
      '{"actions": [',
      '  {"tool": "create_task", "arguments": {"title": "Study DBMS"}, "reason": "first step"},',
      '  {"tool": "create_goal", "arguments": {"title": "Master DBMS"}}',
      ']}',
      '```',
    ].join('\n');
    const proposals = extractProposals(reply);
    expect(proposals).toHaveLength(2);
    expect(proposals[0].tool).toBe('create_task');
    expect(proposals[0].arguments).toEqual({ title: 'Study DBMS' });
    expect(proposals[0].reason).toBe('first step');
  });

  it('ignores unknown tools and unparsable blocks (the reply text still stands)', () => {
    const reply = 'I would help, but ```json\n{"actions": [{"tool": "delete_everything", "arguments": {}}]}\n``` and some {not json';
    expect(extractProposals(reply)).toHaveLength(0);
  });

  it('returns nothing when the model proposes no actions', () => {
    expect(extractProposals('You have 3 open tasks this week.')).toEqual([]);
  });
});

describe('validateProposal', () => {
  it('accepts a valid create_task payload and applies schema defaults', () => {
    const validated = validateProposal('create_task', { title: 'Study DBMS' });
    expect(validated).toMatchObject({ title: 'Study DBMS', status: 'todo', priority: 'medium', category: 'General' });
  });

  it('rejects payloads that violate the real service schema', () => {
    expect(validateProposal('create_task', { title: '' })).toBeNull();
    expect(validateProposal('create_task', {})).toBeNull();
    expect(validateProposal('create_milestone', { title: 'no goal id' })).toBeNull();
    expect(validateProposal('create_calendar_event', { title: 'x', startTime: '2026-01-01T00:00Z' })).toBeNull();
    expect(validateProposal('nonexistent' as never, {})).toBeNull();
  });
});

describe('runAssistantTurn', () => {
  const deps = {
    today: '2026-12-04',
    readContext: { active_goals: { goals: [{ title: 'Master DBMS', progress: 40 }] } },
    llmChat: async () => ({
      content: [
        'Your goal "Master DBMS" is at 40%. Here is a first step.',
        '```json',
        '{"actions": [{"tool": "create_task", "arguments": {"title": "Read chapter 1"}}]}',
        '```',
      ].join('\n'),
    }),
  };

  it('builds a grounded turn: reply, validated proposals, and the tool context for the audit trail', async () => {
    const result = await runAssistantTurn('Create a task to start DBMS', [], deps);
    expect(result.reply).toContain('Master DBMS');
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].validated).toMatchObject({ title: 'Read chapter 1', status: 'todo' });
    expect(result.toolContext).toBe(deps.readContext);
  });

  it('rejects an empty message', async () => {
    await expect(runAssistantTurn('   ', [], deps)).rejects.toThrow();
  });
});
