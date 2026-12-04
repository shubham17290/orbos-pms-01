// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MonthView } from '../components/month-view';

afterEach(() => cleanup());

describe('MonthView', () => {
  const baseProps = {
    monthDate: new Date('2026-12-15'),
    weekStartsOn: 1 as const,
    today: '2026-12-04',
    selectedDate: '2026-12-15',
    eventsByDate: {
      '2026-12-07': [
        { id: 'e1', title: 'Study group' },
        { id: 'e2', title: 'Gym' },
        { id: 'e3', title: 'Library slot' },
      ],
    },
    tasksByDate: { '2026-12-10': 2 },
    onSelectDay: vi.fn(),
    onPreviousMonth: vi.fn(),
    onNextMonth: vi.fn(),
  };

  it('renders the month header, weekday labels and a fixed 6-week grid', () => {
    render(<MonthView {...baseProps} />);
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(7);
    // 42 cells, each an accessible day button.
    const dayCells = screen.getAllByRole('button', { name: /events, \d+ tasks due|0 events/ });
    expect(dayCells.length).toBe(42);
  });

  it('shows event chips (capped) and task deadline counts per day', () => {
    render(<MonthView {...baseProps} />);
    expect(screen.getByText('Study group')).toBeInTheDocument();
    expect(screen.getByText('Gym')).toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
    expect(screen.getByText(/2 tasks due/)).toBeInTheDocument();
  });

  it('marks today and dimmed neighbour-month days', () => {
    render(<MonthView {...baseProps} />);
    const todayCell = screen.getByRole('button', { name: /December 4 —/ });
    expect(todayCell.className).toContain('border-primary/60');
    const leadingDay = screen.getByRole('button', { name: /November 30 —/ });
    expect(leadingDay.className).toContain('opacity-40');
  });

  it('selects a day (opens the Day view) and steps months', async () => {
    const user = userEvent.setup();
    render(<MonthView {...baseProps} />);
    await user.click(screen.getByRole('button', { name: /December 10 —/ }));
    expect(baseProps.onSelectDay).toHaveBeenCalledWith('2026-12-10');
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(baseProps.onPreviousMonth).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(baseProps.onNextMonth).toHaveBeenCalled();
  });

  it('renders Monday-first labels for weekStartsOn=1', () => {
    render(<MonthView {...baseProps} />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers[0].textContent).toBe('Mon');
    expect(headers[6].textContent).toBe('Sun');
  });
});
