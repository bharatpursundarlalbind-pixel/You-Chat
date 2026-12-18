import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_BOOTSTRAP_EMAIL, BLUEPRINT_LIMITS, BRAND_ASSETS } from '../constants/assets';
import {
  buildSmsHref,
  buildWhatsAppHref,
  getCanonicalPhoneKey,
  hashPhoneNumber,
} from '../lib/contacts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { checkRateLimit } from '../lib/rateLimit';
import type {
  AccountStatus,
  AdminRoleType,
  ChatMessage,
  ContactSource,
  Conversation,
  Group,
  Invitation,
  MessageType,
  NotificationType,
  PhoneContact,
  PhoneIndex,
  ProfilePrivate,
  ReportStatus,
  SiteSettings,
  ThemeMode,
  UserProfile,
} from '../types/chat';

export function sanitizeUsername(raw: string, fallbackUid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, BLUEPRINT_LIMITS.usernameMax);
  if (cleaned.length >= BLUEPRINT_LIMITS.usernameMin) {
    return cleaned;
  }
  return `user_${fallbackUid.slice(0, 8)}`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function syncUserProfile(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  fullName?: string;
  username?: string;
  photoURL?: string;
}): Promise<{ profile: UserProfile; privateInfo: ProfilePrivate }> {
  const { uid, email, emailVerified, fullName, username, photoURL } = params;
  const profileRef = doc(db, 'profiles', uid);
  const privateRef = doc(db, 'profilePrivate', uid);

  let existingProfile: UserProfile | null = null;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      existingProfile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
  }

  let existingPrivate: ProfilePrivate | null = null;
  try {
    const pSnap = await getDoc(privateRef);
    if (pSnap.exists()) {
      existingPrivate = pSnap.data() as ProfilePrivate;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `profilePrivate/${uid}`);
  }

  if (!existingProfile) {
    const cleanName = (fullName || email.split('@')[0] || 'Member').trim().slice(0, BLUEPRINT_LIMITS.fullNameMax);
    const cleanUsername = sanitizeUsername(username || email.split('@')[0] || 'member', uid);
    const newProfilePayload: Record<string, unknown> = {
      uid,
      fullName: cleanName,
      username: cleanUsername,
      bio: 'Available on YOU CHAT',
      online: true,
      showOnlineStatus: true,
      status: 'active',
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL && photoURL.length <= 250000) {
      newProfilePayload.photoURL = photoURL;
    }

    try {
      await setDoc(profileRef, newProfilePayload);
      const createdSnap = await getDoc(profileRef);
      existingProfile = createdSnap.data() as UserProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `profiles/${uid}`);
    }
  } else if (existingProfile.status === 'active') {
    try {
      await updateDoc(profileRef, {
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
    }
  }

  if (!existingPrivate) {
    const newPrivate: Record<string, unknown> = {
      uid,
      email: email.slice(0, 120),
      emailVerified,
      notifyMessages: true,
      notifyGroups: true,
      notifyAnnouncements: true,
      theme: 'dark',
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(privateRef, newPrivate);
      const createdPriv = await getDoc(privateRef);
      existingPrivate = createdPriv.data() as ProfilePrivate;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `profilePrivate/${uid}`);
    }
  } else if (existingPrivate.emailVerified !== emailVerified || existingPrivate.email !== email) {
    try {
      await updateDoc(privateRef, {
        email: email.slice(0, 120),
        emailVerified,
        updatedAt: serverTimestamp(),
      });
      existingPrivate = { ...existingPrivate, email, emailVerified };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profilePrivate/${uid}`);
    }
  }

  return {
    profile: existingProfile!,
    privateInfo: existingPrivate!,
  };
}

export async function setPresence(uid: string, online: boolean): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      online,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Presence best-effort on tab unload or blocked account
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    fullName?: string;
    username?: string;
    bio?: string;
    photoURL?: string;
    showOnlineStatus?: boolean;
  },
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) {
    const trimmed = updates.fullName.trim();
    if (!trimmed) throw new Error('Full name is required.');
    payload.fullName = trimmed.slice(0, BLUEPRINT_LIMITS.fullNameMax);
  }
  if (updates.username !== undefined) {
    const uname = updates.username.trim().toLowerCase();
    if (
      uname.length < BLUEPRINT_LIMITS.usernameMin ||
      uname.length > BLUEPRINT_LIMITS.usernameMax ||
      !BLUEPRINT_LIMITS.usernamePattern.test(uname)
    ) {
      throw new Error('Username must be 2-32 characters (letters, numbers, _, ., -).');
    }
    payload.username = uname;
  }
  if (updates.bio !== undefined) {
    payload.bio = updates.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax);
  }
  if (updates.photoURL !== undefined) {
    payload.photoURL = updates.photoURL.slice(0, 250000);
  }
  if (updates.showOnlineStatus !== undefined) {
    payload.showOnlineStatus = updates.showOnlineStatus;
  }

  try {
    await updateDoc(doc(db, 'profiles', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function updatePrivateSettings(
  uid: string,
  updates: Partial<Pick<ProfilePrivate, 'notifyMessages' | 'notifyGroups' | 'notifyAnnouncements' | 'theme'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'profilePrivate', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profilePrivate/${uid}`);
  }
}

export async function getOrCreateDirectConversation(currentUid: string, targetUid: string): Promise<string> {
  if (currentUid === targetUid) {
    throw new Error('Cannot start a direct chat with yourself.');
  }
  if (!checkRateLimit(`conv:${currentUid}`, 15, 60_000)) {
    throw new Error('Please wait a moment before starting another conversation.');
  }

  try {
    const existingQ = query(
      collection(db, 'conversations'),
      where('memberIds', 'array-contains', currentUid),
      limit(100),
    );
    const snap = await getDocs(existingQ);
    for (const d of snap.docs) {
      const conv = d.data() as Conversation;
      if (conv.type === 'direct' && conv.memberIds.includes(targetUid) && conv.memberIds.length === 2) {
        return d.id;
      }
    }

    const sortedIds = [currentUid, targetUid].sort();
    const convId = `dm_${sortedIds[0].slice(0, 24)}_${sortedIds[1].slice(0, 24)}_${Date.now().toString(36)}`;
    const batch = writeBatch(db);
    const convRef = doc(db, 'conversations', convId);

    batch.set(convRef, {
      id: convId,
      type: 'direct',
      memberIds: sortedIds,
      createdBy: currentUid,
      lastMessageText: '',
      lastMessageSenderId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const uid of sortedIds) {
      batch.set(doc(db, 'conversations', convId, 'members', uid), {
        uid,
        conversationId: convId,
        role: uid === currentUid ? 'owner' : 'member',
        unreadCount: 0,
        typing: false,
        joinedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'conversations');
  }
}

export async function sendMessage(params: {
  conversation: Conversation;
  senderProfile: UserProfile;
  text: string;
  messageType?: MessageType;
  attachment?: {
    attachmentId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
  };
  replyTo?: ChatMessage | null;
}): Promise<string> {
  const { conversation, senderProfile, text, messageType = 'text', attachment, replyTo } = params;
  if (!checkRateLimit(`msg:${senderProfile.uid}`, 45, 60_000)) {
    throw new Error('Sending too quickly. Please pause briefly.');
  }

  const trimmed = text.trim().slice(0, BLUEPRINT_LIMITS.messageMax);
  if (!trimmed && !attachment) {
    throw new Error('Message cannot be empty.');
  }

  const msgId = makeId('msg');
  const convId = conversation.id;
  const previewText = attachment
    ? trimmed
      ? `${trimmed} (${attachment.fileName})`
      : `Shared ${attachment.fileName}`
    : trimmed;

  const msgPayload: Record<string, unknown> = {
    id: msgId,
    conversationId: convId,
    senderId: senderProfile.uid,
    senderName: senderProfile.fullName.slice(0, BLUEPRINT_LIMITS.fullNameMax),
    text: trimmed,
    messageType,
    status: 'sent',
    readBy: [senderProfile.uid],
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (senderProfile.photoURL && senderProfile.photoURL.length <= 250000) {
    msgPayload.senderPhoto = senderProfile.photoURL;
  }
  if (attachment) {
    msgPayload.attachmentId = attachment.attachmentId;
    msgPayload.attachmentName = attachment.fileName.slice(0, 180);
    msgPayload.attachmentMime = attachment.mimeType.slice(0, 100);
    msgPayload.attachmentSize = attachment.fileSize;
  }
  if (replyTo) {
    msgPayload.replyToId = replyTo.id;
    msgPayload.replyToText = (replyTo.text || replyTo.attachmentName || 'Attachment').slice(0, 240);
    msgPayload.replyToSender = replyTo.senderName.slice(0, 80);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', convId, 'messages', msgId), msgPayload);

    batch.update(doc(db, 'conversations', convId), {
      lastMessageText: previewText.slice(0, 240),
      lastMessageSenderId: senderProfile.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const otherMembers = conversation.memberIds.filter((id) => id !== senderProfile.uid);
    for (const memberUid of otherMembers.slice(0, 25)) {
      batch.update(doc(db, 'conversations', convId, 'members', memberUid), {
        unreadCount: increment(1),
      });
    }

    batch.update(doc(db, 'conversations', convId, 'members', senderProfile.uid), {
      typing: false,
      unreadCount: 0,
      lastReadAt: serverTimestamp(),
    });

    // Send notifications to up to 10 recipients
    for (const recipientId of otherMembers.slice(0, 10)) {
      const notifId = makeId('ntf');
      const notifType: NotificationType = conversation.type === 'group' ? 'group_message' : 'message';
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId,
        senderId: senderProfile.uid,
        type: notifType,
        title:
          conversation.type === 'group'
            ? `${senderProfile.fullName} in ${conversation.title || 'Group'}`
            : `New message from ${senderProfile.fullName}`,
        body: previewText.slice(0, 280) || 'Sent an attachment',
        link: `/chat/${convId}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return msgId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function markConversationRead(
  convId: string,
  uid: string,
  unreadMessages: ChatMessage[],
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', convId, 'members', uid), {
      unreadCount: 0,
      lastReadAt: serverTimestamp(),
    });

    let updatedAny = false;
    for (const msg of unreadMessages.slice(0, 20)) {
      if (msg.senderId !== uid && !msg.deleted && !msg.readBy.includes(uid)) {
        const nextReadBy = [...msg.readBy, uid].slice(0, 50);
        batch.update(doc(db, 'conversations', convId, 'messages', msg.id), {
          status: 'read',
          readBy: nextReadBy,
          updatedAt: serverTimestamp(),
        });
        updatedAny = true;
      }
    }
    if (updatedAny || unreadMessages.length >= 0) {
      await batch.commit();
    }
  } catch {
    // Non-fatal read receipt sync
  }
}

export async function setTypingStatus(convId: string, uid: string, typing: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', uid), {
      typing,
      typingAt: serverTimestamp(),
    });
  } catch {
    // Ignore typing errors on disconnect
  }
}

export async function softDeleteMessage(convId: string, msgId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      deleted: true,
      text: 'This message was deleted',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function createGroup(params: {
  creator: UserProfile;
  name: string;
  description: string;
  photoURL?: string;
  memberIds: string[];
  allowMemberInvites?: boolean;
}): Promise<{ groupId: string; conversationId: string }> {
  const { creator, name, description, photoURL, memberIds, allowMemberInvites = false } = params;
  const cleanName = name.trim();
  if (cleanName.length < BLUEPRINT_LIMITS.groupNameMin) {
    throw new Error('Group name must be at least 2 characters.');
  }

  const uniqueMembers = Array.from(new Set([creator.uid, ...memberIds])).slice(
    0,
    BLUEPRINT_LIMITS.maxMembersPerRoom,
  );
  const groupId = makeId('grp');
  const convId = makeId('gconv');
  const groupPhoto = photoURL && photoURL.length <= 250000 ? photoURL : BRAND_ASSETS.defaultGroupCover;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', groupId), {
      id: groupId,
      name: cleanName.slice(0, BLUEPRINT_LIMITS.groupNameMax),
      description: description.trim().slice(0, BLUEPRINT_LIMITS.groupDescriptionMax),
      photoURL: groupPhoto,
      conversationId: convId,
      createdBy: creator.uid,
      memberIds: uniqueMembers,
      memberCount: uniqueMembers.length,
      allowMemberInvites,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'conversations', convId), {
      id: convId,
      type: 'group',
      groupId,
      title: cleanName.slice(0, 100),
      photoURL: groupPhoto,
      memberIds: uniqueMembers,
      createdBy: creator.uid,
      lastMessageText: `${creator.fullName} created the group`,
      lastMessageSenderId: creator.uid,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const uid of uniqueMembers) {
      const isCreator = uid === creator.uid;
      batch.set(doc(db, 'groups', groupId, 'members', uid), {
        uid,
        groupId,
        role: isCreator ? 'owner' : 'member',
        canAddMembers: isCreator || allowMemberInvites,
        canRemoveMembers: isCreator,
        joinedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'conversations', convId, 'members', uid), {
        uid,
        conversationId: convId,
        role: isCreator ? 'owner' : 'member',
        unreadCount: isCreator ? 0 : 1,
        typing: false,
        joinedAt: serverTimestamp(),
      });

      if (!isCreator) {
        const notifId = makeId('ntf');
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientId: uid,
          senderId: creator.uid,
          type: 'group_invite',
          title: `Added to ${cleanName}`,
          body: `${creator.fullName} added you to the group "${cleanName}".`,
          link: `/chat/${convId}`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return { groupId, conversationId: convId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}`);
  }
}

export async function addMemberToGroup(
  group: Group,
  targetUid: string,
  actor: UserProfile,
): Promise<void> {
  if (group.memberIds.includes(targetUid)) return;
  if (group.memberIds.length >= BLUEPRINT_LIMITS.maxMembersPerRoom) {
    throw new Error(`Groups are limited to ${BLUEPRINT_LIMITS.maxMembersPerRoom} members.`);
  }
  const nextMembers = [...group.memberIds, targetUid];
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', group.id), {
      memberIds: nextMembers,
      memberCount: nextMembers.length,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', group.conversationId), {
      memberIds: nextMembers,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'groups', group.id, 'members', targetUid), {
      uid: targetUid,
      groupId: group.id,
      role: 'member',
      canAddMembers: group.allowMemberInvites,
      canRemoveMembers: false,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', group.conversationId, 'members', targetUid), {
      uid: targetUid,
      conversationId: group.conversationId,
      role: 'member',
      unreadCount: 1,
      typing: false,
      joinedAt: serverTimestamp(),
    });
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: targetUid,
      senderId: actor.uid,
      type: 'group_invite',
      title: `Added to ${group.name}`,
      body: `${actor.fullName} added you to "${group.name}".`,
      link: `/chat/${group.conversationId}`,
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function removeMemberFromGroup(group: Group, targetUid: string): Promise<void> {
  const nextMembers = group.memberIds.filter((id) => id !== targetUid);
  if (nextMembers.length === 0) {
    throw new Error('A group must keep at least one member.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', group.id), {
      memberIds: nextMembers,
      memberCount: nextMembers.length,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', group.conversationId), {
      memberIds: nextMembers,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'groups', group.id, 'members', targetUid));
    batch.delete(doc(db, 'conversations', group.conversationId, 'members', targetUid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function updateGroupDetails(
  group: Group,
  updates: { name: string; description: string; photoURL?: string; allowMemberInvites: boolean },
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const groupPayload: Record<string, unknown> = {
      name: updates.name.trim().slice(0, BLUEPRINT_LIMITS.groupNameMax),
      description: updates.description.trim().slice(0, BLUEPRINT_LIMITS.groupDescriptionMax),
      allowMemberInvites: updates.allowMemberInvites,
      updatedAt: serverTimestamp(),
    };
    const convPayload: Record<string, unknown> = {
      title: updates.name.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    };
    if (updates.photoURL) {
      groupPayload.photoURL = updates.photoURL.slice(0, 250000);
      convPayload.photoURL = updates.photoURL.slice(0, 250000);
    }
    batch.update(doc(db, 'groups', group.id), groupPayload);
    batch.update(doc(db, 'conversations', group.conversationId), convPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function updateGroupMemberRole(
  groupId: string,
  targetUid: string,
  updates: { role: 'admin' | 'member'; canAddMembers: boolean; canRemoveMembers: boolean },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'groups', groupId, 'members', targetUid), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/members/${targetUid}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notifIds.slice(0, 50)) {
      batch.update(doc(db, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function submitUserReport(params: {
  reporterId: string;
  reportedUserId: string;
  conversationId?: string;
  messageId?: string;
  messageExcerpt?: string;
  reason: string;
}): Promise<void> {
  if (!checkRateLimit(`rep:${params.reporterId}`, 5, 300_000)) {
    throw new Error('You have submitted several reports recently. Please wait a few minutes.');
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < BLUEPRINT_LIMITS.reportReasonMin) {
    throw new Error('Please describe the reason for your report.');
  }
  const reportId = makeId('rep');
  const payload: Record<string, unknown> = {
    id: reportId,
    reporterId: params.reporterId,
    reportedUserId: params.reportedUserId,
    reason: cleanReason.slice(0, BLUEPRINT_LIMITS.reportReasonMax),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.conversationId) payload.conversationId = params.conversationId;
  if (params.messageId) payload.messageId = params.messageId;
  if (params.messageExcerpt) payload.messageExcerpt = params.messageExcerpt.slice(0, 300);

  try {
    await setDoc(doc(db, 'user_reports', reportId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `user_reports/${reportId}`);
  }
}

// -----------------------------------------------------------------------------
// Admin Service Functions
// -----------------------------------------------------------------------------

export async function logAdminAction(params: {
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
}): Promise<void> {
  const logId = makeId('log');
  const payload: Record<string, unknown> = {
    id: logId,
    adminId: params.adminId,
    adminEmail: params.adminEmail.slice(0, 120),
    action: params.action.slice(0, 100),
    targetType: params.targetType.slice(0, 50),
    createdAt: serverTimestamp(),
  };
  if (params.targetId) payload.targetId = params.targetId.slice(0, 128);
  if (params.details) payload.details = params.details.slice(0, 400);

  try {
    await setDoc(doc(db, 'admin_logs', logId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admin_logs/${logId}`);
  }
}

export async function adminUpdateUserStatus(params: {
  adminId: string;
  adminEmail: string;
  targetUid: string;
  status: AccountStatus;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', params.targetUid), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: params.targetUid,
      senderId: params.adminId,
      type: 'account_update',
      title: `Account status: ${params.status}`,
      body: `An administrator updated your account status to ${params.status}.`,
      link: '/profile',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `user_status_${params.status}`,
      targetType: 'profile',
      targetId: params.targetUid,
      details: `Set account status to ${params.status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${params.targetUid}`);
  }
}

export async function adminEditUserProfile(params: {
  adminId: string;
  adminEmail: string;
  targetUid: string;
  fullName: string;
  username: string;
  bio: string;
  status: AccountStatus;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'profiles', params.targetUid), {
      fullName: params.fullName.trim().slice(0, BLUEPRINT_LIMITS.fullNameMax),
      username: sanitizeUsername(params.username, params.targetUid),
      bio: params.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'edit_user_profile',
      targetType: 'profile',
      targetId: params.targetUid,
      details: `Updated profile for @${params.username}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${params.targetUid}`);
  }
}

export async function adminCreateUserRecord(params: {
  adminId: string;
  adminEmail: string;
  fullName: string;
  username: string;
  email: string;
  bio?: string;
}): Promise<string> {
  const uid = makeId('usr');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', uid), {
      uid,
      fullName: params.fullName.trim().slice(0, BLUEPRINT_LIMITS.fullNameMax),
      username: sanitizeUsername(params.username, uid),
      bio: (params.bio || 'YOU CHAT member').slice(0, BLUEPRINT_LIMITS.bioMax),
      online: false,
      showOnlineStatus: true,
      status: 'active',
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profilePrivate', uid), {
      uid,
      email: params.email.trim().slice(0, 120),
      emailVerified: true,
      notifyMessages: true,
      notifyGroups: true,
      notifyAnnouncements: true,
      theme: 'dark',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'create_user_record',
      targetType: 'profile',
      targetId: uid,
      details: `Provisioned user directory record for ${params.email}`,
    });
    return uid;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `profiles/${uid}`);
  }
}

export async function adminDeleteUserRecord(params: {
  adminId: string;
  adminEmail: string;
  targetUid: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'profiles', params.targetUid));
    batch.delete(doc(db, 'profilePrivate', params.targetUid));
    await batch.commit();
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'delete_user_record',
      targetType: 'profile',
      targetId: params.targetUid,
      details: `Deleted profile record ${params.targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `profiles/${params.targetUid}`);
  }
}

export async function adminDeleteGroup(params: {
  adminId: string;
  adminEmail: string;
  group: Group;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'groups', params.group.id));
    batch.delete(doc(db, 'conversations', params.group.conversationId));
    await batch.commit();
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'delete_group',
      targetType: 'group',
      targetId: params.group.id,
      details: `Deleted group "${params.group.name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groups/${params.group.id}`);
  }
}

export async function adminReviewReport(params: {
  adminId: string;
  adminEmail: string;
  reportId: string;
  status: ReportStatus;
  resolutionNote: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'user_reports', params.reportId), {
      status: params.status,
      reviewedBy: params.adminId,
      resolutionNote: params.resolutionNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `report_${params.status}`,
      targetType: 'user_report',
      targetId: params.reportId,
      details: params.resolutionNote.trim().slice(0, 200) || `Marked report ${params.status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `user_reports/${params.reportId}`);
  }
}

export async function adminSaveSiteSettings(params: {
  adminId: string;
  adminEmail: string;
  settings: Omit<SiteSettings, 'updatedAt'>;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    siteName: params.settings.siteName.trim().slice(0, 60) || 'YOU CHAT',
    tagline: params.settings.tagline.trim().slice(0, 120) || 'Connect. Chat. Share.',
    defaultTheme: params.settings.defaultTheme,
    allowRegistration: params.settings.allowRegistration,
    maintenanceMode: params.settings.maintenanceMode,
    maintenanceMessage: (params.settings.maintenanceMessage || '').trim().slice(0, 300),
    announcementBanner: (params.settings.announcementBanner || '').trim().slice(0, 240),
    updatedAt: serverTimestamp(),
  };
  if (params.settings.logoURL) {
    payload.logoURL = params.settings.logoURL.slice(0, 250000);
  }
  try {
    await setDoc(doc(db, 'site_settings', 'config'), payload, { merge: true });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'update_site_settings',
      targetType: 'site_settings',
      targetId: 'config',
      details: `Updated platform settings (maintenance=${params.settings.maintenanceMode}, reg=${params.settings.allowRegistration})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/config');
  }
}

export async function adminAssignRole(params: {
  adminId: string;
  adminEmail: string;
  targetUid: string;
  targetEmail: string;
  role: AdminRoleType;
  permissions: string[];
}): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', params.targetUid), {
      uid: params.targetUid,
      email: params.targetEmail.trim().slice(0, 120),
      role: params.role,
      permissions: params.permissions.slice(0, 20),
      grantedBy: params.adminId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'grant_admin_role',
      targetType: 'admin',
      targetId: params.targetUid,
      details: `Assigned ${params.role} to ${params.targetEmail}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${params.targetUid}`);
  }
}

export async function adminRevokeRole(params: {
  adminId: string;
  adminEmail: string;
  targetUid: string;
}): Promise<void> {
  if (params.targetUid === params.adminId) {
    throw new Error('You cannot revoke your own administrator access.');
  }
  try {
    await deleteDoc(doc(db, 'admins', params.targetUid));
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'revoke_admin_role',
      targetType: 'admin',
      targetId: params.targetUid,
      details: `Revoked administrator access for ${params.targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${params.targetUid}`);
  }
}

export async function adminBroadcastAnnouncement(params: {
  adminId: string;
  adminEmail: string;
  title: string;
  body: string;
  recipientUids: string[];
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const uid of params.recipientUids.slice(0, 40)) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId: uid,
        senderId: params.adminId,
        type: 'admin_announcement',
        title: params.title.trim().slice(0, 120),
        body: params.body.trim().slice(0, 300),
        link: '/notifications',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAdminAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'broadcast_announcement',
      targetType: 'notifications',
      details: `Sent "${params.title}" to ${Math.min(params.recipientUids.length, 40)} users`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notifications');
  }
}

export async function createInvitation(params: {
  inviterUid: string;
  inviterName: string;
  note?: string;
  maxUses?: number;
}): Promise<Invitation> {
  if (!checkRateLimit(`inv:${params.inviterUid}`, 20, 300_000)) {
    throw new Error('Too many invitations created recently. Please wait a moment.');
  }
  const inviteId = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const maxUses = Math.min(100, Math.max(1, params.maxUses ?? 10));
  const payload: Record<string, unknown> = {
    id: inviteId,
    inviterUid: params.inviterUid,
    inviterName: params.inviterName.trim().slice(0, BLUEPRINT_LIMITS.fullNameMax) || 'Member',
    status: 'pending',
    usesCount: 0,
    maxUses,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.note && params.note.trim()) {
    payload.note = params.note.trim().slice(0, 160);
  }
  try {
    await setDoc(doc(db, 'invitations', inviteId), payload);
    const snap = await getDoc(doc(db, 'invitations', inviteId));
    return snap.data() as Invitation;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invitations/${inviteId}`);
  }
}

export async function getInvitationById(inviteId: string): Promise<Invitation | null> {
  if (!inviteId || !/^[a-zA-Z0-9_\-]+$/.test(inviteId)) return null;
  try {
    const snap = await getDoc(doc(db, 'invitations', inviteId));
    return snap.exists() ? (snap.data() as Invitation) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `invitations/${inviteId}`);
  }
}

export async function acceptInvitationAndConnect(params: {
  inviteId: string;
  newUser: UserProfile;
}): Promise<string | null> {
  const { inviteId, newUser } = params;
  const invite = await getInvitationById(inviteId);
  if (!invite) throw new Error('Invitation link not found.');
  if (invite.inviterUid === newUser.uid) {
    return null;
  }
  if (invite.status !== 'pending' || invite.usesCount >= invite.maxUses) {
    throw new Error('This invitation link has expired or been revoked.');
  }

  const nextUses = invite.usesCount + 1;
  const nextStatus = nextUses >= invite.maxUses ? 'accepted' : 'pending';

  try {
    await updateDoc(doc(db, 'invitations', inviteId), {
      usesCount: nextUses,
      status: nextStatus,
      acceptedBy: newUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invitations/${inviteId}`);
  }

  const convId = await getOrCreateDirectConversation(newUser.uid, invite.inviterUid);

  try {
    const notifId = makeId('ntf');
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: invite.inviterUid,
      senderId: newUser.uid,
      type: 'message',
      title: `${newUser.fullName} joined via your invite`,
      body: `${newUser.fullName} (@${newUser.username}) accepted your YOU CHAT invitation.`,
      link: `/chat/${convId}`,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal notification
  }

  return convId;
}

export async function revokeInvitation(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'invitations', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invitations/${inviteId}`);
  }
}

// -----------------------------------------------------------------------------
// Phone Contacts & Blind Phone Discovery
// -----------------------------------------------------------------------------

export async function saveMyPhoneNumber(params: {
  uid: string;
  fullName: string;
  username: string;
  phone: string;
  previousPhoneHash?: string;
}): Promise<string> {
  const cleanPhone = params.phone.trim().slice(0, 32);
  const canonical = getCanonicalPhoneKey(cleanPhone);
  if (canonical.length < 3) {
    throw new Error('Please enter a valid mobile phone number.');
  }
  const phoneHash = await hashPhoneNumber(cleanPhone);

  try {
    if (params.previousPhoneHash && params.previousPhoneHash !== phoneHash) {
      try {
        await deleteDoc(doc(db, 'phone_index', params.previousPhoneHash));
      } catch {
        // Non-fatal cleanup of old index entry
      }
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'profilePrivate', params.uid), {
      phone: cleanPhone,
      phoneHash,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'phone_index', phoneHash), {
      phoneHash,
      uid: params.uid,
      fullName: params.fullName.trim().slice(0, BLUEPRINT_LIMITS.fullNameMax) || 'Member',
      username: params.username.trim().slice(0, BLUEPRINT_LIMITS.usernameMax) || `user_${params.uid.slice(0, 8)}`,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return phoneHash;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profilePrivate/${params.uid}`);
  }
}

export async function lookupPhoneMatch(phone: string): Promise<PhoneIndex | null> {
  try {
    const canonical = getCanonicalPhoneKey(phone);
    if (canonical.length < 3) return null;
    const phoneHash = await hashPhoneNumber(phone);
    const snap = await getDoc(doc(db, 'phone_index', phoneHash));
    return snap.exists() ? (snap.data() as PhoneIndex) : null;
  } catch {
    return null;
  }
}

export async function addPhoneContact(params: {
  owner: UserProfile;
  name: string;
  phone: string;
  email?: string;
  source: ContactSource;
}): Promise<PhoneContact> {
  const cleanName = params.name.trim().slice(0, BLUEPRINT_LIMITS.fullNameMax);
  const cleanPhone = params.phone.trim().slice(0, 32);
  const phoneNormalized = getCanonicalPhoneKey(cleanPhone);
  if (!cleanName || phoneNormalized.length < 3) {
    throw new Error('Contact name and valid phone number are required.');
  }

  const phoneHash = await hashPhoneNumber(cleanPhone);
  const contactId = `cnt_${phoneHash.slice(0, 24)}`;
  const match = await lookupPhoneMatch(cleanPhone);
  const matchedUid = match && match.uid !== params.owner.uid ? match.uid : undefined;

  const contactRef = doc(db, 'profiles', params.owner.uid, 'contacts', contactId);

  try {
    const existingSnap = await getDoc(contactRef);
    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        name: cleanName,
        phone: cleanPhone,
        phoneNormalized,
        phoneHash,
        updatedAt: serverTimestamp(),
      };
      if (params.email?.trim()) {
        updatePayload.email = params.email.trim().slice(0, 120);
      }
      if (matchedUid) {
        updatePayload.matchedUid = matchedUid;
        updatePayload.inviteStatus = 'joined';
      }
      await updateDoc(contactRef, updatePayload);
      const refreshed = await getDoc(contactRef);
      return refreshed.data() as PhoneContact;
    }

    const payload: Record<string, unknown> = {
      id: contactId,
      ownerUid: params.owner.uid,
      name: cleanName,
      phone: cleanPhone,
      phoneNormalized,
      phoneHash,
      inviteStatus: matchedUid ? 'joined' : 'not_invited',
      source: params.source,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.email?.trim()) {
      payload.email = params.email.trim().slice(0, 120);
    }
    if (matchedUid) {
      payload.matchedUid = matchedUid;
    }

    await setDoc(contactRef, payload);
    const createdSnap = await getDoc(contactRef);
    return createdSnap.data() as PhoneContact;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profiles/${params.owner.uid}/contacts/${contactId}`);
  }
}

export async function inviteAndMessageContact(params: {
  owner: UserProfile;
  contact: PhoneContact;
  customMessage?: string;
}): Promise<{
  inviteId: string;
  inviteUrl: string;
  messageText: string;
  smsHref: string;
  whatsAppHref: string;
}> {
  let inviteId = params.contact.inviteId;
  if (!inviteId) {
    const inv = await createInvitation({
      inviterUid: params.owner.uid,
      inviterName: params.owner.fullName,
      note: `Personal invite for ${params.contact.name}`,
      maxUses: 1,
    });
    inviteId = inv.id;

    try {
      await updateDoc(doc(db, 'profiles', params.owner.uid, 'contacts', params.contact.id), {
        inviteId,
        inviteStatus: params.contact.matchedUid ? 'joined' : 'invited',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal contact status update
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${origin}/invite/${inviteId}`;
  const defaultBody = `Hi ${params.contact.name}, join me on YOU CHAT so we can message and share files directly: ${inviteUrl}`;
  const messageText = params.customMessage?.trim()
    ? `${params.customMessage.trim()} ${inviteUrl}`
    : defaultBody;

  return {
    inviteId,
    inviteUrl,
    messageText,
    smsHref: buildSmsHref(params.contact.phone, messageText),
    whatsAppHref: buildWhatsAppHref(params.contact.phone, messageText),
  };
}

export async function refreshContactMatch(ownerUid: string, contact: PhoneContact): Promise<boolean> {
  const match = await lookupPhoneMatch(contact.phone);
  if (match && match.uid !== ownerUid) {
    try {
      await updateDoc(doc(db, 'profiles', ownerUid, 'contacts', contact.id), {
        matchedUid: match.uid,
        inviteStatus: 'joined',
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${ownerUid}/contacts/${contact.id}`);
    }
  }
  return false;
}

export async function deletePhoneContact(ownerUid: string, contactId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'profiles', ownerUid, 'contacts', contactId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `profiles/${ownerUid}/contacts/${contactId}`);
  }
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase());
}

export function getDefaultTheme(theme?: ThemeMode): ThemeMode {
  return theme === 'light' ? 'light' : 'dark';
}
