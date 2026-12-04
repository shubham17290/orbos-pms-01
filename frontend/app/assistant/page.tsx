'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Loader2, Send, Sparkles } from 'lucide-react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  appendMessage,
  createConversation,
  renameConversation,
  createPendingActions,
  executeApprovedAction,
  fetchActions,
  fetchConversations,
  fetchMessages,
  rejectAction,
} from '@backend/services/assistant.service';
import { getSupabase } from '@backend/lib/supabase';
import type { AiAction, AiConversation, AiMessage, AiToolName } from '@backend/types/planner';
import { ActionCard } from '@/features/assistant/components/action-card';
import { ChatMessage } from '@/features/assistant/components/chat-message';

const UNCONFIGURED_HINT =
  'The AI assistant is not configured yet. Set AI_PROVIDER (gemini, openai or anthropic), AI_API_KEY and AI_MODEL as server-side environment variables to enable it.';

interface ProposalPayload {
  tool: string;
  arguments: Record<string, unknown>;
  validated: Record<string, unknown> | null;
}

export default function AssistantPage() {
  const { notifyDataChanged } = useDataRefresh();
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [pendingActions, setPendingActions] = useState<AiAction[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await fetchConversations();
        if (!active) return;
        setConversations(list);
        setActiveId((current) => current ?? list[0]?.id ?? null);
      } catch {
        // Unauthenticated users see the sign-in gate from the shell; the
        // list simply stays empty.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!activeId) {
      setMessages([]);
      return () => {};
    }
    (async () => {
      setLoadingThread(true);
      try {
        const [thread, actions] = await Promise.all([fetchMessages(activeId), fetchActions()]);
        if (!active) return;
        setMessages(thread);
        setPendingActions(actions.filter((a) => a.conversationId === activeId && a.status === 'pending'));
      } catch (err) {
        if (active) toast.error(err instanceof Error ? err.message : 'Could not load the conversation');
      } finally {
        if (active) setLoadingThread(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const turnHistory = useMemo(
    () =>
      messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-10)
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    [messages],
  );

  async function handleSend() {
    const message = input.trim();
    if (!message || sending) return;
    setSending(true);
    setInput('');
    let conversationId = activeId;
    try {
      if (!conversationId) {
        const conversation = await createConversation(message.slice(0, 80));
        conversationId = conversation.id;
        setActiveId(conversation.id);
        setConversations((prev) => [conversation, ...prev]);
      } else if (messages.length === 0 && !loadingThread) {
        // Started via "New conversation" (default title): name it after the
        // first message, like conversations started by typing. Best-effort —
        // a failed rename must never block sending.
        const current = conversations.find((c) => c.id === conversationId);
        if (current && current.title === 'New conversation') {
          const title = message.slice(0, 80);
          try {
            await renameConversation(conversationId, title);
            setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, title } : c)));
          } catch {
            /* keep the default title */
          }
        }
      }
      const userMessage = await appendMessage({ conversationId, role: 'user', content: message });
      setMessages((prev) => [...prev, userMessage]);

      const { data: sessionData } = await getSupabase().auth.getSession();
      const accessToken = sessionData.session?.access_token ?? '';
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ message, history: turnHistory }),
      });
      const payload = (await response.json()) as {
        reply?: string;
        proposals?: ProposalPayload[];
        toolContext?: Record<string, unknown>;
        error?: { code: string; message: string };
      };
      if (!response.ok || !payload.reply) {
        const text = payload.error?.message ?? 'The assistant could not respond.';
        if (payload.error?.code === 'configuration_error') {
          toast.error(UNCONFIGURED_HINT);
        } else {
          toast.error(text);
        }
        return;
      }

      const assistantMessage = await appendMessage({
        conversationId,
        role: 'assistant',
        content: payload.reply,
        toolContext: payload.toolContext ?? null,
        actions: (payload.proposals ?? []) as unknown as Record<string, unknown>[],
      });
      setMessages((prev) => [...prev, assistantMessage]);

      // Only server-validated proposals become pending actions (the route
      // marks each proposal `validated: null` when its arguments failed the
      // real tool schema).
      // The validated arguments become the action's arguments — the raw
      // model output never persists.
      const validProposals = (payload.proposals ?? [])
        .filter((proposal) => proposal.validated !== null)
        .map((proposal) => ({
          tool: proposal.tool as AiToolName,
          arguments: proposal.validated as Record<string, unknown>,
        }));
      if ((payload.proposals ?? []).length > 0 && validProposals.length === 0) {
        toast.error('The assistant proposed actions, but their details were invalid — nothing was saved.');
      }
      if (validProposals.length > 0) {
        const created = await createPendingActions({
          conversationId,
          messageId: assistantMessage.id,
          proposals: validProposals,
        });
        setPendingActions((prev) => [...prev, ...created]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete this turn');
    } finally {
      setSending(false);
    }
  }

  async function handleApprove(action: AiAction) {
    setActingId(action.id);
    try {
      const result = await executeApprovedAction(action.id);
      setPendingActions((prev) => prev.filter((a) => a.id !== action.id));
      if (result.status === 'executed') {
        toast.success('Done — the change is saved.');
      } else {
        toast.error(`Execution failed: ${String((result.result as { error?: string } | null)?.error ?? 'unknown error')}`);
      }
      notifyDataChanged();
      setConversations(await fetchConversations());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not execute the action');
    } finally {
      setActingId(null);
    }
  }

  async function handleReject(action: AiAction) {
    setActingId(action.id);
    try {
      await rejectAction(action.id);
      setPendingActions((prev) => prev.filter((a) => a.id !== action.id));
      toast.success('Proposal rejected — nothing was changed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reject the action');
    } finally {
      setActingId(null);
    }
  }

  async function handleNewConversation() {
    try {
      const conversation = await createConversation();
      setConversations((prev) => [conversation, ...prev]);
      setActiveId(conversation.id);
      setMessages([]);
      setPendingActions([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start a conversation');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="Context-aware help grounded in your own records. It proposes changes — you approve before anything is saved."
      />

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Conversations */}
        <div className="w-full shrink-0 lg:w-64">
          <Button variant="outline" size="sm" className="mb-3 w-full gap-1.5" onClick={handleNewConversation}>
            <Sparkles className="h-4 w-4" /> New conversation
          </Button>
          <div className="space-y-1">
            {conversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setActiveId(conversation.id)}
                className={`w-full truncate rounded-md px-3 py-2 text-left text-body transition-colors ${
                  conversation.id === activeId ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60'
                }`}
              >
                {conversation.title}
              </button>
            ))}
          </div>
        </div>

        {/* Chat */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Card className="flex min-h-[60vh] flex-col">
            <CardContent className="flex-1 space-y-4 overflow-y-auto p-4">
              {loadingThread ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading conversation…
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-primary/10">
                    <Bot className="h-6 w-6 text-primary" aria-hidden />
                  </div>
                  <p className="text-heading">Ask your assistant</p>
                  <p className="max-w-sm text-body text-muted-foreground">
                    Try &ldquo;Plan my day&rdquo;, &ldquo;How productive was I this week?&rdquo;, or &ldquo;Create a goal to complete DBMS in 30 days&rdquo;. It reads only your records and asks before changing anything.
                  </p>
                </div>
              ) : (
                messages.map((message) => <ChatMessage key={message.id} message={message} />)
              )}
              {pendingActions.length > 0 && (
                <div className="space-y-3 pt-2">
                  <p className="text-caption font-medium text-muted-foreground">Proposed changes — awaiting your decision</p>
                  {pendingActions.map((action) => (
                    <ActionCard key={action.id} action={action} onApprove={handleApprove} onReject={handleReject} busy={actingId !== null} />
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </CardContent>
            <CardContent className="border-t border-border p-4">
              <div className="flex items-end gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Ask anything about your plans…"
                  rows={2}
                  aria-label="Message the assistant"
                />
                <Button size="icon" onClick={handleSend} disabled={sending || !input.trim()} aria-label="Send message">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <p className="mt-2 text-caption text-muted-foreground">
                The assistant sees only your data, labels its own output, and never changes anything without your approval.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
