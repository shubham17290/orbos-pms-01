import type { ReactNode } from 'react';
import { Target, CheckSquare, Flame } from 'lucide-react';

/**
 * Cinematic standalone canvas for auth routes.
 * Left: poster-grade display typography over charcoal grain (hidden on mobile).
 * Right: the form, unchanged in behaviour.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* ——— Left: the poster ——— */}
      <aside
        aria-hidden
        className="relative hidden flex-col justify-between overflow-hidden border-r border-border p-12 lg:flex"
      >
        {/* soft pool of light from above */}
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-[34rem] w-[46rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,hsl(213_30%_62%/0.10),transparent)]"
        />

        <div className="relative">
          <p className="font-display text-[0.7rem] uppercase tracking-[0.35em] text-foreground">
            Personal <span className="text-primary">OS</span>
          </p>
        </div>

        <div className="relative space-y-10">
          <h1 className="display-wordmark text-[clamp(4.5rem,9vw,8.5rem)]">
            <span className="block">Plan.</span>
            <span className="block text-primary drop-shadow-[0_0_18px_rgba(213,166,74,0.25)]">Do.</span>
            <span
              className="block text-transparent"
              style={{ WebkitTextStroke: '1.5px hsl(211 14% 62% / 0.9)' }}
            >
              Repeat.
            </span>
          </h1>

          <p className="max-w-sm text-body text-muted-foreground">
            One disciplined place for goals, tasks, habits and deep work —
            built for people who intend to finish what they start.
          </p>

          <ul className="flex items-center gap-8 text-[#A6B1BE]">
            <li className="flex items-center gap-2 text-caption">
              <Target className="h-4 w-4 text-[#D5A64A]" aria-hidden /> Goals
            </li>
            <li className="flex items-center gap-2 text-caption">
              <CheckSquare className="h-4 w-4 text-[#6486A5]" aria-hidden /> Tasks
            </li>
            <li className="flex items-center gap-2 text-caption">
              <Flame className="h-4 w-4 text-[#D16B6B]" aria-hidden /> Habits
            </li>
          </ul>
        </div>

        <div className="relative">
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.3em] text-[#8291A1]">
            [ Show up — every single day ]
          </p>
        </div>
      </aside>

      {/* ——— Right: the form ——— */}
      <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12 sm:px-8">
        {/* mobile-only wordmark */}
        <p className="mb-8 font-display text-[0.7rem] uppercase tracking-[0.35em] text-foreground lg:hidden">
          Personal <span className="text-primary">OS</span>
        </p>
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
