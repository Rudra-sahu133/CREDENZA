# CREDENZA AI Developer Handoff

This document is a source-oriented handoff for any AI developer, including Claude. It is not tied to a particular provider. Read it with `PROJECT_CONTEXT.md` and `DEVELOPMENT_LOG.md`, then inspect the current code before proposing or making changes.

## Project identity and purpose

CREDENZA is a multi-tenant SaaS product for organizations to manage professionals, licenses, certificates, and professional learning. It has a Next.js frontend and a separate Express/MongoDB backend implemented as a modular monolith. Professionals, License, Certificate, and Course Management are implemented in the backend and frontend. Other product folders do not imply working features.

## Current status

- Foundation and Google authentication: implemented.
- Organization creation/onboarding, membership and invitation workflow, team view, active-organization resolution, and a minimal dashboard: implemented for current scope.
- Professionals backend and frontend: implemented. The project owner reports browser manual verification complete. This handoff audit did not repeat that testing, and detailed manual test results are not preserved in the repository.
- Licenses backend and frontend: implemented at `/api/licenses`; license reminders, notifications, and audit integration are not implemented.
- Certificates backend and frontend: implemented at `/api/certificates`; directory, filters, sorting, pagination, live expiry counts, create/edit/details/archive dialogs, role-aware actions, and Professional details integration are present.
- Courses backend and frontend: implemented at `/api/courses` and `/api/course-assignments`; catalog and professional enrollments are separate. Course catalog supports search, category/status filters, pagination, sorting, create/edit/details/archive. Assignments support course/professional/status filters, pagination, progress updates, completion dates/credits, cancellation, and retained history. Professional details shows assignment records.
- Phase 7 Phase 1 Workspace foundation, Phase 2 Checkpoints 1–4, Phase 4 Business Modules Integration, Phase 5 Frontend Experience, Phase 6 Invitation Inbox, and Phase 7 Workspace Migration Readiness are implemented across `backend/src/modules/workspaces/`, `backend/src/middleware/`, `backend/src/modules/auth/`, `backend/src/modules/invitations/`, the five business modules (`professionals`, `licenses`, `certificates`, `courses`, `course-assignments`), `frontend/`, and `docs/WORKSPACE_MIGRATION.md`. Business routes use `requireWorkspaceContext` and `workspace-scope`: `ORGANIZATION` Workspaces preserve `ACTIVE` Organization + `ACTIVE` Membership authorization and `ORG_ADMIN`/`OPERATIONS`/`STAFF` permissions, while `PERSONAL` Workspaces allow `PERSONAL_OWNER` full CRUD and archive/restore scoped to their own Workspace. Team and Invitation administration routes remain organization-only via `requireOrganizationMembership` (`403 ORGANIZATION_WORKSPACE_REQUIRED` for Personal). The Invitation Inbox (`GET /api/invitations/inbox`, `POST /api/invitations/inbox/:invitationId/accept`, `POST /api/invitations/inbox/:invitationId/reject`) is accessible from Personal Workspace for the authenticated user's verified email, preserves terminal `REJECTED` state and inactive-membership protection, and leaves the active Workspace unchanged on acceptance. Migration readiness adds an idempotent dry-run/backfill module (`workspace-backfill.js`) and operator runbook (`WORKSPACE_MIGRATION.md`). Index declarations are not deployed and Workspace schema `autoIndex` is disabled. Production provisioning requires both `WORKSPACE_PROVISIONING_ENABLED=true` and `WORKSPACE_INDEXES_READY=true`; both default false. No MongoDB connection, index deployment, migration, or backfill was performed.
- After Checkpoint 2, the focused Workspace suite passed 69/69 and the full backend suite passed 220/220 using the exact commands in `DEVELOPMENT_LOG.md`. Tests use schema validation, injected fake models/services, and local HTTP servers; no live MongoDB was used. Session helper recovery restores in-memory fields only; it cannot roll back a session-store write that may have partially succeeded. Frontend lint and TypeScript checks pass; frontend has no automated test runner.
- Frontend `npm.cmd run lint`, `npx.cmd tsc --noEmit`, and `npm.cmd run build -- --webpack`: passed for the current Courses implementation. The build ran in the OneDrive working tree and includes `/courses`. No browser verification was run.
- Frontend has no automated test runner or package test script.
- Earlier direct production builds in OneDrive failed with Windows `EPERM` removing generated `.next` content; the current direct build passed, but this does not establish that the intermittent file-lock issue is permanently resolved. See `DEVELOPMENT_LOG.md` for the prior temporary-snapshot workaround history.
- Live Google OAuth, real SMTP delivery, and live MongoDB Professionals persistence/index behavior have not been established by the current automated results.

## Repository layout

```text
root/
  docs/                         project context, log, and this handoff
  frontend/                     Next.js App Router application
    app/(auth)/login/           Google sign-in
    app/(auth)/onboarding/      organization onboarding
    app/dashboard/              minimal authenticated landing page
    app/organizations/select/   explicit active organization selection
    app/team/                   membership/invitation management UI
    app/invitations/accept/     invitation acceptance
    app/professionals/          Professionals directory and CRUD UI
    app/licenses/                License directory and workflows
    app/certificates/            Certificate directory and workflows
    app/courses/                 Course catalog and assignment workflows
    app/{compliance,notifications,audit-logs,billing,
         settings,super-admin}/  scaffolds only
    components/{layout,common,professionals,licenses,certificates,courses}/
    hooks/ lib/ services/ types/
  backend/                      independent Node/Express project
    src/config/                 validated environment and database setup
    src/modules/                auth, users, organizations, memberships,
                                 invitations, professionals, licenses, certificates,
                                 courses, course-assignments implemented; workspaces
                                 contains model, provisioning/access/context services,
                                 and authenticated API routes
    src/middleware/             auth, Origin, organization context, errors
    src/utils/                  app errors and request logging
    src/jobs/                   future jobs
    src/app.js src/server.js
  README.md .gitignore
```

Run `rg --files frontend` and `rg --files backend/src` for the exact current file list. Frontend and backend have separate package files/lockfiles. Do not create another architecture or duplicate existing services/components.

## Technology and configuration

Frontend manifest: Next.js 16.4.6, React/React DOM 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, ESLint 9.39.5. Backend manifest: Node.js `>=20.9.0`, Express 5.3.0, Mongoose 9.13.1, dotenv 18.0.10, cors 2.8.6, `google-auth-library` 11.3.4, `express-session` 1.19.0, `connect-mongo` 6.0.0, Nodemailer 10.6.2, Helmet 8.3.0, express-rate-limit 8.7.3.

Backend configuration is loaded/validated in `backend/src/config/env.js`; copy `.env.example` to `backend/.env`. Required values include `MONGODB_URI`; port defaults to 5000. Configure `FRONTEND_URL` and matching `CORS_ORIGIN`, Google OAuth client ID/secret/callback, and `SESSION_SECRET` (at least 32 characters) for sign-in. Production URLs must use HTTPS. SMTP settings are needed for production invitations. Frontend uses `NEXT_PUBLIC_API_BASE_URL` from `frontend/.env.example`, defaulting to `http://localhost:5000`. Never read, print, or copy secret values into source/docs/log output.

Commands:

```powershell
cd frontend; npm install; npm run dev
cd frontend; npm run lint; npx tsc --noEmit; npm run build
cd backend; npm install; npm run dev
cd backend; npm test
```

On this Windows OneDrive workspace, earlier direct Next.js production builds failed with `EPERM` removing `frontend/.next/static/BpeQukSzVs5JMeBkDuZOZ`; a prior isolated temporary snapshot build passed outside OneDrive. The current Certificates change's direct production build also passed, so the issue is intermittent and not proven resolved. The health API is `GET /api/health` on port 5000, but it does not verify MongoDB/OAuth/SMTP.

Backend request hardening: Helmet runs before backend routes. General API limit is 300 per 15 minutes per IP. OAuth start and callback each allow 60 requests per 15 minutes per IP. Invitation acceptance and organization creation share a 20-request per 15-minute IP limit with `skipSuccessfulRequests: true` and a 2xx-only success predicate, so all non-2xx responses count. `createApp({ rateLimitOptions })` can override values for tests. The express-rate-limit default store is in-memory and per process/instance; do not treat it as a distributed limit. Frontend headers are set in `next.config.ts`; CSP is report-only, not enforced. Backend tests preload safe env defaults from `src/config/preload-env.js` only when unset.

## Implemented functionality and API contract

API prefix is `/api`; Express registers routes in `backend/src/app.js`.

Workspace endpoints are mounted at `/api/workspaces`. `GET /` lists active memberships and active organizations, plus Personal Workspace state. For an unprovisioned Organization Workspace, the list uses `workspaceExists: false`, `workspaceId: null`, `status: NOT_PROVISIONED`, and a deterministic `targetWorkspaceId`; availability shows `PROVISIONING_DISABLED` when production readiness is off. `GET /current` resolves explicit session context and does not fall back on stale workspace-aware sessions; it initializes Personal for uninitialized workspace-aware sessions and upgrades legacy organization context. `POST /personal/ensure` and `POST /active` require the configured Origin and save session context only after final authorization. The latter accepts only `workspaceId`; Personal ensure accepts no body.

| Method/path | Access and behavior |
| --- | --- |
| `GET /api/health` | Public HTTP process health. |
| `GET /api/auth/google`, `GET /api/auth/google/callback` | Google OAuth start/callback; requires OAuth configuration. |
| `GET /api/auth/me` | Authenticated safe user projection. |
| `POST /api/auth/logout` | Exact configured-Origin check; clears/destroys session, including absent/expired session. |
| `GET /api/organizations/current` | Authenticated current organization/membership or no-membership result. |
| `GET /api/organizations/available` | Caller's active organization choices. |
| `POST /api/organizations/active` | Verifies caller active membership and stores selected org in server session. |
| `POST /api/organizations` | Authenticated onboarding; accepts name/industry only; refuses any existing membership record. |
| `GET /api/memberships` | Active organization member list. |
| `PATCH /api/memberships/:membershipId/role`, `PATCH /api/memberships/:membershipId/status` | ORG_ADMIN-only member administration with last active admin protection. |
| `POST /api/invitations`, `GET /api/invitations` | ORG_ADMIN invitation create/list for active org. |
| `POST /api/invitations/:invitationId/resend`, `POST /api/invitations/:invitationId/revoke` | ORG_ADMIN pending invite operations. |
| `POST /api/invitations/accept` | Authenticated user with verified matching email accepts invite token. |
| `GET /api/professionals` | Any active org member; search, status, pagination, allowlisted sorting. |
| `POST /api/professionals` | ORG_ADMIN or OPERATIONS create. |
| `GET /api/professionals/:professionalId` | Any active org member read. |
| `PATCH /api/professionals/:professionalId` | ORG_ADMIN or OPERATIONS edit. |
| `DELETE /api/professionals/:professionalId` | ORG_ADMIN archive; status becomes INACTIVE; repeated archive returns the current inactive record. |
| `POST /api/professionals/:professionalId/restore` | ORG_ADMIN-only restore; repeated restore of ACTIVE record succeeds; duplicate employee ID returns 409. |
| `GET /api/licenses` | Active organization member; search, professionalId, status and expiryState filters, pagination, allowlisted sort; INACTIVE excluded by default. |
| `POST /api/licenses` | ORG_ADMIN or OPERATIONS; active same-organization Professional required. |
| `GET /api/licenses/:licenseId` | Any active organization member, tenant-scoped. |
| `PATCH /api/licenses/:licenseId` | ORG_ADMIN or OPERATIONS; allowlisted fields; cannot change tenant/professional or archive. |
| `POST /api/licenses/:licenseId/renew` | ORG_ADMIN or OPERATIONS; atomic expiry compare-and-update and renewal-history append. |
| `DELETE /api/licenses/:licenseId` | ORG_ADMIN only; idempotent soft archive. |
| `GET /api/certificates` | Active organization member; search, professional/status/expiry filters, pagination (default 20, max 100), allowlisted sorting; ACTIVE by default. |
| `POST /api/certificates` | ORG_ADMIN/OPERATIONS create; organization, actor, and Professional tenant membership are verified server-side. |
| `GET /api/certificates/:certificateId` | Active organization member; tenant-scoped detail. |
| `PATCH /api/certificates/:certificateId` | ORG_ADMIN/OPERATIONS update; archived certificates are read-only. |
| `DELETE /api/certificates/:certificateId` | ORG_ADMIN soft archive; idempotent for already archived records. |
| `GET /api/courses` | Active organization member; search/category/status, pagination (default 20, max 100), allowlisted sorting; ACTIVE by default. |
| `POST /api/courses` | ORG_ADMIN/OPERATIONS create catalog course. |
| `GET /api/courses/:courseId` | Active member, tenant-scoped course details. |
| `PATCH /api/courses/:courseId` | ORG_ADMIN/OPERATIONS update; archived course is read-only. |
| `DELETE /api/courses/:courseId` | ORG_ADMIN soft archives; assignments remain. |
| `GET /api/course-assignments` | Active member; filter by `courseId`, `professionalId`, and status; paginate and sort. Default excludes CANCELLED. |
| `POST /api/course-assignments` | ORG_ADMIN/OPERATIONS assignment create; verifies Course and Professional belong to active org. |
| `GET /api/course-assignments/:assignmentId` | Active member, tenant-scoped assignment detail/history. |
| `PATCH /api/course-assignments/:assignmentId` | ORG_ADMIN/OPERATIONS update status/progress/dates/credits/notes; terminal history is read-only. |
| `DELETE /api/course-assignments/:assignmentId` | ORG_ADMIN/OPERATIONS cancel an open assignment; record is retained and cancellation is idempotent. |

Certificate fields: `organization`, `professional`, `certificateName`, optional `certificateNumber`, `issuingOrganization`, `issueDate`, optional `expiryDate`, optional `description`, `status`, `createdBy`, `updatedBy`, timestamps. Date-only values use UTC. A partial unique `{ organization, professional, certificateNumber }` index applies when a number exists. Expiry state is computed at request time: EXPIRED before today, DUE_SOON today through day 30, VALID after day 30, and NO_EXPIRY when absent. All active roles read; ORG_ADMIN/OPERATIONS create/edit; ORG_ADMIN alone archives.

Course fields: Organization, name, optional unique-within-org code, provider, description, category, available credits, optional paired duration/unit, ACTIVE/INACTIVE status, actor references, timestamps. CourseAssignment fields: Organization, Course, Professional, status, assigned/start/completion dates, earned credits, notes, internal `isOpen` marker, cancellation timestamp, actors, timestamps. A partial unique `{ organization, course, professional }` index with `isOpen: true` permits only one nonterminal assignment at a time. Completion/cancellation closes the assignment and retains it as history; a later attempt can be created. Completion requires a date; date ordering and `creditsEarned <= course.creditsAvailable` are enforced. A course credit reduction below credits already earned returns conflict. All active roles read; ORG_ADMIN/OPERATIONS create/edit courses and manage assignments; ORG_ADMIN archives catalog courses.

The License frontend supports search, professional/status/expiry filters, allowlisted sorting, pagination, live expiry count cards, create/edit/details/renew/archive dialogs, renewal history, role-aware controls, and UTC-safe date-only display/edit. The Certificate frontend supports search, professional/status/expiry filters, sorting, pagination, API-based expiry count cards, create/edit/details/archive dialogs, and role-aware controls. The Courses frontend uses catalog/assignment tabs, provides course and professional selectors, status/date/credit progress controls, assignment cancellation confirmation, filters, pagination, and role-aware actions. Professional details includes related license, certificate, and course assignment lists. The Professionals UI also supports profession enum selection/filter/display and ORG_ADMIN restore confirmation.

Dashboard, Team, Professionals, Licenses, Certificates, and Courses render within the shared `AppShell`; sidebar order is Overview, Professionals, Licenses, Certificates, Courses, Team, and active state is derived from the current pathname. The latest Courses change passed lint, TypeScript, and production build; no browser verification was run.

For precise response/error shapes and implementation, use the route/controller/service source rather than inferring behavior from this summary.

## Models and relationships

- `User`: unique Google ID and normalized email, name, optional picture, verified-email flag, timestamps.
- `Workspace` (foundation only): `type` PERSONAL/ORGANIZATION; `status` PROVISIONING/ACTIVE/INACTIVE; `ownerUserId` for PERSONAL or `organizationId` for ORGANIZATION; timestamps. Conditional ownership validation and typed partial unique indexes are declared, not deployed. The module is not loaded by application startup.
- `Organization`: name, normalized unique slug, industry, creator User, status, lease fields, timestamps; unique slug and creator indexes.
- `Membership`: User + Organization, role (`ORG_ADMIN`, `OPERATIONS`, `STAFF`), status, join date; unique User/Organization compound index.
- `Invitation`: Organization, normalized email, offered role, hash-only token, inviter User, status/expiry/acceptance; partial unique pending organization/email index.
- `Professional`: immutable Organization, first/last name, optional email/phone/jobTitle/department/employeeId, optional profession (`CPA`, `ATTORNEY`, `OTHER`, default null), status, creator/updater User, timestamps; org/status and partial unique org/employeeId indexes.
- `License`: immutable Organization and Professional references; normalized type/number/authority/jurisdiction; UTC date-only issue/expiry; ACTIVE/PENDING_RENEWAL/INACTIVE status; up to 100 renewal subdocuments; creator/updater User references and timestamps. Indexes support organization/professional, organization/status/expiry, and partial unique organization/jurisdiction/type/number.
- `Certificate`: immutable Organization and Professional references; required name, issuer, issue date; optional uppercase certificate number, expiry date, and description; ACTIVE/INACTIVE archive status; creator/updater User references and timestamps. Indexes support organization/status/expiry, organization/professional, and partial unique organization/professional/number when present.
- `Course`: immutable Organization reference; name, optional code/provider/description/category, available credits, optional paired duration/unit, ACTIVE/INACTIVE status, actors, timestamps. Organization/status/name and organization/category indexes; partial unique organization/code index when code exists.
- `CourseAssignment`: immutable Organization/Course/Professional references; status, assigned/start/completion dates, credits earned, notes, internal isOpen marker, cancellation date, actors, timestamps. Indexes support organization/professional/status/date and organization/course/status/date; partial unique organization/course/professional for `isOpen: true`.
- Session data: Mongo-backed `credenza_sessions` collection, including authenticated user and active org context; not a domain Mongoose model.

Users relate to organizations through memberships. Organizations own invitations, professionals, licenses, certificates, courses, and course assignments. Each license/certificate references a professional within the same tenant; each course assignment links same-tenant course and professional. Professional, License, Certificate, Course, and CourseAssignment IDs are tenant-scoped; foreign-org IDs are indistinguishable from missing records. Membership permits future multi-organization participation, but self-service onboarding currently rejects users with any membership record.

License expiry fields are computed at response time, not persisted: `EXPIRED` when expiry date is before today UTC, `DUE_SOON` today through 30 days inclusive, otherwise `VALID`; `daysUntilExpiry` is an integer and negative for expired records. The threshold/date rules are centralized in `services/license-expiry.js` and accept an injected clock.

Certificate expiry fields are likewise computed at response time: `NO_EXPIRY` with no date, `EXPIRED` before today UTC, `DUE_SOON` today through 30 days inclusive, otherwise `VALID`. Certificate date inputs are validated as `YYYY-MM-DD` and stored at UTC midnight.

Course assignments transition from NOT_STARTED to IN_PROGRESS, COMPLETED, or CANCELLED; IN_PROGRESS can become COMPLETED or CANCELLED. Completion requires a date, date ordering is validated, and earned credits cannot exceed available course credits. Completed and cancelled assignments are terminal, read-only history. Their `isOpen` marker becomes false, releasing the partial unique constraint so a later attempt can be recorded. Course credit reductions below any already-earned credits return 409.

## Authentication, authorization, and tenant rules

Google auth in `backend/src/modules/auth/` validates state, nonce, PKCE and verified identity, rotates the session after login, and exposes only safe user data. `frontend/hooks/use-auth.ts` and service modules use credentialed requests. Missing/expired sessions are handled as unauthenticated in the frontend; logout remains idempotent.

For organization-scoped endpoints, middleware resolves the user from the server session, obtains `activeOrganizationId` from the server-side session, and validates an ACTIVE membership plus ACTIVE organization. If exactly one active membership exists and context is absent, the middleware may establish it; if multiple exist, selection is required. The frontend can submit an organization ID only to the selection endpoint, where the server checks membership before saving it. Never trust request-body organization, user, owner, or role values.

The new Workspace access service is not currently called by routes. It verifies a PERSONAL owner as `PERSONAL_OWNER`, or an ORGANIZATION Workspace through its exact Organization mapping, current Organization status, and the caller's ACTIVE Membership. Current business modules still use Organization scope and do not accept Workspace IDs.

Unsafe API requests require exact configured frontend Origin; credentialed CORS is restricted to configured origin. Backend authorization is authoritative. Professionals access: ORG_ADMIN read/create/edit/archive/restore; OPERATIONS read/create/edit; STAFF read only. License/Certificate access: all active members read, ORG_ADMIN/OPERATIONS create/edit (License also renew), ORG_ADMIN archives. Courses/assignments: all active roles read; ORG_ADMIN/OPERATIONS create/edit courses and manage assignments; ORG_ADMIN archives courses. Profession filtering accepts the profession enum. Archive and restore are idempotent for records already in their target state; restore duplicate employee IDs return 409. Current invitation and membership administration is ORG_ADMIN-only. No complete cross-module RBAC or Platform Super Admin implementation exists.

License permissions: all active members may read; ORG_ADMIN and OPERATIONS may create, edit, and renew; only ORG_ADMIN may archive. The backend enforces these permissions.

Certificate permissions: all active members may read; ORG_ADMIN and OPERATIONS may create and edit; only ORG_ADMIN may archive. Certificates are organization-scoped and must reference a Professional in that same organization. Date-only issue/expiry values are UTC calendar dates; expiry states are computed by the backend, not stored. The frontend Professional details view includes related certificate rows from the certificates API.

Course permissions: all active members read; ORG_ADMIN and OPERATIONS create/edit courses and manage assignment progress/cancellation; only ORG_ADMIN archives courses. Assignments must reference a course and professional in the active organization. No assignment is physically deleted; DELETE means cancellation of nonterminal work. Staff cannot mutate course or assignment data.

Invitation acceptance requires `emailVerified === true` and normalized email equality with invitation address. The invite role comes from the stored invitation, not the request. Token values are hashed in MongoDB and must not appear in application logs. Development outbox is allowed only for development; production needs SMTP and reports delivery unavailable when not configured. `.local-mail` files contain sensitive links.

## Development conventions and warnings

1. Read all three docs, then inspect source before editing; documentation can lag code.
2. Compare claims against current package manifests, route registration, validators, middleware, service queries, models, and tests.
3. Preserve existing uncommitted user changes. Inspect `git status` and diffs before modifying files.
4. Follow the modular monolith and existing module conventions. Keep frontend and backend separate. Avoid duplicating API clients or UI patterns.
5. Tenant filters and authorization belong on the backend for every read/write; frontend hiding is not security.
6. Do not add business features outside the authorized phase. Scaffold folders are not implementations.
7. Run only relevant checks and report exact commands/results. Distinguish fake-model tests from live MongoDB; distinguish production build from lint/typecheck and browser verification.
8. Update all relevant documentation after completed work, distinguishing implemented, partial, and planned status.
9. Never expose secrets, cookies, OAuth tokens, invitation tokens, `.env` content, or private outbox files.
10. Ask before major architectural changes, dependency additions, destructive file operations, or expanding the approved scope.
11. Do not commit or push unless explicitly requested.

## Next priorities

Phase 3 Professionals, Phase 4 License, Phase 5 Certificate, and Phase 6 Courses backend/frontend are represented in source. Phase 2 Checkpoints 1–2 provide context services and backend Workspace APIs, but they are not integrated into OAuth, organization middleware, frontend routing, or business-module tenancy. Checkpoint 3 and later integration remain outstanding, as do the Organization creator-index decision and an approved migration/index deployment plan. Current backend suite and frontend checks are listed above and in `DEVELOPMENT_LOG.md`. Real MongoDB persistence/index validation and manual Course/Certificate/License browser verification remain outstanding. Never run migrations or index deployment automatically. Do not infer that business modules are Workspace-scoped.

For further data on verification, known limitations, and phase chronology, see `DEVELOPMENT_LOG.md`; for detailed architecture and endpoint summary, see `PROJECT_CONTEXT.md`.
