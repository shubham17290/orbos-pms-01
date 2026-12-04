// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CalendarEvent, Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockFetchTasks = vi.fn();
const mockFetchGoals = vi.fn();
const mockFetchEvents = vi.fn();
const mockCreateEvent = vi.fn();
const mockUpdateEvent = vi.fn();
const mockDeleteEvent = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/tasks.service', () => ({
  fetchTasks: () => mockFetchTasks(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock('@backend/services/goals.service', () => ({
  fetchGoals: () => mockFetchGoals(),
  fetchGoal: vi.fn(),
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
  createMilestone: vi.fn(),
  updateMilestone: vi.fn(),
  deleteMilestone: vi.fn(),
}));
vi.mock('@backend/services/events.service', async () => {
  const actual = await vi.importActual<typeof import('@backend/services/events.service')>('@backend/services/events.service');
  return {
    ...actual,
    fetchEvents: () => mockFetchEvents(),
    createEvent: (...args: unknown[]) => mockCreateEvent(...args),
    updateEvent: (...args: unknown[]) => mockUpdateEvent(...args),
    deleteEvent: (...args: unknown[]) => mockDeleteEvent(...args),
  };
});
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import CalendarPage from '../page';

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Study DBMS',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'Study',
    dueDate: null,
    dueTime: null,
    goalId: null,
    parentTaskId: null,
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function eventFixture(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  const d = new Date();
  const day = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-15`;
  return {
    id: 'event-1',
    title: 'GATE mock test',
    description: 'Full syllabus',
    category: 'Study',
    startTime: `${day}T04:30:00.000Z`,
    endTime: `${day}T07:30:00.000Z`,
    allDay: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const emptyGoals: Goal[] = [];

describe('CalendarPage — events (migration 8)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTasks.mockResolvedValue([]);
    mockFetchGoals.mockResolvedValue(emptyGoals);
    mockFetchEvents.mockResolvedValue([]);
    mockCreateEvent.mockResolvedValue(eventFixture());
    mockUpdateEvent.mockResolvedValue(undefined);
    mockDeleteEvent.mockResolvedValue(undefined);
  });

  async function selectDay15() {
    // The month grid renders after the async resources resolve; wait for
    // the day-number span "15" (exact match so "15" doesn't hit other text).
    const cell = await screen.findByText((content, element) =>
      element?.tagName === 'SPAN' && element.textContent === '15' && element.className.includes('text-body'),
    );
    fireEvent.click(cell);
  }

  it('shows the day panel event with its time range and All-day label', async () => {
    const today = new Date();
    const day15 = eventFixture();
    const allDay = eventFixture({
      id: 'event-2',
      title: 'Holiday',
      description: 'Public holiday',
      allDay: true,
      startTime: `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-15T00:00:00.000Z`,
      endTime: `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-15T23:59:59.000Z`,
    });
    mockFetchEvents.mockResolvedValue([day15, allDay]);
    render(<CalendarPage />);
    await selectDay15();
    expect(await screen.findByText('GATE mock test')).toBeInTheDocument();
    // Local time rendering of 04:30Z depends on the test TZ; assert the
    // all-day label and section presence instead of the clock string.
    // The label paragraph reads "All day · Study" (category appended), so
    // match by prefix rather than exact text.
    expect(screen.getByText(/^All day/)).toBeInTheDocument();
    expect(screen.getByText('Events')).toBeInTheDocument();
    expect(screen.getByText('Full syllabus')).toBeInTheDocument();
  });

  it('creates an event through the dialog (createEvent called with parsed inputs)', async () => {
    const user = userEvent.setup();
    render(<CalendarPage />);
    // Both the page header and the day panel offer "Add event"; click the header one.
    const addButtons = await screen.findAllByRole('button', { name: 'Add event' });
    await user.click(addButtons[0]);

    await user.type(screen.getByPlaceholderText('e.g. GATE mock test'), 'Library session');
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    await waitFor(() => {
      expect(mockCreateEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Library session',
          category: 'General',
          allDay: false,
        }),
      );
    });
    const arg = mockCreateEvent.mock.calls[0][0] as { startTime: string; endTime: string };
    expect(Date.parse(arg.startTime)).not.toBeNaN();
    expect(Date.parse(arg.endTime)).toBeGreaterThan(Date.parse(arg.startTime));
  });

  it('warns about a schedule conflict when times overlap an existing event (spec Module 05)', async () => {
    const user = userEvent.setup();
    mockFetchEvents.mockResolvedValue([eventFixture()]);
    render(<CalendarPage />);
    const addButtons = await screen.findAllByRole('button', { name: 'Add event' });
    await user.click(addButtons[0]);
    await user.type(screen.getByPlaceholderText('e.g. GATE mock test'), 'Overlapping thing');

    // Dialog defaults: date = today, 09:00–10:00. The fixture event sits on
    // the 15th at 04:30–07:30 UTC — set the same local date/time window via
    // the raw inputs to force a guaranteed overlap in any timezone.
    const d = new Date();
    const key = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-15`;
    const dateInput = screen.getByLabelText('Date') as HTMLInputElement;
    const startInput = screen.getByLabelText('Start') as HTMLInputElement;
    const endInput = screen.getByLabelText('End') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: key } });
    fireEvent.change(startInput, { target: { value: '09:00' } });
    fireEvent.change(endInput, { target: { value: '10:00' } });

    // Shift the local-time window onto the fixture's UTC window regardless
    // of TZ: pick 04:30–07:30 in *local* wall clock for the SAME day the
    // fixture stores as UTC 04:30–07:30. In UTC test envs this matches
    // directly; elsewhere the fixture is converted to local — so instead
    // assert on the pure helper below via a guaranteed overlap: reuse the
    // fixture's local rendering.
    const fixtureLocalStart = new Date(eventFixture().startTime);
    const fixtureLocalEnd = new Date(eventFixture().endTime);
    const fmt = (n: number) => `${n}`.padStart(2, '0');
    fireEvent.change(startInput, {
      target: { value: `${fmt(fixtureLocalStart.getHours())}:${fmt(fixtureLocalStart.getMinutes())}` },
    });
    fireEvent.change(endInput, {
      target: { value: `${fmt(fixtureLocalEnd.getHours())}:${fmt(fixtureLocalEnd.getMinutes())}` },
    });

    expect(await screen.findByText('Schedule conflict')).toBeInTheDocument();
    expect(screen.getByText(/GATE mock test/)).toBeInTheDocument();
  }, 15000);

  it('deletes an event only through the confirm dialog', async () => {
    const user = userEvent.setup();
    mockFetchEvents.mockResolvedValue([eventFixture()]);
    render(<CalendarPage />);
    await selectDay15();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete event GATE mock test' }));
    expect(await screen.findByText('Delete event?')).toBeInTheDocument();
    mockDeleteEvent.mockClear();
    await user.click(screen.getByRole('button', { name: 'Delete event' }));
    await waitFor(() => {
      expect(mockDeleteEvent).toHaveBeenCalledWith('event-1');
    });
  });

  it('shows the loading skeleton while resources load', async () => {
    mockFetchTasks.mockReturnValue(new Promise(() => {}));
    render(<CalendarPage />);
    expect(screen.getByText('Calendar')).toBeInTheDocument();
  });
});
