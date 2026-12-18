import {
  collection,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { Contact, Megaphone, MessageSquare, Send, ShieldAlert, UserCheck, Users, UsersRound } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '../../components/AdminShell';
import { formatShortTime } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { db } from '../../lib/firebase';
import { adminBroadcastAnnouncement } from '../../services/chatService';
import type { AdminLog, UserProfile } from '../../types/chat';

export function AdminDashboardPage() {
  const { firebaseUser, hasFirestoreAdminRole } = useAuth();
  const { showToast } = useToast();

  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    onlineUsers: 0,
    totalConversations: 0,
    totalGroups: 0,
    pendingReports: 0,
  });
  const [recentLogs, setRecentLogs] = useState<AdminLog[]>([]);
  const [activeUserIds, setActiveUserIds] = useState<string[]>([]);

  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceBody, setAnnounceBody] = useState('');
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  useEffect(() => {
    async function loadCounts() {
      try {
        const activeCountPromise = getCountFromServer(
          query(collection(db, 'profiles'), where('status', '==', 'active')),
        );
        if (!hasFirestoreAdminRole) {
          const activeU = await activeCountPromise;
          setStats((prev) => ({
            ...prev,
            totalUsers: activeU.data().count,
            activeUsers: activeU.data().count,
          }));
          return;
        }

        const [totalU, activeU, onlineU, totalC, totalG, pendingR] = await Promise.all([
          getCountFromServer(collection(db, 'profiles')),
          activeCountPromise,
          getCountFromServer(query(collection(db, 'profiles'), where('online', '==', true))),
          getCountFromServer(collection(db, 'conversations')),
          getCountFromServer(collection(db, 'groups')),
          getCountFromServer(query(collection(db, 'user_reports'), where('status', '==', 'pending'))),
        ]);
        setStats({
          totalUsers: totalU.data().count,
          activeUsers: activeU.data().count,
          onlineUsers: onlineU.data().count,
          totalConversations: totalC.data().count,
          totalGroups: totalG.data().count,
          pendingReports: pendingR.data().count,
        });
      } catch (err) {
        console.error('Failed to load admin counts:', err);
      }
    }
    void loadCounts();

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('status', '==', 'active'), limit(40)),
      (snap) => {
        setActiveUserIds(snap.docs.map((d) => (d.data() as UserProfile).uid));
      },
      () => {},
    );

    const unsubLogs = hasFirestoreAdminRole
      ? onSnapshot(
          query(collection(db, 'admin_logs'), orderBy('createdAt', 'desc'), limit(12)),
          (snap) => setRecentLogs(snap.docs.map((d) => d.data() as AdminLog)),
          () => {},
        )
      : () => {};

    return () => {
      unsubProfiles();
      unsubLogs();
    };
  }, [hasFirestoreAdminRole]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!announceTitle.trim() || !announceBody.trim()) return;
    setSendingAnnounce(true);
    try {
      await adminBroadcastAnnouncement({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        title: announceTitle,
        body: announceBody,
        recipientUids: activeUserIds,
      });
      showToast('Announcement sent to active users', 'success');
      setAnnounceTitle('');
      setAnnounceBody('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Broadcast failed', 'error');
    } finally {
      setSendingAnnounce(false);
    }
  };

  const kpis = [
    { label: 'Total Users', value: stats.totalUsers, icon: Users, color: 'text-blue-600 dark:text-blue-400' },
    { label: 'Active Users', value: stats.activeUsers, icon: UserCheck, color: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Online Now', value: stats.onlineUsers, icon: UsersRound, color: 'text-purple-600 dark:text-purple-400' },
    { label: 'Conversations', value: stats.totalConversations, icon: MessageSquare, color: 'text-blue-600 dark:text-blue-400' },
    { label: 'Total Groups', value: stats.totalGroups, icon: UsersRound, color: 'text-purple-600 dark:text-purple-400' },
    { label: 'Pending Reports', value: stats.pendingReports, icon: ShieldAlert, color: 'text-amber-600 dark:text-amber-400' },
  ];

  return (
    <AdminShell title="Platform Overview" subtitle="Live metrics, contacts, and activity">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Contact className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Member (Mobile Number or Invite Link)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Add members using their phone number, send an invite link via SMS/WhatsApp, and start chatting.
              </p>
            </div>
          </div>
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
          >
            <Contact className="w-4 h-4" />
            Add Member
          </Link>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {k.label}
                  </span>
                  <Icon className={`w-4 h-4 ${k.color}`} />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
                  {k.value}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Broadcast Announcement */}
          <form
            onSubmit={handleBroadcast}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Megaphone className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Broadcast Announcement
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send a notification to all active YOU CHAT members ({activeUserIds.length} active recipients).
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Announcement Title
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={announceTitle}
                onChange={(e) => setAnnounceTitle(e.target.value)}
                placeholder="Platform Update"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Message Body
              </label>
              <textarea
                required
                rows={3}
                maxLength={300}
                value={announceBody}
                onChange={(e) => setAnnounceBody(e.target.value)}
                placeholder="Write announcement details..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <button
              type="submit"
              disabled={sendingAnnounce || activeUserIds.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingAnnounce ? 'Sending...' : 'Send Announcement'}
            </button>
          </form>

          {/* Recent Platform Activity */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Admin Activity
              </h2>
            </div>
            {recentLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Administrative actions such as user moderation, setting updates, and broadcasts are logged here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {recentLogs.map((log) => (
                  <div key={log.id} className="px-6 py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {log.action} · <span className="text-slate-500 font-normal">{log.targetType}</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                        {log.details || log.targetId} — by {log.adminEmail}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                      {formatShortTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
