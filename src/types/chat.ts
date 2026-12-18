export type AccountStatus = 'active' | 'blocked' | 'suspended';
export type ThemeMode = 'dark' | 'light';
export type ConversationType = 'direct' | 'group';
export type MemberRole = 'owner' | 'admin' | 'member';
export type MessageType = 'text' | 'image' | 'video' | 'file' | 'system';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type NotificationType =
  | 'message'
  | 'group_invite'
  | 'group_message'
  | 'admin_announcement'
  | 'account_update';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';
export type AdminRoleType = 'super_admin' | 'moderator' | 'admin';

export interface UserProfile {
  uid: string;
  fullName: string;
  username: string;
  bio?: string;
  photoURL?: string;
  online: boolean;
  showOnlineStatus: boolean;
  status: AccountStatus;
  lastSeen?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProfilePrivate {
  uid: string;
  email: string;
  emailVerified: boolean;
  notifyMessages: boolean;
  notifyGroups: boolean;
  notifyAnnouncements: boolean;
  theme: ThemeMode;
  phone?: string;
  phoneHash?: string;
  updatedAt?: unknown;
}

export interface AdminRole {
  uid: string;
  email: string;
  role: AdminRoleType;
  permissions: string[];
  grantedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  groupId?: string;
  title?: string;
  photoURL?: string;
  memberIds: string[];
  createdBy: string;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConversationMember {
  uid: string;
  conversationId: string;
  role: MemberRole;
  unreadCount: number;
  typing: boolean;
  typingAt?: unknown;
  lastReadAt?: unknown;
  joinedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  messageType: MessageType;
  attachmentId?: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentSize?: number;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  status: MessageStatus;
  readBy: string[];
  deleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttachmentDoc {
  id: string;
  conversationId: string;
  uploaderId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  chunkCount: number;
  inlineData?: string;
  createdAt?: unknown;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  photoURL?: string;
  conversationId: string;
  createdBy: string;
  memberIds: string[];
  memberCount: number;
  allowMemberInvites: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMember {
  uid: string;
  groupId: string;
  role: MemberRole;
  canAddMembers: boolean;
  canRemoveMembers: boolean;
  joinedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface UserReport {
  id: string;
  reporterId: string;
  reportedUserId: string;
  conversationId?: string;
  messageId?: string;
  messageExcerpt?: string;
  reason: string;
  status: ReportStatus;
  reviewedBy?: string;
  resolutionNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminLog {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  logoURL?: string;
  defaultTheme: ThemeMode;
  allowRegistration: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  announcementBanner?: string;
  updatedAt?: unknown;
}

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface Invitation {
  id: string;
  inviterUid: string;
  inviterName: string;
  note?: string;
  status: InvitationStatus;
  usesCount: number;
  maxUses: number;
  acceptedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ContactInviteStatus = 'not_invited' | 'invited' | 'joined';
export type ContactSource = 'phone_book' | 'vcf' | 'manual';

export interface PhoneContact {
  id: string;
  ownerUid: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  phoneHash: string;
  email?: string;
  matchedUid?: string;
  inviteId?: string;
  inviteStatus: ContactInviteStatus;
  source: ContactSource;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhoneIndex {
  phoneHash: string;
  uid: string;
  fullName: string;
  username: string;
  updatedAt?: unknown;
}
