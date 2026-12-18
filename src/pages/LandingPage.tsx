import {
  ArrowRight,
  Check,
  Copy,
  ImagePlus,
  Lock,
  MessageSquare,
  Moon,
  Share2,
  Shield,
  Smartphone,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { BRAND_ASSETS } from '../constants/assets';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

export function LandingPage() {
  const { authReady, firebaseUser, siteSettings, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (authReady && firebaseUser?.emailVerified) {
    return <Navigate to="/dashboard" replace />;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyWebsiteLink = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopiedUrl(true);
      showToast('YOU CHAT website link copied', 'success');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast('Copy the link directly from your browser address bar.', 'info');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col">
      {/* Top Owner Bar (non-sticky so mobile sticky height stays well within budget) */}
      <div className="bg-slate-950 border-b border-slate-800 px-4 py-2 text-center">
        <p className="text-xs sm:text-sm font-bold tracking-wide text-white">
          Owner - Sundar Lal Bind
        </p>
      </div>

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#070B14]/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandMark />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#features"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#photo-chat"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Photo Chat
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <Link
              to="/admin/login"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Admin Portal
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Maintenance Notice if active */}
      {siteSettings.maintenanceMode && !isAdmin && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-6 py-3 text-center text-sm text-amber-800 dark:text-amber-200">
          {siteSettings.maintenanceMessage || 'Scheduled maintenance is currently active.'}
        </div>
      )}

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {siteSettings.tagline}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>Desktop, Android &amp; iPhone Ready</span>
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton variant="subtle" label="Install Mobile App" />
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <h1
                className="font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)', textWrap: 'balance' }}
              >
                Public mobile chat and photo sharing app, open for everyone.
              </h1>

              <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Install or open {siteSettings.siteName} on any Android phone, iPhone, or computer to send instant messages and photos publicly with anyone on the app. Choose Admin Panel or New User Register below.
              </p>

              {/* 2 Primary Access Options */}
              <div className="mt-8 grid sm:grid-cols-2 gap-4">
                <Link
                  to="/admin/login"
                  className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] hover:border-purple-500/60 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                        01. Admin Panel
                      </span>
                      <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Admin Password Login
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Sign in with your Admin Password to add members by phone number or link and manage groups.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400 group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                    Open Admin Panel
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>

                <Link
                  to="/register"
                  className="group p-5 rounded-2xl border border-blue-600/40 bg-blue-600 text-white hover:bg-blue-700 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-blue-100">
                        02. New User Register
                      </span>
                      <UserPlus className="w-4 h-4 text-white" />
                    </div>
                    <h2 className="text-base font-bold text-white">
                      Join &amp; Start Chatting
                    </h2>
                    <p className="text-xs text-blue-100 leading-relaxed">
                      Sign up with your email or mobile number and send messages and photos to anyone on {siteSettings.siteName}.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                    Register New Account
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                <Link
                  to="/login"
                  className="font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-4 whitespace-nowrap"
                >
                  Already registered? Sign In
                </Link>
                <span aria-hidden="true">&middot;</span>
                <Link
                  to="/links"
                  className="font-medium hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                >
                  All-in-One Links Hub
                </Link>
                <span aria-hidden="true">&middot;</span>
                <button
                  type="button"
                  onClick={handleCopyWebsiteLink}
                  className="inline-flex items-center gap-1.5 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Link Copied' : 'Copy Website Link'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0B1221] via-[#101C36] to-[#090E1B] relative">
                <img
                  src={BRAND_ASSETS.heroWorkspace}
                  alt="YOU CHAT desktop and mobile messaging workspace"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-6 sm:p-8">
                  <div>
                    <p className="text-base font-semibold text-white">
                      Real-time delivery across every screen
                    </p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-200 max-w-md">
                      Live online status, typing indicators, read receipts, and instant Cloud Firestore message synchronization.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Capabilities Bento & Photo Chat Showcase */}
        <section
          id="features"
          className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F1C]"
        >
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-12">
            <div className="grid lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-7">
                <h2
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Focused communication for members, complete member control for the owner
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every workflow in {siteSettings.siteName} is designed around fast everyday messaging while keeping member adding, phone contact imports, and moderation securely in Admin hands.
              </p>
            </div>

            <div id="photo-chat" className="grid lg:grid-cols-12 gap-6 items-stretch">
              {/* Visual Showcase Card (7 cols) */}
              <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0B1221] via-[#101C36] to-[#090E1B] relative min-h-[300px]">
                <img
                  src={BRAND_ASSETS.photoChatShowcase}
                  alt="Mobile photo sharing conversation on YOU CHAT"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex items-end p-6 sm:p-8">
                  <div className="max-w-lg">
                    <p className="text-xs font-semibold text-blue-300">
                      Instant Chat &amp; Photo Sharing
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-white">
                      Send messages, emojis, and crisp photos from any phone
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-200">
                      Built-in compression keeps photos fast over mobile data while preserving sharp detail and instant read receipts.
                    </p>
                  </div>
                </div>
              </div>

              {/* Numbered Editorial Capabilities List (5 cols) */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1322] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-6 divide-y divide-slate-200 dark:divide-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      01. Public 1-to-1 &amp; Group Conversations
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Message anyone on {siteSettings.siteName} with instant replies, message search, unread counters, and emoji reactions.
                    </p>
                  </div>

                  <div className="pt-5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      02. Verified Photo-Only User Uploads
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Members send text, emojis, and validated photos (JPG, PNG, WebP, GIF) cleanly from desktop or phone cameras.
                    </p>
                  </div>

                  <div className="pt-5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      03. Admin-Only Add Member by Number or Link
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Only administrators with the Admin Password can import mobile phone contacts, dispatch SMS/WhatsApp invites, or generate join links.
                    </p>
                  </div>

                  <div className="pt-5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      04. Protected Database &amp; Moderation Controls
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Member-scoped Firestore rules, private PII isolation, user reporting, and server-side Admin Password verification.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. How It Works + Admin Showcase */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-12">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  Simple 3-Step Flow
                </p>
                <h2
                  className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  From one website link to live conversations in seconds
                </h2>
              </div>

              <div className="space-y-5">
                <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>01. Share One Website Link</span>
                  </div>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Every visitor sees the Owner header and two clear entry paths: Admin Panel for management or New User Register for instant onboarding.
                  </p>
                </div>

                <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
                    <ImagePlus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>02. Register with Email or Mobile Number</span>
                  </div>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    New users create an account via Google or email, attach their mobile number if desired, and immediately message anyone in {siteSettings.siteName}.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
                    <MessageSquare className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span>03. Admin Adds Contacts &amp; Sends Direct Invites</span>
                  </div>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Log into the Admin Panel using your password to add members directly by mobile number, send SMS or WhatsApp links, and oversee activity.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0B1221] via-[#101C36] to-[#090E1B] aspect-video relative">
                <img
                  src={BRAND_ASSETS.adminControlShowcase}
                  alt="YOU CHAT desktop directory and team chat console"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-6 sm:p-8">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Unified Workspace &amp; Admin Console
                    </p>
                    <p className="mt-1 text-xs text-slate-200 max-w-lg">
                      Separate Admin Console for member directory management, phone contact matching, group permissions, and site settings.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Final Action Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Ready to start messaging on {siteSettings.siteName}?
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Register as a new user in seconds, enter the Admin Console to add contacts by number or link, or copy the website link to share.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <PWAInstallButton variant="primary" label="Install Mobile App" />
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                New User Register
              </Link>
              <Link
                to="/admin/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                Admin Panel
              </Link>
              <button
                type="button"
                onClick={handleCopyWebsiteLink}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4" />
                {copiedUrl ? 'Copied' : 'Share Site'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F1C]">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {siteSettings.siteName}
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>{siteSettings.tagline}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Owner - Sundar Lal Bind</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/register" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              New User Register
            </Link>
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              Sign In
            </Link>
            <Link to="/admin/login" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              Admin Panel
            </Link>
            <Link to="/links" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              Links Hub
            </Link>
            <Link to="/apk" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              Android APK
            </Link>
            <Link to="/forgot-password" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap">
              Reset Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
