import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  MailPlus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { ROLE_META } from '@/lib/constants';
import { canManageTeam } from '@/lib/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { RoleBadge } from '@/components/ui/Badges';
import { UserAvatar } from '@/components/ui/UserAvatar';
import type { Profile, UserRole } from '@/types/database';

export function TeamMembersPage() {
  const { profile, generatePasswordResetCode } = useAuth();
  const {
    profiles,
    issues,
    invitations,
    updateMemberRole,
    toggleMemberActive,
    permanentlyDeleteMember,
    inviteMember,
  } = useBoard();

  const isOwner = canManageTeam(profile);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('developer');
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetModalData, setResetModalData] = useState<{
    username: string;
    email: string;
    code: string;
  } | null>(null);
  const [copiedReset, setCopiedReset] = useState(false);

  const activeIssues = issues.filter((i) => i.deleted_at === null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteMsg(null);
    setErrorMsg(null);
    try {
      await inviteMember(inviteEmail, inviteRole);
      setInviteMsg(
        `Invitation recorded for ${inviteEmail}. When they sign up with this email, they will automatically receive the ${ROLE_META[inviteRole].label} role.`
      );
      setInviteEmail('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create invitation');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Team Members & Permissions</h1>
        <p className="text-sm text-slate-500">
          Track workload across collaborators and manage verified team access.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          {errorMsg}
        </div>
      )}
      {inviteMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{inviteMsg}</span>
        </div>
      )}

      {/* Owner-only Invite Form */}
      {isOwner && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-slate-500" />
            Invite Verified Team Member
          </h2>
          <form onSubmit={handleInvite} className="flex flex-wrap items-center gap-2.5">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="flex-1 min-w-[220px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none"
            />
            <select
              aria-label="Invited role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="developer">Developer</option>
              <option value="collaborator">Collaborator</option>
              <option value="owner">Owner / Admin</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
            >
              Send Invite
            </button>
          </form>

          {invitations.length > 0 && (
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span className="font-medium text-slate-700">Invitations: </span>
              {invitations.map((inv) => (
                <span
                  key={inv.id}
                  className="inline-flex items-center gap-1 mr-3 px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                >
                  {inv.email} ({inv.role}) {inv.accepted_at ? '✓ Accepted' : '· Pending'}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Members Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Identity</th>
                <th className="py-3 px-3">Assigned</th>
                <th className="py-3 px-3">In Progress</th>
                <th className="py-3 px-3">Completed</th>
                {isOwner && <th className="py-3 px-4 text-right">Admin Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {profiles.map((member) => {
                const assigned = activeIssues.filter((i) => i.assigned_to === member.id);
                const inProgress = assigned.filter((i) => i.status === 'in_progress').length;
                const completed = assigned.filter((i) => i.status === 'done').length;

                return (
                  <tr key={member.id} className={!member.is_active ? 'opacity-50 bg-slate-50' : ''}>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          username={member.username}
                          avatarUrl={member.avatar_url}
                          size="md"
                        />
                        <div>
                          <div className="font-medium text-slate-900">
                            {member.username}
                            {member.id === profile?.id && (
                              <span className="ml-1.5 text-[11px] text-slate-400">(You)</span>
                            )}
                          </div>
                          {member.email && (
                            <div className="text-xs text-slate-400">{member.email}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {isOwner && member.id !== profile?.id ? (
                        <select
                          aria-label={`Role for ${member.username}`}
                          value={member.role}
                          onChange={(e) =>
                            updateMemberRole(member.id, e.target.value as UserRole)
                          }
                          className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md"
                        >
                          <option value="owner">Owner / Admin</option>
                          <option value="developer">Developer</option>
                          <option value="collaborator">Collaborator</option>
                        </select>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      {member.is_verified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      ) : (
                        <span className="text-slate-400">Anonymous Guest</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-700">
                      {assigned.length}
                    </td>
                    <td className="py-3 px-3 text-xs text-blue-700 font-medium">
                      {inProgress}
                    </td>
                    <td className="py-3 px-3 text-xs text-emerald-700 font-medium">
                      {completed}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right">
                        {member.id !== profile?.id && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleMemberActive(member.id, !member.is_active)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            >
                              {member.is_active ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-amber-500" />
                                  <span>Deactivate</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Reactivate</span>
                                </>
                              )}
                            </button>
                            {member.email && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setErrorMsg(null);
                                  setCopiedReset(false);
                                  try {
                                    const res = await generatePasswordResetCode(member.id);
                                    setResetModalData({
                                      username: member.username,
                                      email: res.email,
                                      code: res.code,
                                    });
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to generate reset code'
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100"
                                title={`Generate 15-minute password reset code for ${member.username}`}
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Reset Password</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setMemberToDelete(member)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50"
                              title={`Permanently delete ${member.username}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* One-Time Password Reset Code Modal */}
      {resetModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                One-Time Password Reset Code
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Share this code with <strong>{resetModalData.username}</strong> (
                {resetModalData.email}). It expires in <strong>15 minutes</strong> and works once
                via <strong>Team Email Sign In → Forgot password?</strong>.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-slate-100 border border-slate-200">
              <code className="text-lg font-mono font-bold tracking-widest text-slate-900">
                {resetModalData.code}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(resetModalData.code);
                  setCopiedReset(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedReset ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResetModalData(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete User Confirmation Modal */}
      {memberToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Permanently Delete User?
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-slate-900">{memberToDelete.username}</strong>? This will
                  revoke all their active sessions, unassign their issues, and remove them from the
                  team list. <strong>This action cannot be undone.</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setMemberToDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  setErrorMsg(null);
                  try {
                    await permanentlyDeleteMember(memberToDelete.id);
                    setMemberToDelete(null);
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Failed to permanently delete user'
                    );
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-medium"
              >
                {deleting ? 'Deleting...' : 'Yes, Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
