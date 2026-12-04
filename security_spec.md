# BharatAI Security Specification (Phase 0)

## 1. Data Invariants
1. A user profile `/users/{userId}` can only be read or created by the matching verified authenticated user (`request.auth.uid == userId`) or an administrator, and users cannot escalate privileges or suspend/unsuspend themselves.
2. A conversation `/conversations/{conversationId}` must belong to `request.auth.uid` on creation, `userId` and `createdAt` are immutable, and no other non-admin user can read, list, update, or delete it.
3. A message `/conversations/{conversationId}/messages/{messageId}` can only exist under a valid parent conversation owned by `request.auth.uid` (enforced via `get()` Master Gate on `get`/`create`/`update`/`delete`, and `resource.data.userId == request.auth.uid` on `list`).
4. Projects, memories, uploaded file records, and usage logs enforce strict `userId == request.auth.uid` ownership on both reads/lists and writes.
5. Shared conversations `/shared_conversations/{shareToken}` allow single-document `get` only when `revoked == false`, while `list`, `create`, `update`, and `delete` remain strictly restricted to the owning `userId`.
6. Global configuration (`/app_config/{configId}`) and audit logs (`/admin_audit_logs/{logId}`) can only be mutated by verified admins (`email_verified == true` and verified admin email or `/admins/{uid}` record).

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/conversations/conv_1` -> Denied (no auth).
2. Unauthenticated list on `/users` -> Denied (PII protection).
3. Cross-user read on `/users/user_b` by `user_a` -> Denied (`userId != request.auth.uid`).
4. Identity spoofing on create `/conversations/conv_2` with `userId: "user_b"` by `user_a` -> Denied (`incoming().userId == request.auth.uid`).
5. Shadow field injection on `/projects/proj_1` with `{ ..., isAdmin: true }` -> Denied (`keys().hasOnly(...)`).
6. Oversized document ID poisoning `/conversations/${'a'.repeat(300)}` -> Denied (`isValidId` max 128 chars).
7. Unverified email write on `/memories/mem_1` where `email_verified == false` -> Denied (`isVerifiedUser()`).
8. Email spoofing on `/app_config/global` where email matches admin but `email_verified == false` -> Denied (`email_verified == true`).
9. Orphaned message creation on `/conversations/nonexistent/messages/msg_1` -> Denied (Master Gate `get()` fails).
10. Cross-owner message creation on `/conversations/user_b_conv/messages/msg_1` by `user_a` -> Denied (Master Gate ownership check).
11. Timestamp forgery on `/conversations/conv_3` with client-supplied `createdAt` != `request.time` -> Denied (`incoming().createdAt == request.time`).
12. Non-admin mutation on `/admin_audit_logs/log_1` -> Denied (`isAdmin()` required).
