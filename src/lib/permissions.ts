import type { Issue, Profile } from '@/types/database';

export function canEditIssue(profile: Profile | null, issue: Issue): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'owner' || profile.role === 'developer') return true;
  return issue.created_by === profile.id;
}

export function canChangeWorkflowOrPriority(profile: Profile | null, issue: Issue): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'owner' || profile.role === 'developer') return true;
  return issue.created_by === profile.id;
}

export function canDeleteOrRestoreIssue(profile: Profile | null): boolean {
  if (!profile || !profile.is_active) return false;
  return profile.role === 'owner';
}

export function canManageTeam(profile: Profile | null): boolean {
  if (!profile || !profile.is_active) return false;
  return profile.role === 'owner';
}

export function canRemoveAttachment(
  profile: Profile | null,
  uploadedBy: string
): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'owner' || profile.role === 'developer') return true;
  return uploadedBy === profile.id;
}

export function canCreateIssue(profile: Profile | null): boolean {
  return Boolean(profile && profile.is_active);
}
