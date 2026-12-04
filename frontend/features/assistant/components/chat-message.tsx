'use client';

import { Bot, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { MarkdownContent } from '@/components/shared/markdown-content';
import type { AiMessage } from '@backend/types/planner';

/** One chat turn. Assistant messages carry an explicit AI badge — the spec
 * requires AI output to be distinguishable from recorded facts. */
export function ChatMessage({ message }: { message: AiMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={cn('flex w-full gap-3', isUser ? 'justify-end' : 'justify-start')}>
      <div className={cn('flex max-w-[85%] gap-2', isUser && 'flex-row-reverse')}>
        <div
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border',
            isUser ? 'bg-secondary' : 'bg-primary/10',
          )}
          aria-hidden
        >
          {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4 text-primary" />}
        </div>
        <div className="min-w-0 space-y-1">
          <div
            className={cn(
              'rounded-lg px-3 py-2 text-sm leading-relaxed',
              isUser ? 'bg-primary text-primary-foreground' : 'border border-border bg-card',
            )}
          >
            {isUser ? (
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            ) : (
              // Model replies are Markdown (bold, lists); rendered safely —
              // no raw HTML (see MarkdownContent).
              <div className="break-words">
                <MarkdownContent>{message.content}</MarkdownContent>
              </div>
            )}
          </div>
          {!isUser && <Badge variant="outline" className="text-[10px]">AI-generated</Badge>}
        </div>
      </div>
    </div>
  );
}
