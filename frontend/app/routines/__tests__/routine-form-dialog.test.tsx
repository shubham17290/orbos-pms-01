// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import type { Routine } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockInvalidate = vi.fn();
const mockFetchRoutines = vi.fn();
const mockCreateRoutine = vi.fn();
const mockUpdateRoutine = vi.fn();
const mockDeleteRoutine = vi.fn();
const mockReorderRoutineActivities = vi.fn();
const mockLogRoutineCompletion = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
vi.mock('@backend/services/routines.service', () => ({
  fetchRoutines: () => mockFetchRoutines(),
  createRoutine: (...args: unknown[]) => mockCreateRoutine(...args),
  updateRoutine: (...args: unknown[]) => mockUpdateRoutine(...args),
  deleteRoutine: (...args: unknown[]) => mockDeleteRoutine(...args),
  reorderRoutineActivities: (...args: unknown[]) => mockReorderRoutineActivities(...args),
  logRoutineCompletion: (...args: unknown[]) => mockLogRoutineCompletion(...args),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import RoutinesPage from '../page';

function routineFixture(): Routine {
  return {
    id: 'routine-1',
    name: 'Morning routine',
    description: 'Start the day right',
    activities: [
      { id: 'a1', routineId: 'routine-1', title: 'Stretch', durationMinutes: 5, order: 1 },
      { id: 'a2', routineId: 'routine-1', title: 'Journal', durationMinutes: 10, order: 2 },
    ],
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
}

describe('RoutinesPage (M1, M5, M8, M10)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchRoutines.mockResolvedValue([routineFixture()]);
    mockCreateRoutine.mockResolvedValue(routineFixture());
    mockUpdateRoutine.mockResolvedValue(undefined);
    mockDeleteRoutine.mockResolvedValue(undefined);
    mockLogRoutineCompletion.mockResolvedValue(undefined);
  });

  it('Run logs a routine completion and toasts success (M1)', async () => {
    const user = userEvent.setup();
    render(<RoutinesPage />);

    expect(await screen.findByText('Morning routine')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Run Morning routine' }));

    expect(mockLogRoutineCompletion).toHaveBeenCalledWith('routine-1');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Routine "Morning routine" completed');
      expect(mockInvalidate).toHaveBeenCalledWith(['routines', 'activity']);
    });
  });

  it('Run shows an error toast when logging fails (M1)', async () => {
    const user = userEvent.setup();
    mockLogRoutineCompletion.mockRejectedValueOnce(new Error('Network down'));
    render(<RoutinesPage />);

    expect(await screen.findByText('Morning routine')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Run Morning routine' }));
    expect(mockLogRoutineCompletion).toHaveBeenCalledWith('routine-1');
    expect(toast.error).toHaveBeenCalledWith('Network down');
  });

  it('blocks creating a routine with zero activities and shows a validation error (M5)', async () => {
    const user = userEvent.setup();
    render(<RoutinesPage />);
    await user.click(await screen.findByRole('button', { name: 'New routine' }));

    await user.type(screen.getByPlaceholderText('e.g. Morning routine'), 'Evening routine');
    // Remove the only (blank) activity row.
    await user.click(screen.getByRole('button', { name: 'Remove activity' }));
    await user.click(screen.getByRole('button', { name: 'Create routine' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one activity');
    expect(mockCreateRoutine).not.toHaveBeenCalled();

    // Adding an activity clears the error and the save goes through.
    await user.click(screen.getByRole('button', { name: 'Add activity' }));
    await user.type(screen.getByPlaceholderText('Activity'), 'Read');
    await user.click(screen.getByRole('button', { name: 'Create routine' }));
    expect(mockCreateRoutine).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Evening routine',
        activities: [expect.objectContaining({ title: 'Read' })],
      }),
    );
  });

  it('delete asks for confirmation in a dialog instead of window.confirm (M10)', async () => {
    const user = userEvent.setup();
    render(<RoutinesPage />);

    expect(await screen.findByText('Morning routine')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete routine' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Delete routine?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(mockDeleteRoutine).toHaveBeenCalledWith('routine-1');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Routine deleted');
    });
  });
});
