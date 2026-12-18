import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Camera, Plus, Save, Shield, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { formatShortTime } from '../../components/AppShell';
import { BRAND_ASSETS } from '../../constants/assets';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { db } from '../../lib/firebase';
import { compressAvatarImage } from '../../lib/media';
import {
  adminAssignRole,
  adminRevokeRole,
  adminSaveSiteSettings,
} from '../../services/chatService';
import type { AdminLog, AdminRole, AdminRoleType, ThemeMode, UserProfile } from '../../types/chat';

export function AdminSettingsPage() {
  const { firebaseUser, siteSettings, hasFirestoreAdminRole } = useAuth();
  const { showToast } = useToast();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [siteName, setSiteName] = useState(siteSettings.siteName);
  const [tagline, setTagline] = useState(siteSettings.tagline);
  const [logoURL, setLogoURL] = useState(siteSettings.logoURL || BRAND_ASSETS.logo);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>(siteSettings.defaultTheme);
  const [allowRegistration, setAllowRegistration] = useState(siteSettings.allowRegistration);
  const [maintenanceMode, setMaintenanceMode] = useState(siteSettings.maintenanceMode);
  const [maintenanceMessage, setMaintenanceMessage] = useState(siteSettings.maintenanceMessage || '');
  const [announcementBanner, setAnnouncementBanner] = useState(siteSettings.announcementBanner || '');
  const [savingSite, setSavingSite] = useState(false);

  const [admins, setAdmins] = useState<AdminRole[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);

  const [grantUid, setGrantUid] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantRole, setGrantRole] = useState<AdminRoleType>('moderator');

  useEffect(() => {
    setSiteName(siteSettings.siteName);
    setTagline(siteSettings.tagline);
    setLogoURL(siteSettings.logoURL || BRAND_ASSETS.logo);
    setDefaultTheme(siteSettings.defaultTheme);
    setAllowRegistration(siteSettings.allowRegistration);
    setMaintenanceMode(siteSettings.maintenanceMode);
    setMaintenanceMessage(siteSettings.maintenanceMessage || '');
    setAnnouncementBanner(siteSettings.announcementBanner || '');
  }, [siteSettings]);

  useEffect(() => {
    const unsubA = hasFirestoreAdminRole
      ? onSnapshot(
          query(collection(db, 'admins'), limit(50)),
          (snap) => setAdmins(snap.docs.map((d) => d.data() as AdminRole)),
          () => {},
        )
      : () => {};
    const unsubL = hasFirestoreAdminRole
      ? onSnapshot(
          query(collection(db, 'admin_logs'), orderBy('createdAt', 'desc'), limit(50)),
          (snap) => setLogs(snap.docs.map((d) => d.data() as AdminLog)),
          () => {},
        )
      : () => {};
    const unsubP = onSnapshot(
      hasFirestoreAdminRole
        ? query(collection(db, 'profiles'), limit(100))
        : query(collection(db, 'profiles'), where('status', '==', 'active'), limit(100)),
      (snap) => setProfiles(snap.docs.map((d) => d.data() as UserProfile)),
      () => {},
    );
    return () => {
      unsubA();
      unsubL();
      unsubP();
    };
  }, [hasFirestoreAdminRole]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file, 256);
      setLogoURL(compressed);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload logo', 'error');
    }
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingSite(true);
    try {
      await adminSaveSiteSettings({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        settings: {
          siteName,
          tagline,
          logoURL,
          defaultTheme,
          allowRegistration,
          maintenanceMode,
          maintenanceMessage,
          announcementBanner,
        },
      });
      showToast('Website settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSavingSite(false);
    }
  };

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !grantUid.trim() || !grantEmail.trim()) return;
    const perms =
      grantRole === 'super_admin'
        ? ['users', 'groups', 'reports', 'settings', 'admins']
        : grantRole === 'admin'
          ? ['users', 'groups', 'reports', 'settings']
          : ['reports', 'groups'];
    try {
      await adminAssignRole({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        targetUid: grantUid.trim(),
        targetEmail: grantEmail.trim(),
        role: grantRole,
        permissions: perms,
      });
      showToast('Admin role assigned', 'success');
      setGrantUid('');
      setGrantEmail('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to assign role', 'error');
    }
  };

  return (
    <AdminShell title="Website Settings & Admin Access" subtitle="Configure platform branding, maintenance mode, admin roles, and audit logs">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Website Settings */}
        <form
          onSubmit={handleSaveSite}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-5"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Website Settings
          </h2>

          <div className="flex items-center gap-4">
            <img
              src={logoURL || BRAND_ASSETS.logo}
              alt="Site Logo"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700"
            />
            <div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <Camera className="w-3.5 h-3.5" />
                Change Website Logo
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Website Name</label>
              <input
                type="text"
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Theme</label>
              <select
                value={defaultTheme}
                onChange={(e) => setDefaultTheme(e.target.value as ThemeMode)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              >
                <option value="dark">Modern Dark</option>
                <option value="light">Light Mode</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Top Announcement Banner</label>
              <input
                type="text"
                value={announcementBanner}
                onChange={(e) => setAnnouncementBanner(e.target.value)}
                placeholder="Optional site-wide banner text..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={allowRegistration}
                onChange={(e) => setAllowRegistration(e.target.checked)}
              />
              Allow New User Registrations
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-amber-600 dark:text-amber-400">
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
              />
              Enable Maintenance Mode
            </label>
          </div>

          {maintenanceMode && (
            <div>
              <label className="block text-xs font-medium mb-1">Maintenance Message</label>
              <input
                type="text"
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSite}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <Save className="w-4 h-4" />
              {savingSite ? 'Saving...' : 'Save Website Settings'}
            </button>
          </div>
        </form>

        {/* Admin Roles & Permissions */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-purple-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Admin Roles &amp; Permissions
            </h2>
          </div>

          <form onSubmit={handleGrantAdmin} className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Select User</label>
              <select
                value={grantUid}
                onChange={(e) => setGrantUid(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-xs"
              >
                <option value="">Choose user UID...</option>
                {profiles.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.fullName} (@{p.username})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Admin Email</label>
              <input
                type="email"
                required
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="email@domain.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select
                value={grantRole}
                onChange={(e) => setGrantRole(e.target.value as AdminRoleType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-xs"
              >
                <option value="moderator">Moderator</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Grant Role
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {admins.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                Primary administrator access is active for {firebaseUser?.email}. Add additional admins above.
              </p>
            ) : (
              admins.map((a) => (
                <div key={a.uid} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{a.email}</p>
                    <p className="text-slate-500">
                      Role: {a.role} · Permissions: {a.permissions.join(', ')}
                    </p>
                  </div>
                  {a.uid !== firebaseUser?.uid && (
                    <button
                      type="button"
                      onClick={() =>
                        firebaseUser &&
                        adminRevokeRole({
                          adminId: firebaseUser.uid,
                          adminEmail: firebaseUser.email || '',
                          targetUid: a.uid,
                        })
                      }
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                      title="Revoke admin access"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Admin Audit Logs */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Admin Activity Logs
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {logs.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No admin log entries yet.</p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {l.action} ({l.targetType})
                    </p>
                    <p className="text-slate-500 truncate">
                      {l.details} · {l.adminEmail}
                    </p>
                  </div>
                  <span className="font-mono-num text-slate-400 shrink-0">
                    {formatShortTime(l.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
