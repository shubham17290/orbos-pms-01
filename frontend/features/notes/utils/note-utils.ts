import type { Goal, Note, Task } from '@backend/types/planner';

/** Plain-text preview of a note body for list cards: strips the most common
 * Markdown punctuation so the snippet reads like prose, collapses
 * whitespace, and caps the length. Rendering of the real body (Markdown →
 * UI) only ever happens inside the view dialog with react-markdown. */
export function noteSnippet(body: string, maxLength = 140): string {
  const plain = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
}

/** Comma-separated tag input → trimmed, non-empty tag list. Count and
 * length limits are enforced by the backend zod schema so the error the
 * user sees is the canonical one. */
export function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

/** Distinct categories from the loaded notes, sorted, for the filter select. */
export function noteCategories(notes: Note[]): string[] {
  return Array.from(new Set(notes.map((note) => note.category))).sort((a, b) =>
    a.localeCompare(b),
  );
}

/** Distinct tags from the loaded notes with usage counts, most-used first. */
export function noteTagCloud(notes: Note[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const tag of note.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Resolve the linked goal/task titles for a note's link badges. */
export function noteLinkTitles(
  note: Note,
  goals: Goal[],
  tasks: Task[],
): { goalTitle: string | null; taskTitle: string | null } {
  const goal = note.goalId ? goals.find((g) => g.id === note.goalId) : undefined;
  const task = note.taskId ? tasks.find((t) => t.id === note.taskId) : undefined;
  return { goalTitle: goal?.title ?? null, taskTitle: task?.title ?? null };
}
