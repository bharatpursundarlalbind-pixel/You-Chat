import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Ban,
  Check,
  CheckCircle2,
  Contact,
  Copy,
  Edit3,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminShell } from '../../components/AdminShell';
import { Avatar } from '../../components/Avatar';
import { PhoneContactsPanel } from '../../components/PhoneContactsPanel';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { db } from '../../lib/firebase';
import {
  adminCreateUserRecord,
  adminDeleteUserRecord,
  adminEditUserProfile,
  adminUpdateUserStatus,
  createInvitation,
  getOrCreateDirectConversation,
  logAdminAction,
  revokeInvitation,
} from '../../services/chatService';
import type { AccountStatus, Invitation, ProfilePrivate, UserProfile } from '../../types/chat';

export function AdminUsersPage() {
  const { firebaseUser, profile, hasFirestoreAdminRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [sectionTab, setSectionTab] = useState<'contacts' | 'directory'>('contacts');
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [privateMap, setPrivateMap] = useState<Record<string, ProfilePrivate>>({});
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', username: '', bio: '', status: 'active' as AccountStatus });

  const [addOpen, setAddOpen] = useState(false);
  const [addTab, setAddTab] = useState<'invite' | 'directory'>('invite');
  const [addForm, setAddForm] = useState({ fullName: '', username: '', email: '', bio: '' });
  const [inviteNote, setInviteNote] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState<number>(10);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState<Invitation | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const profilesQuery = hasFirestoreAdminRole
      ? query(collection(db, 'profiles'), limit(150))
      : query(collection(db, 'profiles'), where('status', '==', 'active'), limit(150));

    const unsubProfiles = onSnapshot(
      profilesQuery,
      (snap) => setProfiles(snap.docs.map((d) => d.data() as UserProfile)),
      () => {},
    );

    const unsubPrivate = hasFirestoreAdminRole
      ? onSnapshot(
          query(collection(db, 'profilePrivate'), limit(150)),
          (snap) => {
            const map: Record<string, ProfilePrivate> = {};
            snap.docs.forEach((d) => {
              map[d.id] = d.data() as ProfilePrivate;
            });
            setPrivateMap(map);
          },
          () => {},
        )
      : () => {};

    const invitesQuery = hasFirestoreAdminRole
      ? query(collection(db, 'invitations'), limit(80))
      : query(collection(db, 'invitations'), where('inviterUid', '==', firebaseUser.uid), limit(50));

    const unsubInvites = onSnapshot(
      invitesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Invitation)
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
            return tb - ta;
          });
        setInvitations(list);
      },
      () => {},
    );

    return () => {
      unsubProfiles();
      unsubPrivate();
      unsubInvites();
    };
  }, [firebaseUser?.uid, hasFirestoreAdminRole]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      const email = privateMap[u.uid]?.email || '';
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q)
      );
    });
  }, [profiles, privateMap, search, statusFilter]);

  const openEdit = (u: UserProfile) => {
    setEditingUser(u);
    setEditForm({
      fullName: u.fullName,
      username: u.username,
      bio: u.bio || '',
      status: u.status,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !editingUser) return;
    try {
      await adminEditUserProfile({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        targetUid: editingUser.uid,
        ...editForm,
      });
      showToast('User profile updated', 'success');
      setEditingUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update user', 'error');
    }
  };

  const getInviteUrl = (inviteId: string) => `${window.location.origin}/invite/${inviteId}`;

  const handleCopyInvite = async (inviteId: string) => {
    try {
      await navigator.clipboard.writeText(getInviteUrl(inviteId));
      setCopiedId(inviteId);
      showToast('Invitation link copied', 'success');
      setTimeout(() => {
        setCopiedId((curr) => (curr === inviteId ? null : curr));
      }, 2000);
    } catch {
      showToast('Could not copy link automatically', 'error');
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setCreatingInvite(true);
    try {
      const inviterName =
        profile?.fullName ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Administrator';
      const created = await createInvitation({
        inviterUid: firebaseUser.uid,
        inviterName,
        note: inviteNote,
        maxUses: inviteMaxUses,
      });
      if (hasFirestoreAdminRole) {
        await logAdminAction({
          adminId: firebaseUser.uid,
          adminEmail: firebaseUser.email || '',
          action: 'create_invitation',
          targetType: 'invitation',
          targetId: created.id,
          details: `Created invite link (maxUses=${inviteMaxUses})`,
        });
      }
      setGeneratedInvite(created);
      setInviteNote('');
      showToast('Invitation link created', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create invitation link', 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!firebaseUser) return;
    try {
      await revokeInvitation(inviteId);
      if (hasFirestoreAdminRole) {
        await logAdminAction({
          adminId: firebaseUser.uid,
          adminEmail: firebaseUser.email || '',
          action: 'revoke_invitation',
          targetType: 'invitation',
          targetId: inviteId,
          details: 'Revoked invitation link',
        });
      }
      showToast('Invitation revoked', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to revoke invitation', 'error');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    try {
      await adminCreateUserRecord({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        ...addForm,
      });
      showToast('User directory record created', 'success');
      setAddOpen(false);
      setAddForm({ fullName: '', username: '', email: '', bio: '' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create user', 'error');
    }
  };

  return (
    <AdminShell title="Add Member & Manage Users" subtitle="Add members by mobile number or shareable invite link">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Section Tabs + Quick Invite Link Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSectionTab('contacts')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                sectionTab === 'contacts'
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Contact className="w-4 h-4" />
              Add Member (Number)
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('directory')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                sectionTab === 'directory'
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Members &amp; Invite Links
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setAddTab('invite');
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Link2 className="w-4 h-4" />
            Add Member by Link
          </button>
        </div>

        {sectionTab === 'contacts' ? (
          <PhoneContactsPanel accent="purple" />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, @username, or email..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-sm"
                  />
                </div>

                {hasFirestoreAdminRole && (
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800">
                    {(['all', 'active', 'blocked', 'suspended'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                          statusFilter === st
                            ? 'bg-purple-600 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAddTab('invite');
                    setAddOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-xs font-semibold shrink-0"
                >
                  <Link2 className="w-4 h-4" />
                  Invite Link
                </button>
                {hasFirestoreAdminRole && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddTab('directory');
                      setAddOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Add User
                  </button>
                )}
              </div>
            </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Presence</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const email = privateMap[u.uid]?.email || '—';
                  const isSelf = u.uid === firebaseUser?.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.fullName} src={u.photoURL} size="sm" />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white text-xs">
                              {u.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500">@{u.username}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{email}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {u.online ? 'Online' : 'Offline'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium capitalize">
                        <span
                          className={
                            u.status === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : u.status === 'blocked'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!firebaseUser) return;
                                try {
                                  const convId = await getOrCreateDirectConversation(firebaseUser.uid, u.uid);
                                  navigate(`/chat/${convId}`);
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Unable to start chat', 'error');
                                }
                              }}
                              title="Message user"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          )}

                          {hasFirestoreAdminRole && (
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              title="Edit user"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}

                          {!isSelf && hasFirestoreAdminRole && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!firebaseUser) return;
                                  const nextStatus: AccountStatus = u.status === 'active' ? 'blocked' : 'active';
                                  await adminUpdateUserStatus({
                                    adminId: firebaseUser.uid,
                                    adminEmail: firebaseUser.email || '',
                                    targetUid: u.uid,
                                    status: nextStatus,
                                  });
                                  showToast(`User ${nextStatus}`, 'info');
                                }}
                                title={u.status === 'active' ? 'Block user' : 'Unblock user'}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-500/10"
                              >
                                {u.status === 'active' ? (
                                  <Ban className="w-4 h-4" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!firebaseUser) return;
                                  await adminDeleteUserRecord({
                                    adminId: firebaseUser.uid,
                                    adminEmail: firebaseUser.email || '',
                                    targetUid: u.uid,
                                  });
                                  showToast('Account record deleted', 'info');
                                }}
                                title="Delete user account"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-500/10"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Shareable Invitation Links Section */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Invitation Links
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shareable onboarding links that connect new users directly after sign-up.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAddTab('invite');
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Generate Link
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Invite Link / Note</th>
                  <th className="py-3 px-4">Created By</th>
                  <th className="py-3 px-4">Uses</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {invitations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                      No invitation links created yet.
                    </td>
                  </tr>
                ) : (
                  invitations.map((inv) => {
                    const isAvailable = inv.status === 'pending' && inv.usesCount < inv.maxUses;
                    const displayStatus =
                      inv.status === 'pending' && inv.usesCount >= inv.maxUses
                        ? 'accepted'
                        : inv.status;
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-xs">
                            {inv.note || 'General Invitation'}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 truncate max-w-xs">
                            /invite/{inv.id}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {inv.inviterName}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                          {inv.usesCount} / {inv.maxUses}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium capitalize">
                          <span
                            className={
                              displayStatus === 'pending'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : displayStatus === 'revoked'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-blue-600 dark:text-blue-400'
                            }
                          >
                            {displayStatus === 'pending' ? 'active' : displayStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyInvite(inv.id)}
                              title="Copy invitation link"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10"
                            >
                              {copiedId === inv.id ? (
                                <Check className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                            {isAvailable && (
                              <button
                                type="button"
                                onClick={() => handleRevokeInvite(inv.id)}
                                title="Revoke invitation"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-500/10"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setEditingUser(null)}>
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Edit User</h2>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Username</label>
              <input
                type="text"
                required
                value={editForm.username}
                onChange={(e) => setEditForm((p) => ({ ...p, username: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bio</label>
              <textarea
                rows={2}
                value={editForm.bio}
                onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Account Status</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value as AccountStatus }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              >
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 text-xs font-medium">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Invite User Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAddOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {addTab === 'invite' ? 'Generate Invitation Link' : 'Add User Directory Entry'}
              </h2>
              <button type="button" onClick={() => setAddOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setAddTab('invite')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  addTab === 'invite'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                Invite Link
              </button>
              <button
                type="button"
                onClick={() => setAddTab('directory')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  addTab === 'directory'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Directory Profile
              </button>
            </div>

            {addTab === 'invite' ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Send this link to any new user so they can register and join YOU CHAT immediately.
                </p>
                <form onSubmit={handleCreateInvite} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Invitation Note (Optional)</label>
                    <input
                      type="text"
                      maxLength={160}
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      placeholder="e.g. Welcome to YOU CHAT team"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Usage Limit</label>
                    <select
                      value={inviteMaxUses}
                      onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                    >
                      <option value={1}>1 user</option>
                      <option value={5}>5 users</option>
                      <option value={10}>10 users</option>
                      <option value={25}>25 users</option>
                      <option value={100}>100 users</option>
                    </select>
                  </div>

                  {generatedInvite && (
                    <div className="p-3 rounded-xl border border-purple-500/30 bg-purple-500/10 space-y-2">
                      <p className="text-xs font-semibold text-purple-600 dark:text-purple-300">
                        Invitation Link Ready
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={getInviteUrl(generatedInvite.id)}
                          onClick={(e) => (e.target as HTMLInputElement).select()}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A0F1C] border border-slate-200 dark:border-slate-700 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(generatedInvite.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
                        >
                          {copiedId === generatedInvite.id ? (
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

                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs font-medium">
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={creatingInvite}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      {creatingInvite ? 'Generating...' : 'Generate Invite Link'}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <form onSubmit={handleAddUser} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={addForm.fullName}
                    onChange={(e) => setAddForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={addForm.username}
                    onChange={(e) => setAddForm((p) => ({ ...p, username: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={addForm.email}
                    onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Bio</label>
                  <input
                    type="text"
                    value={addForm.bio}
                    onChange={(e) => setAddForm((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs font-medium">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold">
                    Create User
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
