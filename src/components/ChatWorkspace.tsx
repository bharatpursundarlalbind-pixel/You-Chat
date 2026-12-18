import {
  ArrowLeft,
  Check,
  CheckCheck,
  Flag,
  ImagePlus,
  Info,
  Loader2,
  Paperclip,
  Reply,
  Search,
  Send,
  Shield,
  Smile,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BRAND_ASSETS } from '../constants/assets';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { uploadConversationAttachment, validateUploadFile } from '../lib/media';
import {
  addMemberToGroup,
  getOrCreateDirectConversation,
  markConversationRead,
  removeMemberFromGroup,
  sendMessage,
  setTypingStatus,
  softDeleteMessage,
  submitUserReport,
  updateGroupMemberRole,
} from '../services/chatService';
import type {
  ChatMessage,
  Conversation,
  ConversationMember,
  Group,
  GroupMember,
  UserProfile,
} from '../types/chat';
import { formatShortTime } from './AppShell';
import { AttachmentViewer } from './AttachmentViewer';
import { Avatar } from './Avatar';
import { EmojiPicker } from './EmojiPicker';

interface ChatWorkspaceProps {
  conversation: Conversation | null;
  messages: ChatMessage[];
  convMembers: Record<string, ConversationMember>;
  profilesMap: Record<string, UserProfile>;
  group: Group | null;
  groupMembers: Record<string, GroupMember>;
}

export function ChatWorkspace({
  conversation,
  messages,
  convMembers,
  profilesMap,
  group,
  groupMembers,
}: ChatWorkspaceProps) {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    userId: string;
    userName: string;
    messageId?: string;
    excerpt?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [addMemberOpen, setAddMemberOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);

  const partnerUid = useMemo(() => {
    if (!conversation || conversation.type !== 'direct') return '';
    return conversation.memberIds.find((id) => id !== profile?.uid) || '';
  }, [conversation, profile?.uid]);

  const partnerProfile = partnerUid ? profilesMap[partnerUid] : undefined;

  const typingUsers = useMemo(() => {
    if (!profile) return [];
    const now = Date.now();
    return Object.values(convMembers)
      .filter((m) => {
        if (m.uid === profile.uid || !m.typing) return false;
        const ts = (m.typingAt as { toMillis?: () => number })?.toMillis?.() || 0;
        return now - ts < 10_000;
      })
      .map((m) => profilesMap[m.uid]?.fullName?.split(' ')[0] || 'Someone');
  }, [convMembers, profile, profilesMap]);

  const filteredMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        (m.attachmentName || '').toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q),
    );
  }, [messages, msgSearch]);

  const sharedAttachments = useMemo(
    () => messages.filter((m) => !m.deleted && m.attachmentId),
    [messages],
  );

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (!msgSearch) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, msgSearch]);

  // Mark messages read when viewing conversation
  useEffect(() => {
    if (!conversation || !profile) return;
    const unread = messages.filter(
      (m) => m.senderId !== profile.uid && !m.deleted && !m.readBy.includes(profile.uid),
    );
    const myMember = convMembers[profile.uid];
    if (unread.length > 0 || (myMember && myMember.unreadCount > 0)) {
      void markConversationRead(conversation.id, profile.uid, unread);
    }
  }, [conversation, profile, messages, convMembers]);

  const handleTypingChange = (val: string) => {
    setText(val);
    if (!conversation || !profile) return;
    void setTypingStatus(conversation.id, profile.uid, val.trim().length > 0);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      void setTypingStatus(conversation.id, profile.uid, false);
    }, 3000);
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!conversation || !profile) return;
    if (!text.trim()) return;
    const draft = text;
    const replySnapshot = replyTo;
    setText('');
    setReplyTo(null);
    setEmojiOpen(false);
    setSending(true);
    try {
      await sendMessage({
        conversation,
        senderProfile: profile,
        text: draft,
        messageType: 'text',
        replyTo: replySnapshot,
      });
    } catch (err) {
      setText(draft);
      showToast(err instanceof Error ? err.message : 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !conversation || !profile) return;

    const validation = validateUploadFile(file, { imagesOnly: !isAdmin });
    if (!validation.valid) {
      showToast(validation.error || 'Invalid file', 'error');
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadConversationAttachment(conversation.id, profile.uid, file);
      await sendMessage({
        conversation,
        senderProfile: profile,
        text: text.trim(),
        messageType: uploaded.messageType,
        attachment: {
          attachmentId: uploaded.attachmentId,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.fileSize,
        },
        replyTo,
      });
      setText('');
      setReplyTo(null);
      showToast(`Shared ${uploaded.fileName}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!conversation) return;
    try {
      await softDeleteMessage(conversation.id, msg.id);
      showToast('Message deleted', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete message', 'error');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !reportTarget) return;
    try {
      await submitUserReport({
        reporterId: profile.uid,
        reportedUserId: reportTarget.userId,
        conversationId: conversation?.id,
        messageId: reportTarget.messageId,
        messageExcerpt: reportTarget.excerpt,
        reason: reportReason,
      });
      showToast('Report submitted for moderator review', 'success');
      setReportTarget(null);
      setReportReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit report', 'error');
    }
  };

  if (!conversation) {
    const quickUsers = Object.values(profilesMap)
      .filter((u) => u.uid !== profile?.uid && u.status === 'active')
      .slice(0, 6);

    const handleQuickChat = async (targetUid: string) => {
      if (!profile) return;
      try {
        const convId = await getOrCreateDirectConversation(profile.uid, targetUid);
        navigate(`/chat/${convId}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to start chat', 'error');
      }
    };

    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50 dark:bg-[#070B14] overflow-y-auto">
        <div className="max-w-lg w-full text-center">
          <div className="mx-auto w-60 h-44 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1221]">
            <img
              src={BRAND_ASSETS.emptyChat}
              alt="Select a conversation"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <h2 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
            Select a conversation
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Choose anyone on YOU CHAT to send messages and photos in real time.
          </p>

          {quickUsers.length > 0 && (
            <div className="mt-5 text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Message Anyone on YOU CHAT
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {quickUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => handleQuickChat(u.uid)}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center gap-2.5 text-left transition-colors"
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
                      <p className="text-[11px] text-blue-600 dark:text-blue-400 truncate">
                        Message
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/admin/users"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                Admin: Add Users &amp; Contacts
              </Link>
              <Link
                to="/groups"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Users className="w-4 h-4" />
                Manage Groups
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const headerTitle =
    conversation.type === 'group'
      ? group?.name || conversation.title || 'Group Chat'
      : partnerProfile?.fullName || 'Direct Message';

  const headerAvatar =
    conversation.type === 'group' ? group?.photoURL || conversation.photoURL : partnerProfile?.photoURL;

  const isPartnerOnline =
    conversation.type === 'direct' && Boolean(partnerProfile?.online && partnerProfile?.showOnlineStatus);

  const myGroupMember = profile && group ? groupMembers[profile.uid] : undefined;
  const canAddGroupMembers = Boolean(
    myGroupMember && (myGroupMember.role === 'owner' || myGroupMember.role === 'admin' || myGroupMember.canAddMembers),
  );
  const canRemoveGroupMembers = Boolean(
    myGroupMember && (myGroupMember.role === 'owner' || myGroupMember.role === 'admin' || myGroupMember.canRemoveMembers),
  );
  const isGroupOwnerOrAdmin = Boolean(
    myGroupMember && (myGroupMember.role === 'owner' || myGroupMember.role === 'admin'),
  );

  const nonGroupProfiles = Object.values(profilesMap).filter(
    (p) => p.status === 'active' && !conversation.memberIds.includes(p.uid),
  );

  return (
    <div className="flex-1 min-h-0 flex bg-slate-50 dark:bg-[#070B14]">
      {/* Center Active Chat Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Chat Header */}
        <header className="h-16 px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F1C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              aria-label="Back to conversations"
              className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <Avatar
              name={headerTitle}
              src={headerAvatar}
              size="md"
              online={isPartnerOnline}
              showPresence={conversation.type === 'direct'}
            />

            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {headerTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {typingUsers.length > 0
                  ? `${typingUsers.join(', ')} typing...`
                  : conversation.type === 'group'
                    ? `${conversation.memberIds.length} members`
                    : isPartnerOnline
                      ? 'Online'
                      : partnerProfile?.lastSeen
                        ? `Last seen ${formatShortTime(partnerProfile.lastSeen)}`
                        : 'Offline'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search messages"
              className={`p-2 rounded-xl transition-colors ${
                searchOpen
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            {conversation.type === 'direct' && partnerProfile && (
              <button
                type="button"
                onClick={() =>
                  setReportTarget({
                    userId: partnerProfile.uid,
                    userName: partnerProfile.fullName,
                  })
                }
                aria-label="Report user"
                title="Report user"
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-red-500/10 hover:text-red-500 transition-colors"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              aria-label="Conversation info"
              className={`p-2 rounded-xl transition-colors ${
                infoOpen
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Message Search Bar */}
        {searchOpen && (
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={msgSearch}
              onChange={(e) => setMsgSearch(e.target.value)}
              placeholder="Search messages in this chat..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
            />
            {msgSearch && (
              <button
                type="button"
                onClick={() => setMsgSearch('')}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3">
          {filteredMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {msgSearch ? 'No matching messages' : 'No messages yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {msgSearch
                  ? 'Try another keyword.'
                  : 'Send a message, emoji, or photo to start the conversation.'}
              </p>
            </div>
          ) : (
            filteredMessages.map((msg) => {
              const isOwn = msg.senderId === profile?.uid;
              const isReadByOthers = msg.readBy.some((id) => id !== msg.senderId);

              return (
                <div
                  key={msg.id}
                  className={`group flex items-end gap-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                >
                  {!isOwn && (
                    <Avatar
                      name={msg.senderName}
                      src={profilesMap[msg.senderId]?.photoURL || msg.senderPhoto}
                      size="xs"
                    />
                  )}

                  <div className={`max-w-[78%] sm:max-w-[66%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                    {conversation.type === 'group' && !isOwn && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 ml-1">
                        {msg.senderName}
                      </span>
                    )}

                    <div
                      className={`relative px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        msg.deleted
                          ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 italic'
                          : isOwn
                            ? 'bg-blue-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-[#111A2E] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-sm'
                      }`}
                    >
                      {/* Reply Quote */}
                      {msg.replyToId && !msg.deleted && (
                        <div
                          className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                            isOwn
                              ? 'bg-blue-700/60 border-blue-400/30 text-blue-100'
                              : 'bg-slate-100 dark:bg-[#18233D] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-semibold text-[11px]">{msg.replyToSender}</p>
                          <p className="truncate">{msg.replyToText}</p>
                        </div>
                      )}

                      {/* Attachment */}
                      {msg.attachmentId && !msg.deleted && (
                        <div className={msg.text ? 'mb-2' : ''}>
                          <AttachmentViewer
                            conversationId={conversation.id}
                            attachmentId={msg.attachmentId}
                            fileName={msg.attachmentName}
                            mimeType={msg.attachmentMime}
                            fileSize={msg.attachmentSize}
                            isOwn={isOwn}
                          />
                        </div>
                      )}

                      {/* Message Text */}
                      {msg.text && (
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      )}

                      {/* Timestamp & Delivery Status */}
                      <div
                        className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] font-mono-num ${
                          isOwn && !msg.deleted ? 'text-blue-100/80' : 'text-slate-400'
                        }`}
                      >
                        <span>{formatShortTime(msg.createdAt)}</span>
                        {isOwn && !msg.deleted && (
                          <span title={isReadByOthers ? 'Read' : msg.status === 'delivered' ? 'Delivered' : 'Sent'}>
                            {isReadByOthers ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                            ) : msg.status === 'delivered' ? (
                              <CheckCheck className="w-3.5 h-3.5 opacity-80" />
                            ) : (
                              <Check className="w-3.5 h-3.5 opacity-80" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Hover Actions */}
                  {!msg.deleted && (
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 self-center">
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        aria-label="Reply to message"
                        title="Reply"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      {isOwn ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg)}
                          aria-label="Delete message"
                          title="Delete"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              userId: msg.senderId,
                              userName: msg.senderName,
                              messageId: msg.id,
                              excerpt: msg.text || msg.attachmentName || 'Attachment',
                            })
                          }
                          aria-label="Report message"
                          title="Report"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-500/10"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Reply Banner */}
        {replyTo && (
          <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                Replying to {replyTo.senderName}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {replyTo.text || replyTo.attachmentName || 'Attachment'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Composer */}
        <footer className="relative px-4 py-3 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F1C] shrink-0">
          {emojiOpen && (
            <div className="absolute bottom-full left-4 mb-2 z-30">
              <EmojiPicker onSelect={(emoji) => handleTypingChange(text + emoji)} />
            </div>
          )}

          <form onSubmit={handleSendText} className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelect}
              accept={
                isAdmin
                  ? 'image/*,video/mp4,video/webm,application/pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip'
                  : 'image/jpeg,image/png,image/webp,image/gif'
              }
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              aria-label={isAdmin ? 'Attach file' : 'Send photo'}
              title={isAdmin ? 'Share photo, video, PDF, or document' : 'Send photo'}
              className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
              ) : isAdmin ? (
                <Paperclip className="w-5 h-5" />
              ) : (
                <ImagePlus className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Open emoji picker"
              className={`p-2.5 rounded-xl transition-colors shrink-0 ${
                emojiOpen
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Smile className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={text}
              onChange={(e) => handleTypingChange(e.target.value)}
              placeholder={isAdmin ? 'Write a message...' : 'Write a message or send a photo...'}
              className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-45 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </footer>
      </div>

      {/* Right Optional User / Group Info Panel */}
      {infoOpen && (
        <aside className="w-80 shrink-0 border-l border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1322] flex flex-col overflow-y-auto">
          <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between shrink-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {conversation.type === 'group' ? 'Group Details' : 'Contact Info'}
            </h2>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 text-center">
            <div className="flex justify-center">
              <Avatar
                name={headerTitle}
                src={headerAvatar}
                size="xl"
                online={isPartnerOnline}
                showPresence={conversation.type === 'direct'}
              />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
              {headerTitle}
            </h3>
            {conversation.type === 'direct' && partnerProfile && (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{partnerProfile.username}
                </p>
                {partnerProfile.bio && (
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {partnerProfile.bio}
                  </p>
                )}
              </>
            )}
            {conversation.type === 'group' && group && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {group.description || 'Group conversation channel'}
              </p>
            )}
          </div>

          {/* Group Members Section */}
          {conversation.type === 'group' && group && (
            <div className="p-4 border-b border-slate-200 dark:border-slate-800/80">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Members ({group.memberIds.length})
                </span>
                {isAdmin && canAddGroupMembers && (
                  <button
                    type="button"
                    onClick={() => setAddMemberOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {group.memberIds.map((uid) => {
                  const mProfile = profilesMap[uid];
                  const gm = groupMembers[uid];
                  const roleLabel = gm?.role || 'member';
                  const isSelf = uid === profile?.uid;

                  return (
                    <div key={uid} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={mProfile?.fullName || 'Member'}
                          src={mProfile?.photoURL}
                          size="xs"
                          online={Boolean(mProfile?.online && mProfile?.showOnlineStatus)}
                          showPresence
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {mProfile?.fullName || uid} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {roleLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isGroupOwnerOrAdmin && !isSelf && roleLabel !== 'owner' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateGroupMemberRole(group.id, uid, {
                                role: roleLabel === 'admin' ? 'member' : 'admin',
                                canAddMembers: roleLabel !== 'admin',
                                canRemoveMembers: roleLabel !== 'admin',
                              })
                            }
                            title={roleLabel === 'admin' ? 'Demote to member' : 'Promote to admin'}
                            className="p-1 rounded-md text-slate-400 hover:text-purple-500"
                          >
                            <Shield className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isSelf && canRemoveGroupMembers && roleLabel !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => removeMemberFromGroup(group, uid)}
                            title="Remove member"
                            className="p-1 rounded-md text-slate-400 hover:text-red-500"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Shared Files */}
          <div className="p-4">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-3">
              Shared Media &amp; Files ({sharedAttachments.length})
            </p>
            {sharedAttachments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Files and media shared in this conversation will appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {sharedAttachments.slice(-8).reverse().map((att) => (
                  <div
                    key={att.id}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {att.attachmentName || 'Attachment'}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                      {formatShortTime(att.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Add Group Member Modal */}
      {addMemberOpen && group && profile && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setAddMemberOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Member to {group.name}
              </h3>
              <button type="button" onClick={() => setAddMemberOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {nonGroupProfiles.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 text-center">
                  All active users are already in this group.
                </p>
              ) : (
                nonGroupProfiles.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={async () => {
                      try {
                        await addMemberToGroup(group, u.uid, profile);
                        showToast(`Added ${u.fullName}`, 'success');
                        setAddMemberOpen(false);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Failed to add member', 'error');
                      }
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={u.fullName} src={u.photoURL} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.fullName}</p>
                        <p className="text-[11px] text-slate-500 truncate">@{u.username}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">Add</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setReportTarget(null)}
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Report {reportTarget.userName}
            </h3>
            {reportTarget.excerpt && (
              <p className="mt-2 p-3 rounded-xl bg-slate-100 dark:bg-[#141C31] text-xs text-slate-600 dark:text-slate-300">
                &ldquo;{reportTarget.excerpt}&rdquo;
              </p>
            )}
            <label className="block mt-4 text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason for report
            </label>
            <textarea
              required
              minLength={3}
              maxLength={300}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe spam, harassment, or policy violation..."
              className="mt-1.5 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
