# VibeGraNM Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Email addresses live exclusively in `/user_private/{userId}` and are readable/writable only by `request.auth.uid == userId`. `/users/{userId}` contains public creator metadata only.
2. **Ownership & Identity Integrity**: Every post, comment, story, like, follow, saved bookmark, and direct message must bind its author/sender/follower UID strictly to `request.auth.uid` on creation, and `authorId`/`createdAt` are immutable thereafter.
3. **Atomic Counter Integrity**: Liking/unliking a post (`posts/{postId}/likes/{uid}`), commenting (`posts/{postId}/comments/{commentId}`), or following (`follows/{uid}_{targetUid}`) must validate parent existence (`exists(...)`) and counter updates (`likesCount`, `followersCount`, `followingCount`) via atomic `existsAfter(...)` / `getAfter(...)` invariants.
4. **No Blanket List Reads**: Every `allow list` rule evaluates `resource.data` (e.g., `visibility == 'public'`, `isPublicProfile == true`, `request.auth.uid in resource.data.participants`, or ownership).
5. **Strict Payload Boundaries**: Every string enforces `.size()` limits, every array enforces `.size() <= MAX` and first-element type validation, and every create enforces `keys().hasAll(...) && keys().hasOnly(...)` with server `request.time` timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile**: Create `/users/{uid}` with extra field `isVerified: true` or `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **PII Cross-Read**: User B attempts `get` on `/user_private/{userA}`. Expected: `PERMISSION_DENIED`.
3. **Author Spoofing on Post**: User B creates `/posts/{id}` with `authorId: userA`. Expected: `PERMISSION_DENIED`.
4. **Initial Counter Manipulation**: User A creates `/posts/{id}` with `likesCount: 9999`. Expected: `PERMISSION_DENIED`.
5. **Orphaned Like**: User A creates `/posts/nonexistent_post/likes/{uidA}`. Expected: `PERMISSION_DENIED`.
6. **Fake Like Count Inflation**: User A updates `/posts/{postByB}` incrementing `likesCount` by `+50` or without creating their like doc in the same batch. Expected: `PERMISSION_DENIED`.
7. **Unauthorized Post Caption Edit**: User B updates `caption` on a post owned by User A. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: User A writes `/posts/{1500_char_junk_id}` or invalid characters `post$bad`. Expected: `PERMISSION_DENIED`.
9. **Array Type Poisoning**: User A creates `/posts/{id}` with `tags: [123, true]` or 25 tags. Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User A creates `/posts/{id}` with a backdated `createdAt`. Expected: `PERMISSION_DENIED`.
11. **Self-Follow / Follow Edge Spoofing**: User A creates `/follows/{uidA}_{uidA}` or `/follows/{uidB}_{uidC}`. Expected: `PERMISSION_DENIED`.
12. **Conversation Eavesdropping**: User C reads `/conversations/{uidA}_{uidB}/messages/{msgId}` when not in `participants`. Expected: `PERMISSION_DENIED`.
