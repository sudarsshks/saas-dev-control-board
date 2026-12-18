import { describe, expect, it } from 'vitest';
import { filterAndSortIssues, getUrgentIssues } from '@/lib/utils';
import type { Issue, IssueFilters } from '@/types/database';

const makeIssue = (overrides: Partial<Issue>): Issue => ({
  id: 'id-1',
  title: 'Sample issue',
  description: '',
  category: 'general_ui',
  status: 'not_started',
  priority: 'medium',
  position: 0,
  created_by: 'user-1',
  assigned_to: null,
  created_at: '2026-01-01T10:00:00.000Z',
  updated_at: '2026-01-01T10:00:00.000Z',
  deleted_at: null,
  ...overrides,
});

const baseFilters: IssueFilters = {
  search: '',
  categories: [],
  statuses: [],
  priorities: [],
  assignedTo: null,
  createdBy: null,
  sortBy: 'priority_desc',
  includeDeleted: false,
};

describe('filterAndSortIssues', () => {
  const sampleIssues: Issue[] = [
    makeIssue({ id: '1', title: 'Login button misaligned', category: 'general_ui', priority: 'low', status: 'not_started' }),
    makeIssue({ id: '2', title: 'Attendance export crash', category: 'teacher_portal', priority: 'critical', status: 'in_progress' }),
    makeIssue({ id: '3', title: 'Fee receipt PDF', category: 'admin_portal', priority: 'high', status: 'not_started' }),
    makeIssue({ id: '4', title: 'University API sync', category: 'uni_portal', priority: 'medium', status: 'done' }),
    makeIssue({ id: '5', title: 'Dark mode toggle', category: 'additions', priority: 'low', status: 'not_started' }),
    makeIssue({ id: '6', title: 'Database backup alert', category: 'others', priority: 'high', status: 'done' }),
    makeIssue({ id: '7', title: 'Deleted issue', category: 'general_ui', priority: 'critical', deleted_at: '2026-01-02T00:00:00.000Z' }),
  ];

  it('excludes soft-deleted issues by default and sorts Critical -> High -> Medium -> Low', () => {
    const result = filterAndSortIssues(sampleIssues, baseFilters);
    expect(result.map((i) => i.id)).toEqual(['2', '3', '6', '4', '1', '5']);
  });

  it('supports multiple category selections combined with priority filter', () => {
    const result = filterAndSortIssues(sampleIssues, {
      ...baseFilters,
      categories: ['teacher_portal', 'admin_portal'],
      priorities: ['critical', 'high'],
    });
    expect(result.map((i) => i.id)).toEqual(['2', '3']);
  });

  it('supports search across title and description', () => {
    const result = filterAndSortIssues(sampleIssues, {
      ...baseFilters,
      search: 'attendance',
    });
    expect(result.map((i) => i.id)).toEqual(['2']);
  });
});

describe('getUrgentIssues (Cross-Category Priority Visibility)', () => {
  it('returns all open Critical and High issues across all categories, ignoring done/deleted', () => {
    const issues: Issue[] = [
      makeIssue({ id: '1', category: 'teacher_portal', priority: 'critical', status: 'not_started' }),
      makeIssue({ id: '2', category: 'admin_portal', priority: 'high', status: 'in_progress' }),
      makeIssue({ id: '3', category: 'uni_portal', priority: 'critical', status: 'done' }),
      makeIssue({ id: '4', category: 'general_ui', priority: 'medium', status: 'not_started' }),
      makeIssue({ id: '5', category: 'others', priority: 'high', status: 'not_started', deleted_at: '2026-01-02T00:00:00Z' }),
    ];

    const urgent = getUrgentIssues(issues);
    expect(urgent.map((i) => i.id)).toEqual(['1', '2']);
  });
});
