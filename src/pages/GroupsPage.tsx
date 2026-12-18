import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Camera, Check, MessageSquare, Plus, Users, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { BRAND_ASSETS } from '../constants/assets';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressAvatarImage } from '../lib/media';
import { createGroup } from '../services/chatService';
import type { Group, UserProfile } from '../types/chat';

export function GroupsPage() {
  const { authReady, firebaseUser, profile, isAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const uid = firebaseUser?.uid;

  const [groups, setGroups] = useState<Group[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [allowMemberInvites, setAllowMemberInvites] = useState(false);
  const [creating, setCreating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubGroups = onSnapshot(
      query(collection(db, 'groups'), where('memberIds', 'array-contains', uid), limit(50)),
      (snap) => setGroups(snap.docs.map((d) => d.data() as Group)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'groups'),
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('status', '==', 'active'), limit(100)),
      (snap) =>
        setProfiles(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((p) => p.uid !== uid),
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles'),
    );

    return () => {
      unsubGroups();
      unsubProfiles();
    };
  }, [authReady, uid]);

  const handleGroupPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file, 320);
      setPhotoURL(compressed);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process image', 'error');
    }
  };

  const toggleMember = (memberUid: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberUid) ? prev.filter((id) => id !== memberUid) : [...prev, memberUid],
    );
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setCreating(true);
    try {
      const res = await createGroup({
        creator: profile,
        name,
        description,
        photoURL: photoURL || undefined,
        memberIds: selectedIds,
        allowMemberInvites,
      });
      showToast(`Created group "${name.trim()}"`, 'success');
      setCreateOpen(false);
      setName('');
      setDescription('');
      setPhotoURL('');
      setSelectedIds([]);
      navigate(`/chat/${res.conversationId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create group', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#070B14] p-6 sm:p-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Group Channels
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {isAdmin
                  ? 'Create permissioned group chats and add members.'
                  : 'Chat and share photos in groups you belong to.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Group
              </button>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-10 text-center">
              <Users className="w-10 h-10 text-blue-600 dark:text-blue-400 mx-auto" />
              <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                No groups yet
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {isAdmin
                  ? 'Start a group channel with custom name, description, avatar, and member permissions.'
                  : 'Groups created by an administrator will appear here so you can chat and send photos.'}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Create First Group
                </button>
              )}
            </div>
          ) : (
            <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3.5">
                      <Avatar
                        name={g.name}
                        src={g.photoURL || BRAND_ASSETS.defaultGroupCover}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                          {g.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {g.description || 'No description provided.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/chat/${g.conversationId}`)}
                    className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#141C31] hover:bg-blue-600 hover:text-white text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Open Group Chat
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Group Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateGroup}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Create New Group
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar
                  name={name || 'Group'}
                  src={photoURL || BRAND_ASSETS.defaultGroupCover}
                  size="lg"
                />
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleGroupPhoto}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Group Photo
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Group Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Product Engineering"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Group Description
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this group about?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowMemberInvites}
                  onChange={(e) => setAllowMemberInvites(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-600"
                />
                Allow non-admin members to add new members
              </label>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Add Members ({selectedIds.length} selected)
                </p>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70">
                  {profiles.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      No other active users yet. You can add members later.
                    </p>
                  ) : (
                    profiles.map((u) => {
                      const picked = selectedIds.includes(u.uid);
                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => toggleMember(u.uid)}
                          className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar name={u.fullName} src={u.photoURL} size="xs" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {u.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">@{u.username}</p>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              picked
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {picked && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {creating ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
