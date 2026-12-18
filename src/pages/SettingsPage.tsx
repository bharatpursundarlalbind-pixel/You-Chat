import { Bell, Eye, KeyRound, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { updatePrivateSettings, updateUserProfile } from '../services/chatService';

export function SettingsPage() {
  const { profile, privateInfo, firebaseUser, sendResetEmail, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const handleThemeSwitch = async (next: 'dark' | 'light') => {
    setTheme(next);
    if (profile) {
      try {
        await updatePrivateSettings(profile.uid, { theme: next });
      } catch {
        // Local theme applied even if offline
      }
    }
  };

  const toggleOnlineVisibility = async () => {
    if (!profile) return;
    try {
      await updateUserProfile(profile.uid, {
        showOnlineStatus: !profile.showOnlineStatus,
      });
      showToast('Privacy setting updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const toggleNotifyPref = async (
    key: 'notifyMessages' | 'notifyGroups' | 'notifyAnnouncements',
    current: boolean,
  ) => {
    if (!profile) return;
    try {
      await updatePrivateSettings(profile.uid, { [key]: !current });
      showToast('Notification preference updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#070B14] p-6 sm:p-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Settings
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Customize appearance, privacy, notifications, and account security.
            </p>
          </div>

          {/* Appearance */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Appearance
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Switch between Modern Dark and Light themes.
            </p>
            <div className="mt-4 inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#141C31]">
              <button
                type="button"
                onClick={() => handleThemeSwitch('dark')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  theme === 'dark'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Modern Dark
              </button>
              <button
                type="button"
                onClick={() => handleThemeSwitch('light')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light Mode
              </button>
            </div>
          </section>

          {/* Privacy */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Eye className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Show Online Status
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Allow other members to see when you are actively online.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleOnlineVisibility}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                profile?.showOnlineStatus
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {profile?.showOnlineStatus ? 'Visible' : 'Hidden'}
            </button>
          </section>

          {/* Notification Preferences */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Notification Preferences
              </h2>
            </div>

            {[
              {
                key: 'notifyMessages' as const,
                label: 'Direct Message Alerts',
                desc: 'Receive notifications when someone sends you a private message.',
                val: privateInfo?.notifyMessages ?? true,
              },
              {
                key: 'notifyGroups' as const,
                label: 'Group Activity & Invitations',
                desc: 'Receive notifications for group invitations and group messages.',
                val: privateInfo?.notifyGroups ?? true,
              },
              {
                key: 'notifyAnnouncements' as const,
                label: 'Admin Announcements',
                desc: 'Receive important platform updates from administrators.',
                val: privateInfo?.notifyAnnouncements ?? true,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/70"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleNotifyPref(item.key, item.val)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                    item.val
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.val ? 'Enabled' : 'Muted'}
                </button>
              </div>
            ))}
          </section>

          {/* Security */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Account &amp; Security
              </h2>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Password Recovery
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Send a password reset link to {firebaseUser?.email}.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!firebaseUser?.email) return;
                  try {
                    await sendResetEmail(firebaseUser.email);
                    showToast('Password reset email sent', 'success');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Failed to send reset link', 'error');
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Send Reset Link
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Sign out from this browser session
              </span>
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
