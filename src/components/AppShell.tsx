import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bell,
  Check,
  Contact,
  Copy,
  Link2,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  Sun,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { db } from '../lib/firebase';
import {
  createInvitation,
  getOrCreateDirectConversation,
  revokeInvitation,
} from '../services/chatService';
import type { Conversation, ConversationMember, Invitation, UserProfile } from '../types/chat';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  conversations?: Conversation[];
  memberStates?: Record<string, ConversationMember>;
  profilesMap?: Record<string, UserProfile>;
  unreadNotificationsCount?: number;
  activeConversationId?: string;
  showChatListSidebar?: boolean;
  children: React.ReactNode;
}

export function formatShortTime(ts: unknown): string {
  if (!ts) return '';
  const date =
    typeof (ts as { toDate?: () => Date }).toDate === 'function'
      ? (ts as { toDate: () => Date }).toDate()
      : ts instanceof Date
        ? ts
        : null;
  if (!date) return '';
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function AppShell({
  conversations = [],
  memberStates = {},
  profilesMap = {},
  unreadNotificationsCount = 0,
  activeConversationId,
  showChatListSidebar = false,
  children,
}: AppShellProps) {
  const { profile, isAdmin, siteSettings, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatTab, setNewChatTab] = useState<'people' | 'invite'>('people');
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [startingUid, setStartingUid] = useState<string | null>(null);

  const [inviteNote, setInviteNote] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState<number>(10);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestInvite, setLatestInvite] = useState<Invitation | null>(null);
  const [myInvitations, setMyInvitations] = useState<Invitation[]>([]);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  useEffect(() => {
    if (!newChatOpen || newChatTab !== 'invite' || !profile?.uid) return;
    const q = query(
      collection(db, 'invitations'),
      where('inviterUid', '==', profile.uid),
      limit(20),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Invitation)
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            return tb - ta;
          });
        setMyInvitations(list);
      },
      () => {},
    );
  }, [newChatOpen, newChatTab, profile?.uid]);

  const allProfiles = useMemo(
    () =>
      Object.values(profilesMap).filter(
        (p) => p.uid !== profile?.uid && p.status === 'active',
      ),
    [profilesMap, profile?.uid],
  );

  const onlineUsers = useMemo(
    () => allProfiles.filter((p) => p.online && p.showOnlineStatus),
    [allProfiles],
  );

  const filteredModalUsers = useMemo(() => {
    const q = userSearchTerm.trim().toLowerCase();
    if (!q) return allProfiles;
    return allProfiles.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q),
    );
  }, [allProfiles, userSearchTerm]);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (!q) return true;
      if (conv.type === 'group') {
        return (conv.title || '').toLowerCase().includes(q);
      }
      const otherUid = conv.memberIds.find((id) => id !== profile?.uid) || '';
      const other = profilesMap[otherUid];
      return (
        (other?.fullName || '').toLowerCase().includes(q) ||
        (other?.username || '').toLowerCase().includes(q) ||
        (conv.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, searchTerm, profile?.uid, profilesMap]);

  const openModal = (tab: 'people' | 'invite') => {
    setNewChatTab(tab);
    setNewChatOpen(true);
  };

  const getInviteUrl = (inviteId: string) => `${window.location.origin}/invite/${inviteId}`;

  const handleCopyInvite = async (inviteId: string) => {
    try {
      await navigator.clipboard.writeText(getInviteUrl(inviteId));
      setCopiedInviteId(inviteId);
      showToast('Invitation link copied to clipboard', 'success');
      setTimeout(() => {
        setCopiedInviteId((curr) => (curr === inviteId ? null : curr));
      }, 2000);
    } catch {
      showToast('Copy failed. Please select and copy the link manually.', 'error');
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setCreatingInvite(true);
    try {
      const created = await createInvitation({
        inviterUid: profile.uid,
        inviterName: profile.fullName,
        note: inviteNote,
        maxUses: inviteMaxUses,
      });
      setLatestInvite(created);
      setInviteNote('');
      showToast('Invitation link generated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate invitation link', 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await revokeInvitation(inviteId);
      if (latestInvite?.id === inviteId) {
        setLatestInvite(null);
      }
      showToast('Invitation link revoked', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke link', 'error');
    }
  };

  const handleStartDirectChat = async (targetUid: string) => {
    if (!profile) return;
    setStartingUid(targetUid);
    try {
      const convId = await getOrCreateDirectConversation(profile.uid, targetUid);
      setNewChatOpen(false);
      navigate(`/chat/${convId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start chat', 'error');
    } finally {
      setStartingUid(null);
    }
  };

  const navItems = [
    { to: '/dashboard', label: 'Chats', icon: MessageSquare, badge: 0 },
    { to: '/groups', label: 'Groups', icon: Users, badge: 0 },
    { to: '/notifications', label: 'Alerts', icon: Bell, badge: unreadNotificationsCount },
    { to: '/profile', label: 'Profile', icon: UserIcon, badge: 0 },
    { to: '/settings', label: 'Settings', icon: Settings, badge: 0 },
  ];

  const hideSidebarOnMobile = Boolean(activeConversationId);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {siteSettings.announcementBanner && (
        <div className="bg-blue-600 text-white text-xs font-medium px-4 py-1.5 text-center shrink-0">
          {siteSettings.announcementBanner}
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden md:flex w-[76px] lg:w-60 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F1C]">
          <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
            <Link to="/dashboard" className="hidden lg:inline-flex">
              <BrandMark size="sm" />
            </Link>
            <Link to="/dashboard" className="lg:hidden mx-auto">
              <BrandMark size="sm" showText={false} />
            </Link>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
                  <span className="hidden lg:inline flex-1">{item.label}</span>
                  {item.badge > 0 && (
                    <span className="hidden lg:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-purple-600 text-white text-[11px] font-semibold font-mono-num">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}

            {isAdmin && (
              <>
                <NavLink
                  to="/contacts"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-purple-600 text-white'
                        : 'text-purple-600 dark:text-purple-400 hover:bg-purple-500/10'
                    }`
                  }
                >
                  <Contact className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
                  <span className="hidden lg:inline">Add Member (Number)</span>
                </NavLink>

                <button
                  type="button"
                  onClick={() => openModal('invite')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
                  <span className="hidden lg:inline">Add Member (Link)</span>
                </button>

                <NavLink
                  to="/admin/dashboard"
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 transition-colors whitespace-nowrap"
                >
                  <Shield className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
                  <span className="hidden lg:inline">Admin Panel</span>
                </NavLink>
              </>
            )}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
            {!isAdmin && (
              <Link
                to="/admin/login"
                title="Admin Login (Add Users & Contacts)"
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 transition-colors"
              >
                <Shield className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
                <span className="hidden lg:inline">Admin Login</span>
              </Link>
            )}

            <PWAInstallButton variant="rail" label="Install App" />

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
              ) : (
                <Moon className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
              )}
              <span className="hidden lg:inline">
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </span>
            </button>

            {profile && (
              <Link
                to="/profile"
                className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <Avatar
                  name={profile.fullName}
                  src={profile.photoURL}
                  size="sm"
                  online={profile.online && profile.showOnlineStatus}
                  showPresence
                />
                <div className="hidden lg:block min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {profile.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    @{profile.username}
                  </p>
                </div>
              </Link>
            )}

            <button
              type="button"
              onClick={() => logout()}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0 mx-auto lg:mx-0" />
              <span className="hidden lg:inline">Logout</span>
            </button>
          </div>
        </aside>

        {/* Conversations Sidebar (for /dashboard and /chat/:id) */}
        {showChatListSidebar && (
          <section
            className={`${
              hideSidebarOnMobile ? 'hidden md:flex' : 'flex'
            } w-full md:w-80 lg:w-84 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1322]`}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
              <div className="flex items-center gap-2.5 md:hidden">
                <BrandMark size="sm" />
              </div>
              <h2 className="hidden md:block text-base font-semibold text-slate-900 dark:text-white">
                Messages
              </h2>
              <div className="flex items-center gap-1.5">
                <div className="md:hidden">
                  <PWAInstallButton variant="subtle" label="Install" />
                </div>
                {isAdmin ? (
                  <Link
                    to="/admin/users"
                    title="Add Member by Number or Link"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-300 hover:bg-purple-500/20 text-xs font-semibold transition-colors shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Add Member</span>
                  </Link>
                ) : (
                  <Link
                    to="/admin/login"
                    title="Admin Login"
                    className="inline-flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 transition-colors shrink-0"
                  >
                    <Shield className="w-3.5 h-3.5" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => openModal('people')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Chat
                </button>
              </div>
            </div>

            {/* Search */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800/70">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search conversations or users..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-[#141C31] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Online Users Strip */}
            {onlineUsers.length > 0 && (
              <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800/70">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Online Now ({onlineUsers.length})
                </p>
                <div className="flex items-center gap-3 overflow-x-auto pb-1">
                  {onlineUsers.slice(0, 12).map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => handleStartDirectChat(u.uid)}
                      className="flex flex-col items-center gap-1 w-12 shrink-0 group"
                    >
                      <Avatar
                        name={u.fullName}
                        src={u.photoURL}
                        size="sm"
                        online
                        showPresence
                      />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate w-full text-center group-hover:text-blue-500">
                        {u.fullName.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Conversations */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredConversations.length === 0 ? (
                <div className="p-5 space-y-5">
                  <div className="text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No conversations yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {isAdmin
                        ? 'Tap anyone below to message, or use Admin Tools to add contacts & invite links.'
                        : 'Tap anyone below to send a message or photo right away.'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => openModal('people')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Browse All Users
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openModal('invite')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-purple-500/40 text-purple-600 dark:text-purple-300 hover:bg-purple-500/10 text-xs font-semibold"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Admin Invite Link
                        </button>
                      )}
                    </div>
                  </div>

                  {allProfiles.length > 0 && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        People on YOU CHAT ({allProfiles.length})
                      </p>
                      <div className="space-y-1.5">
                        {allProfiles.slice(0, 12).map((u) => (
                          <button
                            key={u.uid}
                            type="button"
                            disabled={startingUid === u.uid}
                            onClick={() => handleStartDirectChat(u.uid)}
                            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center gap-2.5 text-left transition-colors"
                          >
                            <Avatar
                              name={u.fullName}
                              src={u.photoURL}
                              size="sm"
                              online={u.online && u.showOnlineStatus}
                              showPresence
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {u.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                @{u.username}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 text-[11px] font-semibold shrink-0">
                              {startingUid === u.uid ? 'Opening...' : 'Message'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const myMember = memberStates[conv.id];
                  const unread = myMember?.unreadCount || 0;
                  const otherUid =
                    conv.type === 'direct'
                      ? conv.memberIds.find((id) => id !== profile?.uid) || ''
                      : '';
                  const partner = otherUid ? profilesMap[otherUid] : undefined;
                  const title =
                    conv.type === 'group'
                      ? conv.title || 'Group Chat'
                      : partner?.fullName || 'Direct Message';
                  const avatarSrc =
                    conv.type === 'group' ? conv.photoURL : partner?.photoURL;
                  const isOnline =
                    conv.type === 'direct' &&
                    Boolean(partner?.online && partner?.showOnlineStatus);

                  return (
                    <Link
                      key={conv.id}
                      to={`/chat/${conv.id}`}
                      className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                        isActive
                          ? 'bg-blue-600/10 dark:bg-blue-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <Avatar
                        name={title}
                        src={avatarSrc}
                        size="md"
                        online={isOnline}
                        showPresence={conv.type === 'direct'}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {title}
                          </p>
                          <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                            {formatShortTime(conv.lastMessageAt || conv.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {conv.lastMessageText || 'No messages yet'}
                          </p>
                          {unread > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold font-mono-num inline-flex items-center justify-center shrink-0">
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {children}
        </main>
      </div>

      {/* Compact Mobile Bottom Nav (<= 15% mobile viewport height) */}
      {!activeConversationId && (
        <nav className="md:hidden h-14 shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A0F1C] flex items-center justify-around px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-medium ${
                    isActive
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-purple-600 text-white text-[10px] font-semibold flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* New Chat & Invite Link Modal */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {newChatTab === 'people' ? 'Start New Conversation' : 'Invite New User'}
              </h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isAdmin && (
              <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewChatTab('people')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    newChatTab === 'people'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  People Directory
                </button>
                <button
                  type="button"
                  onClick={() => setNewChatTab('invite')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    newChatTab === 'invite'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Admin Invite Link
                </button>
              </div>
            )}

            {newChatTab === 'people' || !isAdmin ? (
              <>
                <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearchTerm}
                      onChange={(e) => setUserSearchTerm(e.target.value)}
                      placeholder="Search people by name or @username..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-[#141C31] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredModalUsers.length === 0 ? (
                    <div className="p-6 text-center space-y-3">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isAdmin
                          ? 'No other verified users found yet. Import your mobile phone contacts or generate an invitation link to add users.'
                          : 'No other users available yet. Ask an administrator to add or invite people.'}
                      </p>
                      {isAdmin && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Link
                            to="/contacts"
                            onClick={() => setNewChatOpen(false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Contact className="w-3.5 h-3.5" />
                            Phone Contacts
                          </Link>
                          <button
                            type="button"
                            onClick={() => setNewChatTab('invite')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Create Invite Link
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    filteredModalUsers.map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        disabled={startingUid === u.uid}
                        onClick={() => handleStartDirectChat(u.uid)}
                        className="w-full px-5 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
                      >
                        <Avatar
                          name={u.fullName}
                          src={u.photoURL}
                          size="md"
                          online={u.online && u.showOnlineStatus}
                          showPresence
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {u.fullName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            @{u.username}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0">
                          {startingUid === u.uid ? 'Opening...' : 'Message'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Create a shareable link to invite someone new. When they register or sign in via your link, a direct chat with you opens automatically.
                </p>

                <form onSubmit={handleCreateInvite} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Welcome Note (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      placeholder="e.g. Join me on YOU CHAT!"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141C31] text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Max Uses
                      </label>
                      <select
                        value={inviteMaxUses}
                        onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141C31] text-sm text-slate-900 dark:text-white"
                      >
                        <option value={1}>1 use (Single person)</option>
                        <option value={5}>5 uses</option>
                        <option value={10}>10 uses</option>
                        <option value={25}>25 uses</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingInvite}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {creatingInvite ? 'Generating...' : 'Generate Invite Link'}
                    </button>
                  </div>
                </form>

                {latestInvite && (
                  <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 space-y-2">
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      Share this invitation link
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={getInviteUrl(latestInvite.id)}
                        onClick={(e) => (e.target as HTMLInputElement).select()}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A0F1C] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyInvite(latestInvite.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
                      >
                        {copiedInviteId === latestInvite.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A0F1C] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      All-in-One Links Hub
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Main app, invite, phone contacts &amp; admin login in one link
                    </p>
                  </div>
                  <Link
                    to={latestInvite ? `/links?invite=${encodeURIComponent(latestInvite.id)}` : '/links'}
                    onClick={() => setNewChatOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:opacity-90 text-white text-xs font-semibold shrink-0"
                  >
                    Open /links
                  </Link>
                </div>

                {myInvitations.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Your Recent Links
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-44 overflow-y-auto">
                      {myInvitations.map((inv) => {
                        const isActive = inv.status === 'pending' && inv.usesCount < inv.maxUses;
                        return (
                          <div key={inv.id} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                {inv.note || inv.id}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                                {inv.usesCount}/{inv.maxUses} used &middot;{' '}
                                <span className="capitalize">
                                  {inv.status === 'pending' && inv.usesCount >= inv.maxUses
                                    ? 'accepted'
                                    : inv.status}
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {isActive && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyInvite(inv.id)}
                                    title="Copy invitation link"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10"
                                  >
                                    {copiedInviteId === inv.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeInvite(inv.id)}
                                    title="Revoke link"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-500/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
