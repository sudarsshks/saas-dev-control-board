import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  ALLOWED_FILE_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  PRIORITY_META,
} from '@/lib/constants';
import type { Issue, IssueFilters } from '@/types/database';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatDateTime(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateAttachmentFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_FILE_EXTENSIONS.includes(ext) && !ALLOWED_MIME_TYPES.includes(file.type)) {
    return `Unsupported file type "${file.name}". Allowed: JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, TXT.`;
  }
  if (file.size <= 0) {
    return `File "${file.name}" is empty.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `File "${file.name}" exceeds the 10 MB size limit.`;
  }
  return null;
}

export function isImageMime(mimeType: string, fileName?: string): boolean {
  if (mimeType.startsWith('image/')) return true;
  if (!fileName) return false;
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
}

export function filterAndSortIssues(issues: Issue[], filters: IssueFilters): Issue[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = issues.filter((issue) => {
    if (!filters.includeDeleted && issue.deleted_at !== null) {
      return false;
    }

    if (filters.categories.length > 0 && !filters.categories.includes(issue.category)) {
      return false;
    }

    if (filters.statuses.length > 0 && !filters.statuses.includes(issue.status)) {
      return false;
    }

    if (filters.priorities.length > 0 && !filters.priorities.includes(issue.priority)) {
      return false;
    }

    if (filters.assignedTo === 'unassigned') {
      if (issue.assigned_to !== null) return false;
    } else if (filters.assignedTo && issue.assigned_to !== filters.assignedTo) {
      return false;
    }

    if (filters.createdBy && issue.created_by !== filters.createdBy) {
      return false;
    }

    if (query) {
      const haystack = `${issue.title} ${issue.description}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'priority_desc': {
        const diff = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
        if (diff !== 0) return diff;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
      case 'priority_asc': {
        const diff = PRIORITY_META[a.priority].weight - PRIORITY_META[b.priority].weight;
        if (diff !== 0) return diff;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
      case 'created_desc':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      case 'created_asc':
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      case 'updated_desc':
      default:
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    }
  });
}

export function getUrgentIssues(issues: Issue[]): Issue[] {
  return issues
    .filter(
      (issue) =>
        issue.deleted_at === null &&
        issue.status !== 'done' &&
        (issue.priority === 'critical' || issue.priority === 'high')
    )
    .sort((a, b) => {
      const diff = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
      if (diff !== 0) return diff;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
}
