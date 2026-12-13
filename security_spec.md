# Security Specification — Bucket Storage Firestore Rules

## 1. Data Invariants
1. No document in `/buckets`, `/items`, `/items/{itemId}/chunks`, or `/meta` may contain shadow/unlisted fields.
2. Every write requires an authenticated Google user with `request.auth.token.email_verified == true`.
3. `ownerId` on created documents must match `request.auth.uid`.
4. `createdAt` and `seededAt` timestamps must equal `request.time`.
5. Every `StorageItem` must reference an existing or atomically created `Bucket` (`existsAfter`), and any non-null `parentId` must reference an existing or atomically created `StorageItem` (`existsAfter`).
6. Every `FileChunk` must belong to a parent `StorageItem` owned by `request.auth.uid` or an admin (`get`/`getAfter`).
7. Deleting or updating a bucket or item is restricted to its `ownerId` or a verified admin.
8. `allow list` queries explicitly enforce `resource.data.visibility == 'public'` without blanket reads.
9. All path document IDs on single-document operations are guarded by `isValidId()`.

## 2. "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. Unauthenticated create on `/buckets/bkt_1` (no `request.auth`).
2. Unverified email create on `/buckets/bkt_1` (`email_verified: false`).
3. Identity spoofing on `/buckets/bkt_1` (`ownerId: "victim-uid"`).
4. Shadow field injection on `/buckets/bkt_1` (extra field `isAdmin: true`).
5. Invalid bucket name on `/buckets/bkt_1` (`name: "Invalid Name!"`).
6. Spoofed client timestamp on `/buckets/bkt_1` (`createdAt` != `request.time`).
7. Path ID poisoning on `/buckets/bad$id/items` (`isValidId` rejects special characters / >128 chars).
8. Orphaned item creation on `/items/fld_1` referencing a non-existent `bucketId`.
9. Cross-owner item creation inside someone else's bucket without admin role.
10. Oversized file chunk > 400KB or > 5MB file size on `/items/{itemId}/chunks/{chunkId}`.
11. Unauthorized delete of another user's bucket or item.
12. Blanket query or read on `/admins/{userId}` by non-admin user.
