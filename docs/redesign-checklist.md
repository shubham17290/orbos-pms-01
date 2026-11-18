# UI/UX Redesign Checklist — Cinematic Monochrome

Reference: `docs/design-reference.png` (grainy charcoal, white type, minimal icons)
Goal: every existing page → premium dark monochrome; zero functionality changes.

## Done — all phases complete and verified
- [x] Audit (routes, shell, tokens, hardcoded colors)
- [x] globals.css — light fallback + `.dark` monochrome tokens, grain, vignette, light pools,
      selection, focus-visible, reduced-motion, scrollbars, text-micro, native accent-color
- [x] tailwind.config.ts — font-sans/display vars, card/glow shadows
- [x] next/font: Inter (--font-sans) + Archivo Black (--font-display); app/icon.svg favicon
- [x] Providers — defaultTheme="dark" (Appearance select still works, incl. System), sonner follows
- [x] Auth routes standalone cinematic shell (AuthShell) — no sidebar/header, split poster layout
- [x] Header — blurred, hairline border, search chip restyle
- [x] Sidebar — #0D0D0D canvas, white glyph tile, display-type wordmark, refined active state
- [x] UI primitives — button, card, input, select, textarea, tabs, dialog/sheet/drawer/alert-dialog
- [x] Shared — page-header (display type), stat-card, empty-state, priority-badge, section-header
- [x] Page titles across app/ → display uppercase; error boxes softened; native selects restyled
- [x] Mobile: grid-cols-1 bases everywhere; min-w-0/truncate overflow fixes — 0px h-overflow on 9 routes @390px
- [x] typecheck ✓ · lint ✓ (0 warnings) · production build ✓ (all 16 routes)
- [x] Browser-verified every route, desktop 1280px — no console errors
- [x] Browser-verified 9 routes @390px — no horizontal overflow

## Fixes made during verification
- habits/page.tsx encoding corruption (Set-Content) → restored from git + re-applied edit
- `grid` without base cols → max-content columns on <md (dashboard, habits, tasks, goals,
  routines, settings, goals/[id], kanban, form dialogs) → added grid-cols-1
- `span.truncate` without `block` → unwrapped inline boxes overflowed → blockified (10 files)
- `flex-1` without `min-w-0` (habits, goals/[id]) → overflow
- Missing favicon → 404 console error → added app/icon.svg (monochrome layers glyph)

## Industrial refinement (phase 2)
- [x] Palette → industrial graphite (#0B0F14 / #141B24 / #1B2530 / #202A35) + steel borders (#34404D)
- [x] Muted gold brand accent #D5A64A (primary actions, active nav, progress, focus ring)
- [x] Brand: geometric triple-chevron emblem (gold→graphite), BrandMark/BrandEmblem components, new favicon
- [x] Sidebar: architectural graphite, gold emblem tile, gold active bar + gold active icons
- [x] Auth poster: gold "Do.", steel-outlined "Repeat.", colored symbol row
- [x] Selection/focus/scrollbars/accent-color/badge → brand gold
- [x] Verify: 3 clean production builds ✓ · tsc ✓ · lint (0 warnings) ✓ · every route browser-checked 0 console errors · server stopped after QA

## Phase 2 — Audit & final refinement (complete)
- [x] Skeleton layout now matches real dashboard layout (4 stat tiles + tasks/goals row)
- [x] Weekly Activity zero-data state: axis baseline + "No completions logged this week yet."
- [x] SectionHeader: min-w-0 title + shrink-0 action, graceful wrap at 1024/768 (no clipped button, no overflow)
- [x] Dashboard md-breakpoint: habits + weekly activity cards span 6/12 at 768–1023px
- [x] Settings avatar aligned to brand tile (graphite + gold display "S")
- [x] Auth footnote corrected: seeded account student@example.com (was misleading "any email works")
- [x] Emblem strokes 3.6→4.2 (emblem) and 3.4→4.2 (favicon) for small-size clarity
- [x] Functional QA suite (login, search, notifications, task toggle, theme switch, sidebar nav) — ALL PASS
- [x] Responsive: 30/30 route/breakpoint checks, 0 overflow (360/768/1440; 1024 manual screenshot)
- [x] Contrast audit: primary/secondary/muted all ≥4.5:1 on canvas (muted on card 4.51)
- [x] typecheck ✓ · lint 0 warnings ✓ · 4 clean production builds ✓ · server stopped after QA

## Constraints honored
- No routing/API/validation/state changes; no new dependencies; fonts via next/font only
- Light theme preserved (Settings → Appearance); System option works again
