import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Bell, Check, CheckCheck, Megaphone, MessageSquare, ShieldAlert, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell, formatShortTime } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/chatService';
import type { NotificationItem, NotificationType } from '../types/chat';

export function NotificationsPage() {
  const { authReady, firebaseUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const uid = firebaseUser?.uid;

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | NotificationType>('all');

  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      limit(80),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
    );
  }, [authReady, uid]);

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications],
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  const renderIcon = (type: NotificationType) => {
    switch (type) {
      case 'group_invite':
      case 'group_message':
        return <Users className="w-4 h-4 text-purple-500" />;
      case 'admin_announcement':
        return <Megaphone className="w-4 h-4 text-amber-500" />;
      case 'account_update':
        return <ShieldAlert className="w-4 h-4 text-red-500" />;
      default:
        return <MessageSquare className="w-4 h-4 text-blue-500" />;
    }
  };

  return (
    <AppShell unreadNotificationsCount={unreadIds.length}>
      <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#070B14] p-6 sm:p-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Notifications
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                <span className="font-mono-num">{unreadIds.length}</span> unread updates across messages, groups, and announcements.
              </p>
            </div>
            {unreadIds.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await markAllNotificationsRead(unreadIds);
                    showToast('All notifications marked as read', 'success');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Failed to update', 'error');
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-4 h-4" />
                Mark All Read
              </button>
            )}
          </div>

          <div className="mt-5 flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'message', label: 'Messages' },
              { id: 'group_invite', label: 'Group Invites' },
              { id: 'group_message', label: 'Group Chats' },
              { id: 'admin_announcement', label: 'Announcements' },
              { id: 'account_update', label: 'Account' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] divide-y divide-slate-100 dark:divide-slate-800/70 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-10 text-center">
                <Bell className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No notifications
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  New messages, group invitations, and announcements will appear here.
                </p>
              </div>
            ) : (
              filtered.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 sm:px-5 flex items-start justify-between gap-4 transition-colors ${
                    n.read ? 'opacity-75' : 'bg-blue-600/[0.04] dark:bg-blue-500/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      if (!n.read) {
                        await markNotificationRead(n.id);
                      }
                      if (n.link && n.link !== '/notifications') {
                        navigate(n.link);
                      }
                    }}
                    className="flex items-start gap-3.5 text-left min-w-0 flex-1"
                  >
                    <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#141C31] flex items-center justify-center shrink-0 mt-0.5">
                      {renderIcon(n.type)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {n.title}
                        </p>
                        {!n.read && (
                          <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                            · Unread
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {n.body}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 font-mono-num">
                        {formatShortTime(n.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        title="Mark as read"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-500/10"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteNotification(n.id)}
                      title="Delete notification"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
