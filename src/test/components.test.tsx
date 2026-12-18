import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UrgentIssuesPanel } from '@/components/board/UrgentIssuesPanel';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import type { Issue, Profile } from '@/types/database';

const mockIssues: Issue[] = [
  {
    id: 'iss-crit',
    title: 'Critical Server Outage',
    description: 'API returns 500',
    category: 'others',
    status: 'not_started',
    priority: 'critical',
    position: 0,
    created_by: 'u-1',
    assigned_to: 'u-1',
    created_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-01T10:00:00Z',
    deleted_at: null,
  },
  {
    id: 'iss-med',
    title: 'Adjust button padding',
    description: '',
    category: 'general_ui',
    status: 'in_progress',
    priority: 'medium',
    position: 0,
    created_by: 'u-1',
    assigned_to: null,
    created_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-01T10:00:00Z',
    deleted_at: null,
  },
];

const mockProfile: Profile = {
  id: 'u-1',
  username: 'Rahul',
  email: null,
  role: 'owner',
  is_verified: true,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

vi.mock('@/contexts/BoardContext', () => ({
  useBoard: () => ({
    issues: mockIssues,
    profiles: [mockProfile],
    getProfileById: (id: string | null) => (id === 'u-1' ? mockProfile : undefined),
    updateIssue: vi.fn(),
  }),
}));

describe('UrgentIssuesPanel', () => {
  it('renders global critical issues and supports collapse/expand', () => {
    const onSelect = vi.fn();
    render(<UrgentIssuesPanel onSelectIssue={onSelect} />);

    expect(screen.getByText('Global Urgent Issues (All Categories)')).toBeInTheDocument();
    expect(screen.getByText('Critical Server Outage')).toBeInTheDocument();
    expect(screen.queryByText('Adjust button padding')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Critical Server Outage'));
    expect(onSelect).toHaveBeenCalledWith(mockIssues[0]);
  });
});

describe('KanbanBoard', () => {
  it('renders all 3 workflow columns and triggers quick-add', () => {
    const onSelect = vi.fn();
    const onQuickAdd = vi.fn();
    render(
      <KanbanBoard
        issues={mockIssues}
        onSelectIssue={onSelect}
        onQuickAdd={onQuickAdd}
      />
    );

    expect(screen.getByTestId('kanban-column-not_started')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-in_progress')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-done')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Quick add to In Progress'));
    expect(onQuickAdd).toHaveBeenCalledWith('in_progress');
  });
});
