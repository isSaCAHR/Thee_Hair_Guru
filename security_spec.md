# Security Specification — THEE HAIR GURU

## 1. Data Invariants

1. **Central Tally Forms Configuration Integrity (`/tallyForms/config`)**:
   - Canonical document path `/tallyForms/config` stores `incomeFormUrl`, `expenseFormUrl`, `incomeFormActive`, `expenseFormActive`, `updatedAt`, and `updatedBy`.
   - Authenticated users may `get` `/tallyForms/config`; ONLY verified Administrators (`isAdministrator()`) may create or update it. Executives have read-only access in Management; Staff cannot access Management or write to `/tallyForms/config`.
   - Every saved URL must be a non-empty valid `https://` URL (12–500 characters); empty strings, `http://`, `javascript:`, `data:`, or malformed URLs are strictly rejected on both frontend and Firestore Security Rules.
   - A form cannot be marked Active (`incomeFormActive: true` or `expenseFormActive: true`) unless its corresponding URL passes `isValidHttpsUrl(...)`.
   - `updatedAt` must equal `request.time`, and `updatedBy` must equal `request.auth.uid`.

2. **Business & KPI Configuration Integrity (`/business_config/default`, `/kpi_config/default`)**:
   - Only canonical document ID `default` is permitted.
   - Only verified Management administrators may write.
   - `divisions` is bounded to at most 10 string entries; `enabledKpiIds` is strictly restricted via `.hasOnly(...)` to the 10 known operational KPI IDs.

3. **Zero Self-Assigned Privilege Escalation (`/users/{userId}`, `/admins/{adminUid}`)**:
   - Ordinary users registering themselves at `/users/{userId}` can ONLY create a profile with `role == 'staff'` and `status == 'active'`.
   - Only the verified initial administrator email (`theehairgurukgl@gmail.com` with `email_verified == true`) can initialize their own profile with `role == 'administrator'` or grant/revoke `/admins/{adminUid}` records.
   - On profile update, non-management users may ONLY update `displayName` and `updatedAt`, and cannot mutate `role`, `status`, `uid`, or `createdAt`.
   - Users cannot delete user profiles or configuration documents.

4. **Strict PII Isolation (`/users/{userId}/private/contact`)**:
   - User email addresses are isolated in the `/users/{userId}/private/contact` subcollection.
   - Master Gate enforces parent `/users/{userId}` existence via `exists(...)`.
   - Reads are restricted strictly to `isOwner(userId)` or `isManagement()` (no blanket `isSignedIn()` reads).

5. **Daily Scripture Integrity (`/daily_scripture/active`)**:
   - Canonical document ID `active` only; `list` and `delete` are forbidden.
   - Authenticated dashboard users may `get` `/daily_scripture/active`; ONLY verified Administrators (`isAdministrator()`) may create or update it.
   - `title` (1–140 chars), `verse` (1–1500 chars), `reference` (1–120 chars), `isActive` (boolean), `updatedAt == request.time`, and `updatedByUid == request.auth.uid` are strictly enforced.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Staff Self-Escalation on Create**: Ordinary staff user creates `/users/uid123` with `{ role: "management", status: "active", ... }`.
2. **Staff Role Escalation on Update**: Existing staff user updates `/users/uid123` to `{ role: "executive" }`.
3. **Shadow Field Injection on Tally Config**: Management user writes `/tally_config/default` with extra ghost field `{ isSuperAdmin: true }`.
4. **JavaScript URL Injection on Tally Config**: Management user writes `{ incomeFormUrl: "javascript:alert(1)" }` to `/tally_config/default`.
5. **Unauthenticated Write to Tally Config**: Anonymous caller attempts to update `/tally_config/default`.
6. **Ordinary Staff Write to Tally Config**: Verified `staff` user attempts to update `/tally_config/default`.
7. **Unverified Admin Email Spoof**: Caller with `email: "theehairgurukgl@gmail.com"` and `email_verified: false` attempts to write `/tally_config/income` or `/admins/otherUid`.
8. **Cross-User PII Read**: Staff user `uidA` attempts `get` on `/users/uidB/private/contact`.
9. **Resource Poisoning via Oversized String**: Management user attempts to write a 2,000-character string to `incomeFormUrl` or `businessName`.
10. **ID Poisoning**: Caller attempts to create `/users/../../evil$id` or `/tally_config/custom_override`.
11. **Client Timestamp Forgery**: Management user writes `updatedAt: Timestamp.fromMillis(1000)` instead of `serverTimestamp()`.
12. **Immutable Field Tampering**: User attempts to alter `createdAt` or `uid` on `/users/{userId}` during update.
