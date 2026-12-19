import React, { useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Mail, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export function WelcomeScreen() {
  const {
    continueAsGuest,
    signInWithEmail,
    signUpWithEmail,
    resetPasswordWithCode,
    requestPasswordResetFromAdmin,
    isConfigured,
    requirePasscode,
  } = useAuth();
  const [mode, setMode] = useState<'quick' | 'signin' | 'signup' | 'reset'>('quick');
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [requestingCode, setRequestingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!isConfigured) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">
                Convex Configuration Required
              </h1>
              <p className="text-sm text-slate-500">
                SaaS Development Control Board requires a live Convex deployment.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm text-slate-600 bg-slate-50 rounded-xl p-4 border border-slate-200">
            <p className="font-medium text-slate-800">To connect your workspace:</p>
            <ol className="list-decimal list-inside space-y-1.5">
              <li>Create a deployment in the Convex Dashboard (no credit card required).</li>
              <li>Run <code className="px-1.5 py-0.5 bg-white border rounded text-xs">npx convex dev</code> in the project folder to push the schema &amp; functions and generate <code className="px-1.5 py-0.5 bg-white border rounded text-xs">.env.local</code>.</li>
              <li>Or copy <code className="px-1.5 py-0.5 bg-white border rounded text-xs">.env.example</code> to <code className="px-1.5 py-0.5 bg-white border rounded text-xs">.env</code> and set <code className="px-1.5 py-0.5 bg-white border rounded text-xs">VITE_CONVEX_URL</code>.</li>
              <li>Restart the dev server or redeploy via GitHub Actions.</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  const handleRequestResetFromAdmin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Enter your account email address first.');
      return;
    }
    setRequestingCode(true);
    try {
      const res = await requestPasswordResetFromAdmin(email);
      setInfoMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send reset request');
    } finally {
      setRequestingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'quick') {
        await continueAsGuest(username, passcode);
      } else if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, username);
        setInfoMsg('Account created! If email confirmation is enabled, check your inbox.');
      } else {
        await resetPasswordWithCode(email, resetCode, password);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-lg bg-slate-900 flex items-center justify-center shadow-sm p-1.5">
            <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
              <polygon points="32,6 47,32 17,32" fill="#facc15" />
              <polygon points="17,32 32,58 2,58" fill="#facc15" />
              <polygon points="47,32 62,58 32,58" fill="#facc15" />
            </svg>
          </div>
          <span className="text-lg font-semibold tracking-tight text-slate-900">
            WhiteSpace
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-7">
          {mode === 'quick' ? (
            <>
              <h1 className="text-xl font-semibold text-slate-900 mb-1">
                What should we call you?
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                Enter your name to join the development board. Your identity is persisted on this device.
              </p>
            </>
          ) : mode === 'signin' ? (
            <>
              <h1 className="text-xl font-semibold text-slate-900 mb-1">
                Verified Team Sign In
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                Sign in with your invited team email for verified role permissions.
              </p>
            </>
          ) : mode === 'signup' ? (
            <>
              <h1 className="text-xl font-semibold text-slate-900 mb-1">
                Create Verified Team Account
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                Register with your team email to claim an invited role.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold text-slate-900 mb-1">
                Reset Password
              </h1>
              <p className="text-sm text-slate-500 mb-6">
                Enter your email, the 8-character reset code from your board owner, and a new password.
              </p>
            </>
          )}

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'quick' || mode === 'signup') && (
              <div>
                <label
                  htmlFor="username-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Display Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="username-input"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Rahul, Priya, Arun"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    autoFocus
                  />
                </div>
              </div>
            )}

            {mode === 'quick' && requirePasscode && (
              <div>
                <label
                  htmlFor="passcode-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Team Access Code
                </label>
                <input
                  id="passcode-input"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter workspace passcode"
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                />
              </div>
            )}

            {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
              <>
                <div>
                  <label
                    htmlFor="email-input"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="email-input"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    />
                  </div>
                </div>
                {mode === 'reset' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <span className="text-xs text-slate-600">
                        Need a code? Notify the board owner.
                      </span>
                      <button
                        type="button"
                        disabled={requestingCode}
                        onClick={handleRequestResetFromAdmin}
                        className="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 shrink-0"
                      >
                        {requestingCode ? 'Sending...' : 'Request Code from Admin'}
                      </button>
                    </div>
                    <div>
                      <label
                        htmlFor="reset-code-input"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        One-Time Reset Code
                      </label>
                      <input
                        id="reset-code-input"
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                        placeholder="e.g. A7K9P2M4"
                        className="w-full px-3 py-2.5 text-sm font-mono uppercase bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password-input"
                      className="block text-sm font-medium text-slate-700"
                    >
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setErrorMsg(null);
                        }}
                        className="text-xs text-slate-600 hover:text-slate-900 hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="password-input"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <span>
                {submitting
                  ? 'Connecting...'
                  : mode === 'quick'
                  ? 'Continue'
                  : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Reset Password & Sign In'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col gap-2 text-xs text-slate-500">
            {mode === 'quick' ? (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  Anonymous access (Collaborator)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className="text-slate-700 font-medium hover:underline"
                >
                  Team Email Sign In
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setMode('quick');
                    setErrorMsg(null);
                  }}
                  className="text-slate-700 font-medium hover:underline"
                >
                  ← Back to Quick Access
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'signin' ? 'signup' : 'signin');
                    setErrorMsg(null);
                  }}
                  className="text-slate-700 font-medium hover:underline"
                >
                  {mode === 'signin' ? 'Need an account? Sign Up' : 'Already have an account? Sign In'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
