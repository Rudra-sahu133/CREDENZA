# CREDENZA Workspace Migration & Index Readiness Plan

This document defines the operator migration plan, index inventory, conflict checks, prerequisites, and rollback strategy for deploying the Workspace architecture to a live MongoDB database. **No production migration, backfill, or index deployment has been executed.**

---

## 1. Identity Mapping & Schema Compatibility

- **Organization → Workspace (`ORGANIZATION`)**:
  - Every `ACTIVE` Organization maps deterministically to `Workspace._id === Organization._id`, `type: "ORGANIZATION"`, `organizationId: Organization._id`, `ownerUserId: null`.
  - Pre-migration Organization records in `professionals`, `licenses`, `certificates`, `courses`, and `courseassignments` have `organization: <orgId>` and `workspace: null` (or unset).
  - Runtime services (`workspace-scope.js`) query `ORGANIZATION` Workspaces by `{ organization: organizationId }` and write `{ workspace: workspaceId, organization: organizationId }` on create, so pre-migration records remain readable before and during backfill.
- **User → Workspace (`PERSONAL`)**:
  - Each User receives one `PERSONAL` Workspace with a newly generated `ObjectId` (verified not to collide with any `Organization._id`), `ownerUserId: User._id`, and `organizationId: null`.
  - `PERSONAL` business records store `{ workspace: personalWorkspaceId, organization: null }`.

---

## 2. Index Inventory & `Organization.createdBy` Constraint

### Declared Indexes Requiring Operator Deployment
`Workspace` disables `autoIndex` (`autoIndex: false`). Before enabling production provisioning (`WORKSPACE_INDEXES_READY=true`), operators must deploy and verify:

- **Workspaces (`workspaces`)**:
  - `uniq_workspace_personal_owner`: `{ ownerUserId: 1 }`, `unique: true`, `partialFilterExpression: { type: "PERSONAL", ownerUserId: { $type: "objectId" } }`
  - `uniq_workspace_organization`: `{ organizationId: 1 }`, `unique: true`, `partialFilterExpression: { type: "ORGANIZATION", organizationId: { $type: "objectId" } }`
  - `idx_workspace_type_status`: `{ type: 1, status: 1 }`
- **Invitations (`invitations`)**:
  - `idx_invitation_email_status_created`: `{ email: 1, status: 1, createdAt: -1 }`
- **Business Collections (`professionals`, `licenses`, `certificates`, `courses`, `courseassignments`)**:
  - Updated `organization` partial unique indexes (`partialFilterExpression` includes `organization: { $type: "objectId" }` so `PERSONAL` records with `organization: null` do not collide across users).
  - New `workspace` lookup and partial unique indexes (`partialFilterExpression` includes `workspace: { $type: "objectId" }`).

### `Organization.createdBy` Unique Constraint (`uniq_organization_creator`)
- `Organization` currently enforces `{ createdBy: 1 }` (`unique: true`, `name: "uniq_organization_creator"`), limiting each User to creating at most **one** Organization via self-service onboarding (`POST /api/organizations` also rejects users with any existing Membership record).
- Users can still belong to **multiple** Organizations by accepting invitations (`POST /api/invitations/accept` or `/api/invitations/inbox/:invitationId/accept`).
- **Implication**: Allowing a single user to *create* multiple Organizations in the future requires an explicit product decision, dropping `uniq_organization_creator`, and updating `organization.service.js` (`createForUser`). Do not drop this index during Workspace backfill.

---

## 3. Dry-Run & Idempotent Backfill Procedure

The migration logic lives in `backend/src/modules/workspaces/migrations/workspace-backfill.js` (`runWorkspaceMigration`) and defaults to `dryRun: true`.

### Prerequisites
1. Take a verified MongoDB snapshot/backup before any index or data change.
2. Confirm `WORKSPACE_PROVISIONING_ENABLED=false` and `WORKSPACE_INDEXES_READY=false` remain off until indexes and backfill are verified.
3. Run `runWorkspaceMigration({ ..., dryRun: true })` against the target database and inspect `report.blockers` and `report.warnings`:
   - **Blockers (must be 0 before apply)**:
     - `PERSONAL_ID_COLLIDES_WITH_ORGANIZATION`
     - `DUPLICATE_PERSONAL_WORKSPACES` / `MALFORMED_PERSONAL_WORKSPACE`
     - `DUPLICATE_ORGANIZATION_WORKSPACES` / `ORGANIZATION_WORKSPACE_MAPPING_CONFLICT`
     - `ORPHANED_MEMBERSHIP` (missing User or Organization)
     - `ORPHANED_BUSINESS_RECORD` / `BUSINESS_RECORD_UNKNOWN_ORGANIZATION` / `BUSINESS_RECORD_TENANT_MISMATCH`
   - **Warnings (review with operator)**:
     - `INACTIVE_PERSONAL_WORKSPACE`, `INACTIVE_ORGANIZATION_WORKSPACE`, `NON_ACTIVE_ORGANIZATION_SKIPPED`, `STUCK_PROVISIONING_MEMBERSHIP`.

### Operator Execution Sequence
1. **Dry-run**: Execute `runWorkspaceMigration({ ..., dryRun: true })`; resolve any reported `blockers`.
2. **Deploy indexes**: Deploy declared indexes on `workspaces`, `invitations`, and the five business collections during a maintenance window; verify index builds completed with zero duplicate-key errors.
3. **Apply backfill**: Execute `runWorkspaceMigration({ ..., dryRun: false, confirmApply: true })` (idempotent; safe to re-run if interrupted).
4. **Verify**: Re-run with `dryRun: true` and confirm `plan.createPersonalWorkspaces.length === 0`, `plan.createOrganizationWorkspaces.length === 0`, and all `plan.backfillBusinessRecords` counts are `0`.
5. **Enable production provisioning**: Set `WORKSPACE_INDEXES_READY=true` and `WORKSPACE_PROVISIONING_ENABLED=true` in production environment configuration and restart backend instances.

---

## 4. Rollback Strategy & Failure Handling

- **Provisioning / Index Failure Before Cutover**: Keep `WORKSPACE_PROVISIONING_ENABLED=false` and `WORKSPACE_INDEXES_READY=false`. Legacy sessions continue operating on Organization routes (`requireOrganizationMembership` / `requireWorkspaceContext` retain legacy fallback).
- **Partial Backfill Failure**: `runWorkspaceMigration` uses idempotent conditional writes (`workspace: null, organization: record.organization`). Re-running after resolving transient DB errors resumes from the remaining un-backfilled records without duplicating Workspaces.
- **Post-Cutover Emergency Rollback**:
  1. Set `WORKSPACE_PROVISIONING_ENABLED=false` to halt new Workspace provisioning immediately.
  2. Existing `ORGANIZATION` business records retain `organization: <orgId>`, so Organization-scoped reads/writes remain intact.
  3. Restore from pre-migration backup if `PERSONAL` records or Workspace documents must be reverted completely.
