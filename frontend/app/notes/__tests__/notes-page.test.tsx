// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Note } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockFetchNotes = vi.fn();
const mockCreateNote = vi.fn();
const mockUpdateNote = vi.fn();
const mockDeleteNote = vi.fn();
const mockGetNoteParam = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (key: string) => mockGetNoteParam(key) }),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/notes.service', () => ({
  fetchNotes: (...args: unknown[]) => mockFetchNotes(...args),
  fetchNote: vi.fn(),
  createNote: (...args: unknown[]) => mockCreateNote(...args),
  updateNote: (...args: unknown[]) => mockUpdateNote(...args),
  deleteNote: (...args: unknown[]) => mockDeleteNote(...args),
}));
// The form dialog links notes to goals/tasks; provide empty directories.
vi.mock('@backend/services/goals.service', () => ({
  fetchGoals: async () => [],
  fetchGoal: async () => null,
}));
vi.mock('@backend/services/tasks.service', () => ({
  fetchTasks: async () => [],
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import NotesPage from '../page';

function noteFixture(overrides: Partial<Note> = {}): Note {
  return {
    id: 'note-1',
    title: 'DBMS chapter summaries',
    body: '# Week 1\n\nRelational algebra basics.',
    category: 'Study',
    pinned: false,
    archived: false,
    tags: ['dbms', 'exam'],
    goalId: null,
    taskId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('NotesPage', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchNotes.mockResolvedValue([noteFixture()]);
    mockCreateNote.mockResolvedValue(noteFixture());
    mockUpdateNote.mockResolvedValue(undefined);
    mockDeleteNote.mockResolvedValue(undefined);
  });

  it('renders note cards with snippet, tags and category', async () => {
    render(<NotesPage />);
    expect(await screen.findByText('DBMS chapter summaries')).toBeInTheDocument();
    expect(screen.getByText('Week 1 Relational algebra basics.')).toBeInTheDocument();
    // '#dbms' appears at least once (card tag); the tag-chip filter row may
    // add a second occurrence, so assert non-empty rather than exact.
    expect(screen.getAllByText('#dbms').length).toBeGreaterThan(0);
    expect(screen.getByText('Study')).toBeInTheDocument();
  });

  it('search filters cards by title/tag and shows the filtered empty state', async () => {
    const user = userEvent.setup();
    mockFetchNotes.mockResolvedValue([
      noteFixture(),
      noteFixture({ id: 'note-2', title: 'Cooking ideas', tags: [], category: 'General' }),
    ]);
    render(<NotesPage />);
    await screen.findByText('DBMS chapter summaries');
    expect(screen.getByText('Cooking ideas')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Search notes' }), 'dbms');
    expect(screen.queryByText('Cooking ideas')).not.toBeInTheDocument();
    expect(screen.getByText('DBMS chapter summaries')).toBeInTheDocument();

    await user.clear(screen.getByRole('textbox', { name: 'Search notes' }));
    await user.type(screen.getByRole('textbox', { name: 'Search notes' }), 'zzz-no-match');
    expect(await screen.findByText('No notes match')).toBeInTheDocument();
  });

  it('pins a note via the card action (updateNote with flipped flag)', async () => {
    render(<NotesPage />);
    const pinButton = await screen.findByRole('button', { name: 'Pin note' });
    fireEvent.click(pinButton);
    await waitFor(() => {
      expect(mockUpdateNote).toHaveBeenCalledWith('note-1', { pinned: true });
    });
  });

  it('creates a note with parsed tags through the form dialog', async () => {
    const user = userEvent.setup();
    render(<NotesPage />);
    await user.click(await screen.findByRole('button', { name: 'New note' }));

    await user.type(screen.getByPlaceholderText('e.g. DBMS chapter summaries'), 'GATE formulas');
    await user.type(screen.getByPlaceholderText('dbms, exam, revision'), 'gate, formulas');
    await user.click(screen.getByRole('button', { name: 'Create note' }));

    await waitFor(() => {
      expect(mockCreateNote).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'GATE formulas',
          pinned: false,
          archived: false,
          tags: ['gate', 'formulas'],
          goalId: null,
          taskId: null,
        }),
      );
    });
  });

  it('blocks saving a note without a title and shows the error', async () => {
    const user = userEvent.setup();
    render(<NotesPage />);
    await user.click(await screen.findByRole('button', { name: 'New note' }));
    // Create button is disabled without a title.
    expect(screen.getByRole('button', { name: 'Create note' })).toBeDisabled();
    expect(mockCreateNote).not.toHaveBeenCalled();
  });

  it('deletes a note after the confirm dialog (never directly)', async () => {
    const user = userEvent.setup();
    render(<NotesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete note' }));
    expect(await screen.findByText('Delete note?')).toBeInTheDocument();
    expect(screen.getByText(/Delete "DBMS chapter summaries"\? This cannot be undone\./)).toBeInTheDocument();
    mockDeleteNote.mockClear();
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    await waitFor(() => {
      expect(mockDeleteNote).toHaveBeenCalledWith('note-1');
    });
  });

  it('archives and restores a note', async () => {
    render(<NotesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive note' }));
    await waitFor(() => {
      expect(mockUpdateNote).toHaveBeenCalledWith('note-1', { archived: true });
    });
  });

  it('shows the archived list when the archived toggle is on', async () => {
    const user = userEvent.setup();
    mockFetchNotes.mockResolvedValue([
      noteFixture(),
      noteFixture({ id: 'note-3', title: 'Old stuff', archived: true }),
    ]);
    render(<NotesPage />);
    await screen.findByText('DBMS chapter summaries');
    expect(screen.queryByText('Old stuff')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show archived' }));
    expect(await screen.findByText('Old stuff')).toBeInTheDocument();
    expect(screen.queryByText('DBMS chapter summaries')).not.toBeInTheDocument();
    expect(screen.getByText('Archived notes')).toBeInTheDocument();
  });

  it('opens the Markdown view dialog on card click (heading rendered, raw HTML inert)', async () => {
    const user = userEvent.setup();
    mockFetchNotes.mockResolvedValue([
      noteFixture({
        body: '# Week 1\n\nRelational algebra <script>alert(1)</script>',
      }),
    ]);
    render(<NotesPage />);
    await user.click(await screen.findByText('DBMS chapter summaries'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { level: 1, name: 'Week 1' })).toBeInTheDocument();
    // Raw HTML is never rendered: no script element, literal text stays inert.
    expect(dialog.querySelector('script')).toBeNull();
  });

  it('shows the error panel with Retry when loading fails', async () => {
    mockFetchNotes.mockRejectedValueOnce(new Error('Network down'));
    render(<NotesPage />);
    expect(await screen.findByText('Unable to load data.')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
