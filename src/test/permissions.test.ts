import { describe, expect, it } from 'vitest';
import {
  canChangeWorkflowOrPriority,
  canDeleteOrRestoreIssue,
  canEditIssue,
  canManageTeam,
  canRemoveAttachment,
} from '@/lib/permissions';
import { validateAttachmentFile } from '@/lib/utils';
import type { Issue, Profile } from '@/types/database';

const makeProfile = (overrides: Partial<Profile>): Profile => ({
  id: 'u-1',
  username: 'Tester',
  email: null,
  role: 'collaborator',
  is_verified: false,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const issue: Issue = {
  id: 'iss-1',
  title: 'Test issue',
  description: '',
  category: 'general_ui',
  status: 'not_started',
  priority: 'medium',
  position: 0,
  created_by: 'u-creator',
  assigned_to: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  deleted_at: null,
};

describe('Role-based Permissions', () => {
  const owner = makeProfile({ id: 'u-owner', role: 'owner', is_verified: true });
  const developer = makeProfile({ id: 'u-dev', role: 'developer', is_verified: true });
  const collaborator = makeProfile({ id: 'u-collab', role: 'collaborator' });
  const creatorCollab = makeProfile({ id: 'u-creator', role: 'collaborator' });
  const deactivatedOwner = makeProfile({ id: 'u-dead', role: 'owner', is_active: false });

  it('grants full permissions to active owner', () => {
    expect(canEditIssue(owner, issue)).toBe(true);
    expect(canChangeWorkflowOrPriority(owner, issue)).toBe(true);
    expect(canDeleteOrRestoreIssue(owner)).toBe(true);
    expect(canManageTeam(owner)).toBe(true);
    expect(canRemoveAttachment(owner, 'someone-else')).toBe(true);
  });

  it('grants edit/workflow/attachment permissions to developer but not team/delete', () => {
    expect(canEditIssue(developer, issue)).toBe(true);
    expect(canChangeWorkflowOrPriority(developer, issue)).toBe(true);
    expect(canDeleteOrRestoreIssue(developer)).toBe(false);
    expect(canManageTeam(developer)).toBe(false);
  });

  it('restricts collaborator from editing others issues', () => {
    expect(canEditIssue(collaborator, issue)).toBe(false);
    expect(canEditIssue(creatorCollab, issue)).toBe(true);
    expect(canDeleteOrRestoreIssue(collaborator)).toBe(false);
  });

  it('blocks deactivated users from all actions', () => {
    expect(canEditIssue(deactivatedOwner, issue)).toBe(false);
    expect(canDeleteOrRestoreIssue(deactivatedOwner)).toBe(false);
    expect(canManageTeam(deactivatedOwner)).toBe(false);
  });
});

describe('validateAttachmentFile', () => {
  it('accepts valid PNG under 10MB and rejects unsupported extensions', () => {
    const validPng = new File(['hello'], 'screenshot.png', { type: 'image/png' });
    expect(validateAttachmentFile(validPng)).toBeNull();

    const invalidExe = new File(['bad'], 'malware.exe', { type: 'application/x-msdownload' });
    expect(validateAttachmentFile(invalidExe)).toContain('Unsupported file type');
  });
});
