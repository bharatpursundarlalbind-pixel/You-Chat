export const BRAND_ASSETS = {
  logo: '/src/assets/images/you_chat_logo_1797556018415.jpg',
  heroWorkspace: '/src/assets/images/hero_chat_workspace_1797556018104.jpg',
  emptyChat: '/src/assets/images/empty_chat_illustration_1797556018140.jpg',
  defaultGroupCover: '/src/assets/images/default_group_cover_1797556018478.jpg',
  photoChatShowcase: '/src/assets/images/photo_chat_showcase_1797585359795.jpg',
  adminControlShowcase: '/src/assets/images/admin_control_showcase_1797585360313.jpg',
} as const;

export const ADMIN_BOOTSTRAP_EMAIL = 'bharatpursundarlalbind@gmail.com';

export const BLUEPRINT_LIMITS = {
  fullNameMax: 80,
  usernameMin: 2,
  usernameMax: 32,
  usernamePattern: /^[a-zA-Z0-9_.-]+$/,
  bioMax: 240,
  messageMax: 4000,
  groupNameMin: 2,
  groupNameMax: 80,
  groupDescriptionMax: 300,
  reportReasonMin: 3,
  reportReasonMax: 300,
  maxAttachmentBytes: 4 * 1024 * 1024, // 4 MB
  maxInlineBytes: 450 * 1024, // 450 KB raw before base64
  chunkCharLimit: 600000,
  maxMembersPerRoom: 50,
} as const;

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]);
