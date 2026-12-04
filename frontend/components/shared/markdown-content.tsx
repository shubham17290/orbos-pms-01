'use client';

import ReactMarkdown, { type Components } from 'react-markdown';

/**
 * Shared Markdown renderer (Notes view + AI Assistant replies) so both
 * surfaces style Markdown identically without duplicated element maps.
 * react-markdown does NOT render raw HTML by default, so model output or
 * note bodies can't inject markup — keep it that way (no rehype-raw).
 */
const MARKDOWN_COMPONENTS: Components = {
  h1: (props) => <h1 className="mb-2 mt-4 text-xl font-semibold first:mt-0" {...props} />,
  h2: (props) => <h2 className="mb-2 mt-4 text-lg font-semibold first:mt-0" {...props} />,
  h3: (props) => <h3 className="mb-1.5 mt-3 font-semibold first:mt-0" {...props} />,
  p: (props) => <p className="mb-3 leading-relaxed last:mb-0" {...props} />,
  ul: (props) => <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0" {...props} />,
  ol: (props) => <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0" {...props} />,
  li: (props) => <li className="leading-relaxed" {...props} />,
  strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
  blockquote: (props) => (
    <blockquote className="mb-3 border-l-2 border-border pl-3 text-muted-foreground" {...props} />
  ),
  code: ({ className, children, ...props }) =>
    className ? (
      <code className={`block overflow-x-auto rounded-md bg-muted p-3 text-sm ${className}`} {...props}>
        {children}
      </code>
    ) : (
      <code className="rounded bg-muted px-1 py-0.5 text-sm" {...props}>
        {children}
      </code>
    ),
  pre: (props) => <pre className="mb-3 last:mb-0" {...props} />,
  a: (props) => <a className="text-primary underline underline-offset-2" target="_blank" rel="noreferrer" {...props} />,
  hr: () => <hr className="my-4 border-border" />,
};

export function MarkdownContent({ children }: { children: string }) {
  return <ReactMarkdown components={MARKDOWN_COMPONENTS}>{children}</ReactMarkdown>;
}
