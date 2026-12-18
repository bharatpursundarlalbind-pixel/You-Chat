import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  LogIn,
  Moon,
  Share2,
  Shield,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { db } from '../lib/firebase';
import { buildWhatsAppHref } from '../lib/contacts';
import { createInvitation } from '../services/chatService';
import type { Invitation } from '../types/chat';

export function LinksPage() {
  const { profile, firebaseUser, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const queryInviteId = searchParams.get('invite')?.trim() || '';
  const [myActiveInvites, setMyActiveInvites] = useState<Invitation[]>([]);
  const [generating, setGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!profile?.uid || !isAdmin) {
      setMyActiveInvites([]);
      return;
    }
    const q = query(
      collection(db, 'invitations'),
      where('inviterUid', '==', profile.uid),
      limit(10),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Invitation)
          .filter((inv) => inv.status === 'pending' && inv.usesCount < inv.maxUses)
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            return tb - ta;
          });
        setMyActiveInvites(list);
      },
      () => {},
    );
  }, [profile?.uid, isAdmin]);

  const activeInviteId = queryInviteId || myActiveInvites[0]?.id || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const newUserPath = activeInviteId
    ? `/register?invite=${encodeURIComponent(activeInviteId)}`
    : '/register';
  const signInPath = activeInviteId
    ? `/login?invite=${encodeURIComponent(activeInviteId)}`
    : '/login';

  const mainHubUrl = activeInviteId
    ? `${origin}/links?invite=${encodeURIComponent(activeInviteId)}`
    : `${origin}/links`;

  const combinedShareText = useMemo(() => {
    const lines = [
      'YOU CHAT — Open Link',
      `Main Link (2 Options: Admin Panel & New User Sign Up): ${mainHubUrl}`,
      `1. Admin Panel: ${origin}/admin/login`,
      `2. New User Sign Up & Chat: ${origin}${newUserPath}`,
      `Existing User Sign In: ${origin}${signInPath}`,
    ];
    return lines.join('\n');
  }, [mainHubUrl, newUserPath, signInPath, origin]);

  const handleCopy = async (text: string, id: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast(message, 'success');
      setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 2000);
    } catch {
      showToast('Copy failed. Please copy the link manually.', 'error');
    }
  };

  const handleGenerateInviteForHub = async () => {
    if (!profile || !isAdmin) return;
    setGenerating(true);
    try {
      const created = await createInvitation({
        inviterUid: profile.uid,
        inviterName: profile.fullName,
        note: 'YOU CHAT Official Invite',
        maxUses: 25,
      });
      setSearchParams({ invite: created.id });
      showToast('Admin invite link attached to main hub link', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate invite link', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col">
      <div className="bg-gradient-to-r from-slate-950 via-[#0A1328] to-slate-950 border-b border-slate-800 px-4 py-2.5 text-center">
        <p className="text-sm sm:text-base font-extrabold tracking-wide text-white">
          Owner - Sundar Lal Bind
        </p>
      </div>
      <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#070B14]/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link to={firebaseUser?.emailVerified ? '/dashboard' : '/'}>
            <BrandMark size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="subtle" label="Install App" />
            <Link
              to="/apk"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Get .APK
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <Link
              to={firebaseUser?.emailVerified ? '/dashboard' : signInPath}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              {firebaseUser?.emailVerified ? 'Open Chat' : 'Sign In'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Main 2-Option Portal */}
        <section className="space-y-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Link2 className="w-4 h-4" />
              YOU CHAT MAIN LINK
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
              Choose how you want to enter
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              Admins can log in with the Admin Password to add users &amp; contacts. Anyone can sign up using their email to chat and send photos.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {/* Option 1: Admin Panel */}
            <div className="rounded-2xl border-2 border-purple-500/40 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      Option 1 &middot; Admin Only
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Admin Panel
                    </h2>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Only the Administrator can log in with the Admin Password to add people from mobile contacts, invite new users, and manage the platform.
                </p>
              </div>

              <div className="space-y-2">
                <Link
                  to={isAdmin ? '/admin/users' : '/admin/login'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
                >
                  <Shield className="w-4 h-4" />
                  {isAdmin ? 'Open Admin Users & Contacts' : 'Login to Admin Panel'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => handleCopy(`${origin}/admin/login`, 'admin-link', 'Admin Login link copied!')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {copiedId === 'admin-link' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy Admin Panel Link
                </button>
              </div>
            </div>

            {/* Option 2: New User Sign Up & Chat */}
            <div className="rounded-2xl border-2 border-blue-500/40 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <UserPlus className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Option 2 &middot; For All Users
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      New User Register
                    </h2>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Anyone can open this link, sign up with their email or mobile number, and message or send photos to anyone on YOU CHAT.
                </p>
              </div>

              <div className="space-y-2">
                <Link
                  to={newUserPath}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  New User Register (Email / Number)
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={signInPath}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleCopy(`${origin}${newUserPath}`, 'new-user-link', 'New User Sign Up link copied!')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {copiedId === 'new-user-link' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy Link
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Single Shareable Main Link Box */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Share This Single Main Link
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Gives recipients both options (Admin Panel &amp; New User Sign Up) on one screen.
              </p>
            </div>
            {isAdmin && !activeInviteId && (
              <button
                type="button"
                onClick={handleGenerateInviteForHub}
                disabled={generating}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0 disabled:opacity-60"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {generating ? 'Attaching...' : 'Attach Direct Chat Invite'}
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              readOnly
              value={mainHubUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0A0F1C] text-xs font-mono text-slate-800 dark:text-slate-200"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(mainHubUrl, 'hub-url', 'Main Link copied!')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                {copiedId === 'hub-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Main Link
              </button>
              <button
                type="button"
                onClick={() => handleCopy(combinedShareText, 'all-text', 'All links copied together!')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141C31] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold"
              >
                {copiedId === 'all-text' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
                Copy All
              </button>
              <a
                href={buildWhatsAppHref('', combinedShareText) || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
