import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, Shield } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

interface PasscodeStatus {
  configured: boolean;
  claimed: boolean;
  ready: boolean;
}

export function AdminLoginPage() {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    passcodeUnlocked,
    unlockWithPasscode,
    loginWithEmail,
    loginWithGoogle,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [passcodeStatus, setPasscodeStatus] = useState<PasscodeStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/passcode/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PasscodeStatus | null) => {
        if (data) setPasscodeStatus(data);
      })
      .catch(() => {
        // Ignore if status check fails
      });
  }, []);

  if (authReady && firebaseUser?.emailVerified && isAdmin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const isFirstRunSetup = passcodeStatus && !passcodeStatus.ready;

    if (isFirstRunSetup && passcode !== confirmPasscode) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isFirstRunSetup
        ? '/api/admin/passcode/claim'
        : '/api/admin/passcode/verify';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        throw new Error(data.error || 'Admin password verification failed.');
      }

      unlockWithPasscode(data.token);
      setPasscode('');
      setConfirmPasscode('');
      if (isFirstRunSetup) {
        setPasscodeStatus({ configured: false, claimed: true, ready: true });
      }

      if (firebaseUser?.emailVerified) {
        showToast('Admin Console unlocked', 'success');
        navigate('/admin/dashboard');
      } else {
        showToast('Admin password verified. Sign in with Google below to open workspace.', 'success');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
      showToast('Signed in successfully', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithEmail(email, password, false);
      showToast('Verifying administrator permissions...', 'info');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const needsFirstRunClaim = passcodeStatus !== null && !passcodeStatus.ready;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex flex-col">
      <div className="bg-gradient-to-r from-slate-950 via-[#0A1328] to-slate-950 border-b border-slate-800 px-4 py-2.5 text-center">
        <p className="text-sm sm:text-base font-extrabold tracking-wide text-white">
          Owner - Sundar Lal Bind
        </p>
      </div>
      <header className="px-6 py-4 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/">
          <BrandMark />
        </Link>
        <div className="flex items-center gap-4">
          <Link
            to="/links"
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            All Options
          </Link>
          <Link
            to="/login"
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            User Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Admin Console
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter your Admin Password or sign in as Administrator
              </p>
            </div>
          </div>

          {passcodeUnlocked && !firebaseUser?.emailVerified && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Admin password verified</span>
              </div>
              <p>
                Click &ldquo;Continue with Google&rdquo; below to connect your account so you can add phone contacts and chat.
              </p>
            </div>
          )}

          {firebaseUser && !isAdmin && !passcodeUnlocked && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold">Signed in as {firebaseUser.email}</p>
              <p>
                Enter the Admin Password below to unlock Admin &amp; Contacts management, or return to your chat workspace.
              </p>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="font-semibold underline pt-1"
              >
                Return to Chat
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Admin Password Unlock / First-Run Setup Form */}
          <form onSubmit={handlePasscodeSubmit} className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11192C]">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                {needsFirstRunClaim ? 'Set First-Run Admin Password' : 'Admin Password Access'}
              </h2>
            </div>

            {needsFirstRunClaim && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                No admin password has been set yet. Enter your desired password once below (minimum 8 characters) to activate Admin Console access.
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {needsFirstRunClaim ? 'Create Admin Password' : 'Admin Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPasscode ? 'text' : 'password'}
                  required
                  minLength={needsFirstRunClaim ? 8 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={needsFirstRunClaim ? 'Choose admin password' : 'Enter admin password'}
                  className="w-full pl-9 pr-10 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPasscode ? 'Hide password' : 'Show password'}
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsFirstRunClaim && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Confirm Admin Password
                </label>
                <input
                  type={showPasscode ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter admin password"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Verifying...'
                : needsFirstRunClaim
                  ? 'Save Admin Password & Unlock'
                  : 'Unlock Admin with Password'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {!firebaseUser?.emailVerified && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleLogin}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131B2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              {passcodeUnlocked ? 'Continue with Google to Enter Admin' : 'Sign in with Administrator Google Account'}
            </button>
          )}

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span>or admin email &amp; password</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@domain.com"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Account Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter account password"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Sign In with Email'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
