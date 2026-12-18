import { ArrowRight, CheckCircle2, Copy, Loader2, Moon, ShieldAlert, Sun, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { acceptInvitationAndConnect, getInvitationById } from '../services/chatService';
import type { Invitation } from '../types/chat';

export function InvitePage() {
  const { inviteId = '' } = useParams<{ inviteId: string }>();
  const { authReady, firebaseUser, profile, siteSettings, loginWithGoogle } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [invite, setInvite] = useState<Invitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    getInvitationById(inviteId)
      .then((res) => {
        if (!active) return;
        setInvite(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load invitation.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inviteId]);

  const isExpiredOrRevoked =
    !invite || invite.status !== 'pending' || invite.usesCount >= invite.maxUses;

  const handleAcceptSignedIn = async () => {
    if (!profile || !invite) return;
    setAccepting(true);
    try {
      const convId = await acceptInvitationAndConnect({
        inviteId: invite.id,
        newUser: profile,
      });
      showToast(`Connected with ${invite.inviterName}`, 'success');
      navigate(convId ? `/chat/${convId}` : '/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept invitation', 'error');
    } finally {
      setAccepting(false);
    }
  };

  const handleGoogleAccept = async () => {
    if (!invite) return;
    setAccepting(true);
    try {
      try {
        sessionStorage.setItem('youchat_pending_invite', invite.id);
      } catch {
        // ignore
      }
      await loginWithGoogle();
      showToast('Welcome to YOU CHAT', 'success');
      navigate('/dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between max-w-6xl w-full mx-auto">
        <Link to="/">
          <BrandMark />
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 sm:p-8 shadow-sm text-center">
          {loading || !authReady ? (
            <div className="py-8 flex flex-col items-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Checking invitation...</p>
            </div>
          ) : errorMsg ? (
            <div className="py-4">
              <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
              <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
                Unable to load invitation
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{errorMsg}</p>
              <Link
                to="/"
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                Go Home
              </Link>
            </div>
          ) : isExpiredOrRevoked ? (
            <div className="py-4">
              <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
              <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
                Invitation Unavailable
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                This invitation link is invalid, has already reached its usage limit, or was revoked.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  to="/register"
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  Create Account
                </Link>
                <Link
                  to="/login"
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                >
                  Sign In
                </Link>
              </div>
            </div>
          ) : (
            <div>
              <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <UserPlus className="w-6 h-6" />
              </div>

              <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
                Join {siteSettings.siteName}
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">{invite.inviterName}</span> invited you to connect and chat on {siteSettings.siteName}.
              </p>

              {invite.note && (
                <div className="mt-4 p-3 rounded-xl bg-slate-100 dark:bg-[#141C31] text-xs text-slate-700 dark:text-slate-300">
                  &ldquo;{invite.note}&rdquo;
                </div>
              )}

              {firebaseUser?.emailVerified && profile ? (
                firebaseUser.uid === invite.inviterUid ? (
                  <div className="mt-6 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      This is your own invitation link. Share it with a friend or phone contact so they can join and connect with you directly.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(window.location.href);
                          showToast('Invitation link copied', 'success');
                        } catch {
                          showToast('Copy link from your address bar.', 'info');
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                    >
                      <Copy className="w-4 h-4" />
                      Copy Invitation Link
                    </button>
                    <div className="flex items-center justify-center gap-4 text-xs">
                      <Link to="/contacts" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
                        Open Phone Contacts
                      </Link>
                      <Link to="/dashboard" className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                        Return to Dashboard
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 space-y-3">
                    <button
                      type="button"
                      disabled={accepting}
                      onClick={handleAcceptSignedIn}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {accepting ? 'Connecting...' : `Accept & Chat with ${invite.inviterName}`}
                    </button>
                    <Link
                      to="/dashboard"
                      className="block text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Return to Dashboard
                    </Link>
                  </div>
                )
              ) : (
                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    disabled={accepting}
                    onClick={handleGoogleAccept}
                    className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {accepting ? 'Joining...' : 'Accept Invite with Google'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <Link
                    to={`/register?invite=${encodeURIComponent(invite.id)}`}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131B2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white transition-colors"
                  >
                    Register with Email &amp; Password
                  </Link>

                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Already have an account?{' '}
                    <Link
                      to={`/login?invite=${encodeURIComponent(invite.id)}`}
                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Sign in
                    </Link>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
