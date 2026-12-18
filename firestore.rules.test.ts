/**
 * Security Rules Verification Suite (Dirty Dozen Payloads)
 * Documents the expected PERMISSION_DENIED outcomes for adversarial payloads
 * against firestore.rules.
 */
export interface AdversarialTestCase {
  id: number;
  name: string;
  actorUid: string;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Profile PII Leak',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'get',
    path: '/profilePrivate/userB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Profile Shadow Admin Escalation',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/profiles/userA',
    payload: {
      uid: 'userA',
      fullName: 'Alice',
      username: 'alice',
      status: 'active',
      online: true,
      showOnlineStatus: true,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Unblock Attack',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/profiles/userA',
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Admin Table Injection',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/admins/userA',
    payload: { uid: 'userA', role: 'super_admin', permissions: ['all'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Email Spoof',
    actorUid: 'spoofUid',
    emailVerified: false,
    operation: 'list',
    path: '/user_reports',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthorized Conversation List',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'list',
    path: '/conversations',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Message Sender Spoofing',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/conversations/conv1/messages/msg1',
    payload: { id: 'msg1', conversationId: 'conv1', senderId: 'userB', text: 'spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Foreign Message Deletion',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/conversations/conv1/messages/msgByUserB',
    payload: { deleted: true, text: 'Deleted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/conversations/conv1/messages/msg2',
    payload: { id: 'msg2', conversationId: 'conv1', senderId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID Poisoning Attack',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/groups/' + 'x'.repeat(200),
    payload: { name: 'Bad Group' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Report Tampering',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/user_reports/rep1',
    payload: { status: 'resolved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Site Maintenance Hijack',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/site_settings/config',
    payload: { maintenanceMode: true },
    expected: 'PERMISSION_DENIED',
  },
];
