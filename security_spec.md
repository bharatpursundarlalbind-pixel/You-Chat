# YOU CHAT Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. **Identity Isolation (PII)**: Emails and private notification preferences live exclusively in `/profilePrivate/{uid}` and are readable only by the owner (`uid == request.auth.uid`) or a verified admin (`isAdmin()`). Public `/profiles/{uid}` never exposes email addresses.
2. **Self-Assigned Privilege Prevention**: Users cannot assign `status: 'blocked'` or `'suspended'` on profile creation (`status == 'active'` forced for non-admins), nor can they create or modify `/admins/{uid}` documents unless they are already a verified admin.
3. **Conversation Membership Gate**: Users can only read/list conversations where `request.auth.uid in resource.data.memberIds`. Messages, conversation members, and attachments inside `/conversations/{convId}` enforce the Master Gate by checking `get(/databases/$(database)/documents/conversations/$(convId)).data.memberIds` contains `request.auth.uid` (and user is not blocked/suspended).
4. **Sender Integrity & Terminal Deletion**: Every created message must set `senderId == request.auth.uid`, `deleted == false`, and `createdAt == request.time`. Once `deleted == true` on a message, non-admin users cannot un-delete or edit its content.
5. **Group Admin Permissions**: Removing a group member or updating group metadata requires either being the group owner/admin (verified via `get(/databases/$(database)/documents/groups/$(groupId)/members/$(request.auth.uid))`), leaving voluntarily (`uid == request.auth.uid`), or being a platform admin (`isAdmin()`).
6. **Temporal Integrity & Bounded Sizes**: All `createdAt` / `updatedAt` timestamps must match `request.time`. All string fields and list fields enforce strict `.size()` limits, and all path IDs match `^[a-zA-Z0-9_\-]+$`.
7. **Admin Route & Log Protection**: `/admin_logs/{logId}` is append-only by verified admins (`isAdmin()`), never editable or deletable. `/site_settings/config` is writable only by verified admins.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Profile PII Leak**: Signed-in user `userA` attempts `get` on `/profilePrivate/userB`.
2. **Profile Shadow Admin Escalation**: `userA` writes `/profiles/userA` with an extra shadow key `isAdmin: true`.
3. **Self-Unblock Attack**: Suspended user `userA` attempts `update` on `/profiles/userA` changing `status` from `'suspended'` to `'active'`.
4. **Admin Table Injection**: `userA` (non-admin) attempts `create` on `/admins/userA` with `role: 'super_admin'`.
5. **Unverified Email Spoof**: Unverified user (`email_verified: false`, `email: 'bharatpursundarlalbind@gmail.com'`) attempts admin read on `/user_reports`.
6. **Unauthorized Conversation List**: `userA` attempts blanket `list` on `/conversations` without `where('memberIds', 'array-contains', 'userA')`.
7. **Message Sender Spoofing**: Member `userA` creates a message in `/conversations/c1/messages/m1` with `senderId: 'userB'`.
8. **Foreign Message Deletion**: Member `userA` updates `/conversations/c1/messages/m2` (authored by `userB`) setting `deleted: true, text: 'Deleted'`.
9. **Client Timestamp Forgery**: `userA` creates a message with `createdAt` set to a backdated client timestamp instead of `serverTimestamp()`.
10. **ID Poisoning Attack**: `userA` attempts `create` on `/groups/` with a 500-character invalid document ID containing slashes or spaces.
11. **Report Tampering**: `userA` updates `/user_reports/r1` (which they submitted) to set `status: 'resolved'`.
12. **Site Maintenance Hijack**: Non-admin `userA` attempts `update` on `/site_settings/config` setting `maintenanceMode: true`.
