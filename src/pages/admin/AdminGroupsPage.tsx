import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Edit3, Plus, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { Avatar } from '../../components/Avatar';
import { BRAND_ASSETS } from '../../constants/assets';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { db } from '../../lib/firebase';
import {
  addMemberToGroup,
  adminDeleteGroup,
  createGroup,
  logAdminAction,
  removeMemberFromGroup,
  updateGroupDetails,
} from '../../services/chatService';
import type { Group, UserProfile } from '../../types/chat';

export function AdminGroupsPage() {
  const { firebaseUser, profile, hasFirestoreAdminRole } = useAuth();
  const { showToast } = useToast();

  const [groups, setGroups] = useState<Group[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({});

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', allowMemberInvites: true });

  const [editGroup, setEditGroup] = useState<Group | null>(null);
  const [editForm, setEditForm] = useState({ name: '', description: '', allowMemberInvites: false });
  const [manageGroup, setManageGroup] = useState<Group | null>(null);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const groupsQ = hasFirestoreAdminRole
      ? query(collection(db, 'groups'), limit(100))
      : query(collection(db, 'groups'), where('memberIds', 'array-contains', firebaseUser.uid), limit(100));

    const unsubG = onSnapshot(
      groupsQ,
      (snap) => setGroups(snap.docs.map((d) => d.data() as Group)),
      () => {},
    );

    const profilesQ = hasFirestoreAdminRole
      ? query(collection(db, 'profiles'), limit(150))
      : query(collection(db, 'profiles'), where('status', '==', 'active'), limit(150));

    const unsubP = onSnapshot(
      profilesQ,
      (snap) => {
        const next: Record<string, UserProfile> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as UserProfile;
        });
        setProfilesMap(next);
      },
      () => {},
    );

    return () => {
      unsubG();
      unsubP();
    };
  }, [firebaseUser?.uid, hasFirestoreAdminRole]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !firebaseUser) return;
    try {
      const res = await createGroup({
        creator: profile,
        name: createForm.name,
        description: createForm.description,
        memberIds: [],
        allowMemberInvites: createForm.allowMemberInvites,
      });
      await logAdminAction({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        action: 'admin_create_group',
        targetType: 'group',
        targetId: res.groupId,
        details: `Created group "${createForm.name}"`,
      });
      showToast('Group created', 'success');
      setCreateOpen(false);
      setCreateForm({ name: '', description: '', allowMemberInvites: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create group', 'error');
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGroup || !firebaseUser) return;
    try {
      await updateGroupDetails(editGroup, editForm);
      await logAdminAction({
        adminId: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        action: 'admin_edit_group',
        targetType: 'group',
        targetId: editGroup.id,
        details: `Edited group "${editForm.name}"`,
      });
      showToast('Group updated', 'success');
      setEditGroup(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const liveManagedGroup = manageGroup ? groups.find((g) => g.id === manageGroup.id) || manageGroup : null;
  const allUsers = Object.values(profilesMap);

  return (
    <AdminShell title="Group Management" subtitle="Create, edit, moderate members, or delete groups">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            <span className="font-mono-num font-semibold text-slate-900 dark:text-white">{groups.length}</span> total groups
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Group
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.length === 0 ? (
            <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-10 text-center text-xs text-slate-500">
              No groups created yet.
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3">
                    <Avatar name={g.name} src={g.photoURL || BRAND_ASSETS.defaultGroupCover} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{g.name}</h3>
                      <p className="text-xs text-slate-500 font-mono-num">{g.memberCount} members</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {g.description || 'No description'}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setManageGroup(g)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#141C31] text-xs font-medium hover:bg-purple-600 hover:text-white transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Members
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditGroup(g);
                        setEditForm({
                          name: g.name,
                          description: g.description,
                          allowMemberInvites: g.allowMemberInvites,
                        });
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10"
                      title="Edit group"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!firebaseUser) return;
                        await adminDeleteGroup({
                          adminId: firebaseUser.uid,
                          adminEmail: firebaseUser.email || '',
                          group: g,
                        });
                        showToast(`Deleted "${g.name}"`, 'info');
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-500/10"
                      title="Delete group"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Create Group Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setCreateOpen(false)}>
          <form onSubmit={handleCreate} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Create Group</h2>
              <button type="button" onClick={() => setCreateOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Group Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={createForm.name}
                onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={createForm.description}
                onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={createForm.allowMemberInvites}
                onChange={(e) => setCreateForm((p) => ({ ...p, allowMemberInvites: e.target.checked }))}
              />
              Allow members to invite others
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold">Create</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Group Modal */}
      {editGroup && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setEditGroup(null)}>
          <form onSubmit={handleUpdate} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Edit Group</h2>
              <button type="button" onClick={() => setEditGroup(null)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Group Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={editForm.name}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={editForm.description}
                onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={editForm.allowMemberInvites}
                onChange={(e) => setEditForm((p) => ({ ...p, allowMemberInvites: e.target.checked }))}
              />
              Allow member invites
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditGroup(null)} className="px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Group Members Modal */}
      {liveManagedGroup && profile && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setManageGroup(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 max-h-[85vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Members of {liveManagedGroup.name}</h2>
              <button type="button" onClick={() => setManageGroup(null)}><X className="w-4 h-4" /></button>
            </div>

            <div>
              <p className="text-xs font-semibold mb-2">Current Members ({liveManagedGroup.memberIds.length})</p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {liveManagedGroup.memberIds.map((uid) => {
                  const u = profilesMap[uid];
                  return (
                    <div key={uid} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u?.fullName || uid} src={u?.photoURL} size="xs" />
                        <span className="text-xs font-medium">{u?.fullName || uid}</span>
                      </div>
                      {liveManagedGroup.memberIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeMemberFromGroup(liveManagedGroup, uid)}
                          className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg"
                          title="Remove from group"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold mb-2">Add Users</p>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {allUsers
                  .filter((u) => !liveManagedGroup.memberIds.includes(u.uid))
                  .map((u) => (
                    <div key={u.uid} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.fullName} src={u.photoURL} size="xs" />
                        <span className="text-xs font-medium">{u.fullName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => addMemberToGroup(liveManagedGroup, u.uid, profile)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
