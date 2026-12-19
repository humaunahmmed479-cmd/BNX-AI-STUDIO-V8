# BNX AI STUDIO — Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin-Only Global Config**: Only verified Master Admin (`humaunahmmed479@gmail.com` with `email_verified == true` or `/admins/{uid}`) may create, update, or delete `/appConfig/global`, `/proCodes/*`, or `/admins/*`. No secrets (`GEMINI_API_KEY`, `GITHUB_TOKEN_APK`) are ever persisted in Firestore.
2. **No Self-Privilege Escalation**: Regular users registering in `/users/{uid}` MUST start with `role == 'USER'`, `banned == false`, `dailyCount == 0`, and cannot modify `role`, `banned`, or `dailyLimit`.
3. **PII Isolation**: User documents containing `email` may only be read (`get`/`list`) by the owner (`request.auth.uid == uid`) or verified Admin.
4. **Master Gate on Subcollections**: `/users/{uid}/projects/{projectId}` requires an existing non-banned `/users/{uid}` parent document and strictly enforces `ownerId == uid`.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Regular user writing to `/appConfig/global` (model/repo hijack).
2. Unauthenticated user reading `/users/u1` (anonymous PII leak).
3. Unverified email user (`email: humaunahmmed479@gmail.com`, `email_verified: false`) writing `/appConfig/global` (email spoof).
4. User creating `/users/u1` with `{ role: 'ADMIN' }` (self-assigned privilege).
5. User updating `/users/u1` with `{ dailyLimit: 999999 }` (quota bypass).
6. User updating `/users/u1` with ghost field `{ isVerified: true }` (shadow field injection).
7. User A reading User B's `/users/u2` document (cross-user PII access).
8. Unfiltered list query on `/users` by regular user (collection scraping).
9. User creating `/users/u1/projects/p1` with `ownerId: 'u2'` (identity spoofing).
10. Banned user creating `/users/u1/projects/p2` (Master Gate bypass).
11. User forging client timestamp `{ createdAt: new Date(0) }` (temporal spoofing).
12. Oversized 150KB doc ID or 2MB `prompt` string in `/users/u1/projects/...` (resource poisoning).
13. User claiming `/sms_transactions/tx1` with mismatched amount (e.g., 1 BDT less than `appConfig/global.packagePrices`) or expired (>24h) SMS or already `used == true` transaction.
14. Non-admin reading/writing `/admin_config/tokens` or deleting fresh/verified `/sms_transactions/*` records.

