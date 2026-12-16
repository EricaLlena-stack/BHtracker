# Security Specification — Allowance Tracker

## 1. Data Invariants
1. **Student Profile Isolation**: A student profile (`students/{uid}`) can only be read, created, or updated by the verified authenticated user matching `uid`, and PII (`email`, `mobileNumber`) is never readable by other students.
2. **Closed Period Immutability**: Once an `allowancePeriods/{periodId}` reaches `status == 'Closed'`, it cannot be updated or reopened by the client.
3. **Expense Period Integrity**: An expense (`expenses/{expenseId}`) cannot be created, updated, or deleted unless its parent `allowancePeriods/{periodId}` exists, belongs to `request.auth.uid`, and is not `Closed`.
4. **Owner Integrity**: Every student-owned document enforces `studentId == request.auth.uid` on create and immutability of `studentId` on update.
5. **No Blanket List Scraping**: All `allow list` rules require `resource.data.studentId == request.auth.uid` (or `isAdmin()` for `pilotMetrics`). `parentInvites` strictly forbids `list` (`allow list: if false;`).
6. **Parent Link Revocation & Token Entropy**: `parentInvites/{tokenHash}` requires a 64-char hex SHA-256 hash ID, denies access once `consentStatus == 'Revoked'`, and restricts unauthenticated updates strictly to a single `Waiting` -> `Accepted`/`Declined` response.
7. **Strict Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time`.
8. **Admin Metrics Isolation**: `pilotMetrics/{uid}` contains zero PII and is readable/listable only by the verified admin email (`edgarllena58@gmail.com`) or an `admins/{uid}` document.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: Student B attempts `get` on `/students/{studentA_uid}`.
2. **Cross-user profile shadow field**: Student A creates `/students/{studentA_uid}` with extra field `isAdmin: true`.
3. **Unverified email write**: Unverified user (`email_verified: false`) attempts `create` on `/students/{uid}`.
4. **Identity spoofing on allowancePeriod**: Student A creates `/allowancePeriods/{id}` with `studentId: studentB_uid`.
5. **Reopening a Closed period**: Student A updates `/allowancePeriods/{closedId}` from `status: 'Closed'` to `status: 'Active'`.
6. **Logging expense into Closed period**: Student A creates `/expenses/{id}` referencing a `Closed` period.
7. **Logging expense into another student's period**: Student A creates `/expenses/{id}` referencing Student B's `periodId`.
8. **Client-forged timestamp**: Student A creates `/expenses/{id}` with a backdated `createdAt` not equal to `request.time`.
9. **ID poisoning (oversized doc ID)**: Student A attempts `create` with a 200-char invalid doc ID `bad!@#...`.
10. **Blanket list query on expenses**: Student A runs `list` on `/expenses` without `where('studentId', '==', uid)`.
11. **Scraping parentInvites**: Unauthenticated or authenticated user attempts `list` on `/parentInvites`.
12. **Reading revoked parentInvite or non-admin reading pilotMetrics**: Parent attempts `get` on revoked `/parentInvites/{hash}`, or non-admin student attempts `list` on `/pilotMetrics`.
