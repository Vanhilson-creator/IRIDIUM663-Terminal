# IRIDIUM663 Quant Lab — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`strategies`, `journal`, `backtests`, `propAccounts`, `ledger`) MUST belong to `userId == request.auth.uid` and MUST carry an immutable `ownerId == request.auth.uid` field.
2. **Email Verification Gate**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **No Blanket Reads or Client Delegation**: Every `allow get` and `allow list` verifies `isOwner(userId)` (and for `list`, `resource.data.ownerId == request.auth.uid`).
4. **Path Variable Hardening**: Single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).
5. **Immutable Identity & Server Timestamps**: `ownerId` and `createdAt` cannot be modified on update. `createdAt == request.time` on create and `updatedAt == request.time` on update.
6. **Append-only ledger**: `ledger` documents can be created but never updated or deleted by clients.
7. **Strict Schema Keys & Boundaries**: `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` + full validator on update, and explicit `.size()` checks on every string and map.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user read** of `/users/victimUid/journal/entry1` by `attackerUid`.
2. **Cross-user list** of `/users/victimUid/strategies` without matching owner UID.
3. **Identity spoofing create** at `/users/userA/journal/j1` with `ownerId: "userB"`.
4. **Shadow field injection** on `/users/userA/strategies/s1` adding `"isAdmin": true`.
5. **Unverified email write** where `request.auth.token.email_verified == false`.
6. **Poisoned document ID** `/users/userA/strategies/` + `"a".repeat(200)`.
7. **Invalid symbol regex** on journal entry: `"symbol": "es<script>"`.
8. **Oversized notes payload** on journal entry: `"notes": "x".repeat(601)`.
9. **Client-forged createdAt timestamp** (passing a past Date instead of `request.time`).
10. **Immutable field mutation** updating `ownerId` or `createdAt` on an existing `propAccounts` doc.
11. **Invalid enum value** creating `propAccounts` with `"phase": "GODMODE"`.
12. **Type-poisoned update** on `propAccounts` setting `"currentBalance": "not-a-number"`.
