import React, { useState } from 'react';
import { Camera, CheckCircle2, Lock, LogOut, ShieldCheck, Trash2, User } from 'lucide-react';
import { ROLE_META } from '@/lib/constants';
import { useAuth } from '@/contexts/AuthContext';
import { RoleBadge } from '@/components/ui/Badges';
import { UserAvatar } from '@/components/ui/UserAvatar';

export function SettingsPage() {
  const {
    profile,
    requirePasscode,
    updateDisplayName,
    uploadAvatar,
    removeAvatar,
    upgradeToVerifiedAccount,
    updateWorkspacePasscode,
    signOut,
  } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.username ?? '');
  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [upgradePassword, setUpgradePassword] = useState('');
  const [passcodeEnabled, setPasscodeEnabled] = useState(requirePasscode);
  const [newPasscode, setNewPasscode] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!profile) return null;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSaving(true);
    try {
      await updateDisplayName(displayName);
      setStatusMsg('Display name updated without changing your persistent user ID.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update display name');
    } finally {
      setSaving(false);
    }
  };

  const handleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSaving(true);
    try {
      await upgradeToVerifiedAccount(upgradeEmail, upgradePassword);
      setStatusMsg('Account linked to email! Your user ID and issue history remain intact.');
      setUpgradeEmail('');
      setUpgradePassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to link email account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings & Identity</h1>
        <p className="text-sm text-slate-500">
          Manage your display name, account verification, and session.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          {errorMsg}
        </div>
      )}

      {/* Profile Display Name & Avatar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <User className="h-4 w-4 text-slate-500" />
            Profile Identity &amp; Photo
          </h2>
          <RoleBadge role={profile.role} />
        </div>

        <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-slate-100">
          <UserAvatar
            username={profile.username}
            avatarUrl={profile.avatar_url}
            size="lg"
          />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
                <Camera className="h-3.5 w-3.5" />
                <span>{saving ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={saving}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setStatusMsg(null);
                    setErrorMsg(null);
                    setSaving(true);
                    try {
                      await uploadAvatar(file);
                      setStatusMsg('Profile photo updated.');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Failed to upload photo'
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="hidden"
                />
              </label>

              {profile.avatar_url && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setStatusMsg(null);
                    setErrorMsg(null);
                    setSaving(true);
                    try {
                      await removeAvatar();
                      setStatusMsg('Profile photo removed.');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Failed to remove photo'
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              PNG, JPG, or WEBP up to 5 MB. Visible to your team across the board.
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200/80 space-y-1">
          <div>
            <strong>Persistent User ID:</strong>{' '}
            <code className="text-[11px] bg-white px-1.5 py-0.5 rounded border">
              {profile.id}
            </code>
          </div>
          <div>
            <strong>Permissions:</strong> {ROLE_META[profile.role].description}
          </div>
        </div>

        <form onSubmit={handleSaveName} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Display Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
          >
            Update Name
          </button>
        </form>
      </div>

      {/* Upgrade Guest Account to Verified Email */}
      {!profile.is_verified && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-500" />
            Upgrade to Verified Team Account
          </h2>
          <p className="text-xs text-slate-500">
            You are currently signed in via anonymous device authentication. Link an email and
            password to verify your identity across devices without losing your issue history.
          </p>

          <form onSubmit={handleUpgrade} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                required
                value={upgradeEmail}
                onChange={(e) => setUpgradeEmail(e.target.value)}
                placeholder="name@company.com"
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="password"
                required
                minLength={6}
                value={upgradePassword}
                onChange={(e) => setUpgradePassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
            >
              Link Email & Verify
            </button>
          </form>
        </div>
      )}

      {/* Workspace Access Code (Owner Only) */}
      {profile.role === 'owner' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-500" />
            Team Access Code (Public URL Protection)
          </h2>
          <p className="text-xs text-slate-500">
            Require a shared team passcode when new guests join from the public URL.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setStatusMsg(null);
              setErrorMsg(null);
              setSaving(true);
              try {
                await updateWorkspacePasscode(passcodeEnabled, newPasscode || undefined);
                setStatusMsg(
                  passcodeEnabled
                    ? 'Team access code enabled and saved.'
                    : 'Team access code disabled.'
                );
                setNewPasscode('');
              } catch (err) {
                setErrorMsg(
                  err instanceof Error ? err.message : 'Failed to update team access code'
                );
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-3"
          >
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={passcodeEnabled}
                onChange={(e) => setPasscodeEnabled(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Require team access code for guest sign-ins</span>
            </label>
            {passcodeEnabled && (
              <input
                type="password"
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder={
                  requirePasscode
                    ? 'Enter new passcode (leave blank to keep current)'
                    : 'Set team passcode'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium"
            >
              Save Access Settings
            </button>
          </form>
        </div>
      )}

      {/* Sign Out */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Sign Out</h3>
          <p className="text-xs text-slate-500">
            End your current session on this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );
}
