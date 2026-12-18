import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ChatWorkspace } from '../components/ChatWorkspace';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { acceptInvitationAndConnect } from '../services/chatService';
import type {
  ChatMessage,
  Conversation,
  ConversationMember,
  Group,
  GroupMember,
  NotificationItem,
  UserProfile,
} from '../types/chat';

export function DashboardPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { authReady, firebaseUser, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const uid = firebaseUser?.uid;
  const processingInviteRef = useRef(false);

  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({});
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [memberStates, setMemberStates] = useState<Record<string, ConversationMember>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [convMembers, setConvMembers] = useState<Record<string, ConversationMember>>({});
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [groupMembers, setGroupMembers] = useState<Record<string, GroupMember>>({});
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  // Process pending invitation after login/registration
  useEffect(() => {
    if (!authReady || !profile || processingInviteRef.current) return;
    let pendingInvite = '';
    try {
      pendingInvite = sessionStorage.getItem('youchat_pending_invite') || '';
    } catch {
      return;
    }
    if (!pendingInvite) return;

    processingInviteRef.current = true;
    try {
      sessionStorage.removeItem('youchat_pending_invite');
    } catch {
      // ignore storage failure
    }

    acceptInvitationAndConnect({ inviteId: pendingInvite, newUser: profile })
      .then((convId) => {
        if (convId) {
          showToast('Connected via invitation link', 'success');
          navigate(`/chat/${convId}`, { replace: true });
        }
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Unable to apply invitation', 'error');
      })
      .finally(() => {
        processingInviteRef.current = false;
      });
  }, [authReady, profile, navigate, showToast]);

  // Active users directory listener
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'profiles'),
      where('status', '==', 'active'),
      limit(100),
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: Record<string, UserProfile> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as UserProfile;
        });
        setProfilesMap(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles'),
    );
  }, [authReady, uid]);

  // User's conversations listener
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'conversations'),
      where('memberIds', 'array-contains', uid),
      limit(60),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Conversation)
          .sort((a, b) => {
            const ta =
              (a.lastMessageAt as { toMillis?: () => number })?.toMillis?.() ||
              (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ||
              0;
            const tb =
              (b.lastMessageAt as { toMillis?: () => number })?.toMillis?.() ||
              (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ||
              0;
            return tb - ta;
          });
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations'),
    );
  }, [authReady, uid]);

  // Unread notifications badge listener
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
        const unread = snap.docs.filter((d) => (d.data() as NotificationItem).read === false).length;
        setUnreadNotificationsCount(unread);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
    );
  }, [authReady, uid]);

  // Track my member doc (unread count) for visible conversations (top 15)
  useEffect(() => {
    if (!authReady || !uid || conversations.length === 0) return;
    const unsubs = conversations.slice(0, 15).map((conv) =>
      onSnapshot(
        doc(db, 'conversations', conv.id, 'members', uid),
        (snap) => {
          if (snap.exists()) {
            setMemberStates((prev) => ({
              ...prev,
              [conv.id]: snap.data() as ConversationMember,
            }));
          }
        },
        () => {},
      ),
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, uid, conversations]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === conversationId) || null,
    [conversations, conversationId],
  );

  // Active conversation messages & members listeners
  useEffect(() => {
    if (!authReady || !uid || !conversationId || !activeConversation) {
      setMessages([]);
      setConvMembers({});
      return;
    }

    const msgQ = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150),
    );
    const unsubMsgs = onSnapshot(
      msgQ,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as ChatMessage));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`),
    );

    const memQ = query(
      collection(db, 'conversations', conversationId, 'members'),
      limit(50),
    );
    const unsubMembers = onSnapshot(
      memQ,
      (snap) => {
        const next: Record<string, ConversationMember> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as ConversationMember;
        });
        setConvMembers(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/members`),
    );

    return () => {
      unsubMsgs();
      unsubMembers();
    };
  }, [authReady, uid, conversationId, activeConversation]);

  // Active group & group members listener if conversation is a group
  useEffect(() => {
    const groupId = activeConversation?.groupId;
    if (!authReady || !uid || !groupId) {
      setActiveGroup(null);
      setGroupMembers({});
      return;
    }

    const unsubGroup = onSnapshot(
      doc(db, 'groups', groupId),
      (snap) => {
        setActiveGroup(snap.exists() ? (snap.data() as Group) : null);
      },
      () => {},
    );

    const unsubGM = onSnapshot(
      query(collection(db, 'groups', groupId, 'members'), limit(50)),
      (snap) => {
        const next: Record<string, GroupMember> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as GroupMember;
        });
        setGroupMembers(next);
      },
      () => {},
    );

    return () => {
      unsubGroup();
      unsubGM();
    };
  }, [authReady, uid, activeConversation?.groupId]);

  // Keep NotificationItem import used cleanly if needed
  void (undefined as unknown as NotificationItem);

  return (
    <AppShell
      conversations={conversations}
      memberStates={memberStates}
      profilesMap={profilesMap}
      unreadNotificationsCount={unreadNotificationsCount}
      activeConversationId={conversationId}
      showChatListSidebar
    >
      <ChatWorkspace
        conversation={activeConversation}
        messages={messages}
        convMembers={convMembers}
        profilesMap={profilesMap}
        group={activeGroup}
        groupMembers={groupMembers}
      />
    </AppShell>
  );
}
