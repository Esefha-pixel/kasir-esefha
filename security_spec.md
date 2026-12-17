# Security Specification — Kasir Esefha Firestore Rules

## 1. Data Invariants
1. Every document lives under `/users/{userId}` and is strictly private to the authenticated, email-verified owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. Subcollections (`store`, `products`, `transactions`) cannot be written or deleted unless the parent `/users/{userId}` document exists (`Master Gate`).
3. Every `id`, `uid`, and `ownerId` field matches its path parameter / `request.auth.uid` and passes `^[a-zA-Z0-9_\-]+$` with length <= 128 (`Path Variable Hardening`).
4. Server timestamps `createdAt` and `updatedAt` MUST equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` MUST equal `request.time` on update (`Temporal Integrity`).
5. Once a transaction reaches `status == 'dibatalkan'`, it is permanently locked against further updates (`Terminal State Locking`).
6. No unallowed/shadow keys are permitted on any write (`Strict Keys`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write**: Reading `/users/uid1/products/prd_1` with `auth == null`.
2. **Unverified email write**: Creating `/users/uid1` with `email_verified: false`.
3. **Cross-user access**: Authenticated `uid2` reading or listing `/users/uid1/transactions`.
4. **Identity spoofing**: Creating `/users/uid1/products/prd_1` with `ownerId: "uid2"`.
5. **Shadow field injection**: Creating `/users/uid1/products/prd_1` with extra field `isAdmin: true`.
6. **ID poisoning**: Writing `/users/uid1/products/bad..slash` or a 200-char document ID.
7. **Orphan subcollection write**: Creating `/users/uid1/products/prd_1` before `/users/uid1` exists.
8. **Client timestamp forgery**: Setting `createdAt` or `updatedAt` to a backdated client Timestamp instead of `request.time`.
9. **Immutable field mutation**: Updating `createdAt` or `id` or `ownerId` on an existing product.
10. **Terminal state bypass**: Updating a transaction whose `status == 'dibatalkan'` back to `'selesai'` or altering `total`.
11. **Array/type poisoning**: Creating a transaction with `items: []` or `items: ["bad"]` or `items.size() > 200`.
12. **Blanket list scraping**: Querying `/users/uid1/products` without matching `ownerId == request.auth.uid` (blocked by rule evaluation on `resource.data.ownerId`).
