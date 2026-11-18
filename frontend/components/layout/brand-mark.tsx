import { cn } from '@/lib/utils';

/**
 * Personal OS brand mark.
 * A layered triple-chevron emblem — preserving the original "stacked layers"
 * concept — rendered as machined metal: bright gold crown, brand gold core,
 * graphite base. Reads cleanly from favicon size down.
 */
export function BrandEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={cn('h-full w-full', className)} aria-hidden>
      <defs>
        <linearGradient id="pos-crown" x1="24" y1="6" x2="24" y2="17" gradientUnits="userSpaceOnUse">
          <stop stopColor="#EEC96E" />
          <stop offset="1" stopColor="#D5A64A" />
        </linearGradient>
        <linearGradient id="pos-core" x1="24" y1="17" x2="24" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D5A64A" />
          <stop offset="1" stopColor="#8F6A25" />
        </linearGradient>
        <linearGradient id="pos-base" x1="24" y1="28" x2="24" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4A5563" />
          <stop offset="1" stopColor="#2A3340" />
        </linearGradient>
      </defs>
      {/* Top layer — bright metal */}
      <path d="M6 12.5 24 23 42 12.5" stroke="url(#pos-crown)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Middle layer — brand gold */}
      <path d="M6 23.5 24 34 42 23.5" stroke="url(#pos-core)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Base layer — graphite steel */}
      <path d="M6 34.5 24 45 42 34.5" stroke="url(#pos-base)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Graphite tile + emblem — used in the sidebar and auth shell. */
export function BrandMark({ className, tileClassName }: { className?: string; tileClassName?: string }) {
  return (
    <div
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#3B4757] bg-[#1B2530]',
        'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_6px_16px_-6px_rgba(0,0,0,0.8)]',
        tileClassName,
      )}
    >
      <BrandEmblem className={className} />
    </div>
  );
}
