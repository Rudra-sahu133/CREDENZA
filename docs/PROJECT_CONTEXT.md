# CREDENZA Project Context

## Product overview

CREDENZA is a multi-tenant SaaS application for organizations to manage professionals, licenses, certificates, and professional learning. Compliance activities, notifications, and audit history are planned. The product goal is organization-scoped credential and workforce oversight with clear access boundaries. Professionals, Licenses, Certificates, and Courses/Assignments are implemented in the backend and frontend.

## Current status

**Implemented:** project foundation; Google sign-in and session lifecycle; organization onboarding and context selection; membership and invitation workflows; team management; Professionals backend and frontend, including profession and restore UI; Licenses backend and frontend; Certificates backend and frontend; shared organization-scoped Course catalog and separate Professional CourseAssignment workflow.

**Workspace foundation, middleware, OAuth, frontend, business-module, inbox, and migration readiness (Phases 1–7):** a first-class Workspace model and injected provisioning/access/context services define PERSONAL and ORGANIZATION workspaces. Phases 1–6 add server-controlled session context helpers, authenticated Workspace APIs (`/api/workspaces`), Workspace-aware `requireOrganizationMembership` (for organization-only team/invitation routes) and `requireWorkspaceContext` (for business modules), Google OAuth Personal Workspace default provisioning, frontend Workspace types/services/`AppShell` switcher, Personal + Organization business CRUD (`PERSONAL_OWNER` vs `ORG_ADMIN`/`OPERATIONS`/`STAFF`), and an Invitation Inbox (`/api/invitations/inbox`). Phase 7 adds an idempotent dry-run/backfill module (`workspace-backfill.js`) and migration runbook (`docs/WORKSPACE_MIGRATION.md`). Workspace indexes are declared (`autoIndex: false`) but not deployed; no MongoDB connection, index deployment, migration, or Workspace backfill was performed.

**Read-only Super Admin Control Center:** `/api/super-admin/*` (`overview`, `organizations`, `organizations/:id`, `users`, `users/:id`, `activity`) and `/super-admin/{dashboard,organizations,users,activity}` are gated server-side by `requireSuperAdmin` using `SUPER_ADMIN_EMAILS` (default empty; requires verified email). Access is logged as `SUPER_ADMIN_ACCESS`; no platform mutation endpoints exist.

**Planned:** license/certificate/course reminders and audit integration; compliance, notifications, audit logs, billing, platform Super Admin workflows, and broader user administration. Directories for those modules are scaffolding only.

Manual Professionals browser verification is reported complete by the project owner for this audit. Detailed browser test cases/results are not included in the repository and were not independently repeated during this documentation audit. See `DEVELOPMENT_LOG.md` for automated checks and build limitations.

## Technology stack

Versions below are pinned in the respective package manifests.

| Area | Stack |
| --- | --- |
| Frontend | Next.js 16.4.6 App Router, React/React DOM 19.3.1, TypeScript 6.0.3 |
| Styling and lint | Tailwind CSS 4.3.5, `@tailwindcss/postcss` 4.3.5, ESLint 9.39.5, `eslint-config-next` 16.4.6 |
| Backend | Node.js ES modules (engines `>=20.9.0`), Express 5.3.0 |
| Persistence | MongoDB and Mongoose 9.13.1 |
| Authentication/session | `google-auth-library` 11.3.4, `express-session` 1.19.0, `connect-mongo` 6.0.0 |
| Configuration and services | dotenv 18.0.10, cors 2.8.6, Nodemailer 10.6.2, Helmet 8.3.0, express-rate-limit 8.7.3 |

Frontend and backend are separate projects, each with its own `package.json`, lockfile, and commands. The backend is a modular monolith: modules run in one Express application and deployment, not as microservices.

## Architecture and tenancy

- Next.js App Router frontend calls the Express JSON API under `/api`.
- Express modules separate models, routes, controllers, services, validators, and tests where implemented.
- MongoDB stores application data via Mongoose. Express sessions are stored in MongoDB's `credenza_sessions` collection when authentication is configured.
- Organization-owned data belongs to one organization. The server resolves the authenticated user from the session and verifies an active membership in the server-side `activeOrganizationId` context for organization-scoped requests.
- If a session has no selected organization and the user has exactly one active membership, middleware establishes that organization context server-side. With multiple active memberships the API requires an explicit selection. The selection endpoint verifies active membership before storing context. Client-supplied organization IDs and role values are never authorization evidence.
- All Professionals queries, counts, reads, updates, and archives constrain by the resolved organization. A foreign-organization record ID is returned as not found.
- Membership supports multiple organizations per user, but self-service organization creation is currently limited: any existing membership record, including inactive, blocks creating an organization. The Organization `createdBy` unique index also enforces one created organization per user.
- Business modules (Professionals, Licenses, Certificates, Courses, Course Assignments) use `requireWorkspaceContext` and `workspace-scope` to scope every query and mutation to the active Workspace (`PERSONAL` via `{ workspace, organization: null }`, `ORGANIZATION` via `{ organization }`), preserving legacy and pre-migration organization records. Team (`/api/memberships`) and Invitations (`/api/invitations`) remain organization-only via `requireOrganizationMembership`, denying Personal Workspaces (`403 ORGANIZATION_WORKSPACE_REQUIRED`). Production provisioning is denied unless both `WORKSPACE_PROVISIONING_ENABLED=true` and `WORKSPACE_INDEXES_READY=true` are explicitly configured. Both default to `false`; index readiness is an operator attestation, not inferred from schema declarations or connectivity. Workspace schema `autoIndex` is false.

## Roles and permissions

Membership role values are `ORG_ADMIN`, `OPERATIONS`, and `STAFF`. There is no implemented Platform Super Admin role/panel and no complete application-wide RBAC system.

| Current action | ORG_ADMIN | OPERATIONS | STAFF |
| --- | --- | --- | --- |
| Read Professionals in active organization | Yes | Yes | Yes |
| Create or edit Professionals | Yes | Yes | No |
| Archive Professionals | Yes | No | No |
| Restore Professionals | Yes | No | No |
| List organization members | Yes | Yes | Yes |
| Invite, resend/revoke invitations | Yes | No | No |
| Change member role/status | Yes | No | No |
| Read licenses in active organization | Yes | Yes | Yes |
| Create, edit, renew licenses | Yes | Yes | No |
| Archive licenses | Yes | No | No |
| Read certificates in active organization | Yes | Yes | Yes |
| Create or edit certificates | Yes | Yes | No |
| Archive certificates | Yes | No | No |
| Read courses and course assignments | Yes | Yes | Yes |
| Create/edit courses and manage assignments | Yes | Yes | No |
| Archive courses | Yes | No | No |

These permissions are enforced by backend middleware/routes. Frontend action visibility is only a usability aid. Membership role/status administration uses a database-backed organization lease to protect the last active ORG_ADMIN during concurrent changes.

## Authentication and organization onboarding

Implemented Google OAuth/OIDC authorization-code flow requests `openid`, `email`, and `profile`, uses PKCE S256, one-time state and nonce in the pre-auth server session, verifies token audience/nonce and verified identity, and creates or resolves the User by Google identity. The session ID is regenerated after login; session cookies are HTTP-only and configured for local or secure production use. `GET /api/auth/me` returns a safe user projection. `POST /api/auth/logout` checks the configured frontend Origin and destroys/clears an existing, expired, or absent session without treating missing authentication as a failure.

After sign-in the frontend resolves organization state from backend APIs. No membership means onboarding; one active membership can become the current organization; multiple active memberships without context lead to organization selection; inactive/stale context produces a recoverable message or selection route. The backend derives organization creator and initial `ORG_ADMIN` from the authenticated user. Organization and provisioning membership creation use ordered writes and compensating cleanup, so standalone MongoDB does not require transaction support.

Invitations are created by active ORG_ADMIN members. Tokens are random, stored as hashes, and expire after seven days. Acceptance requires an authenticated Google identity with verified email matching the invite address, then creates membership with the invited role and sets active organization in server-side session context. Invitation acceptance and membership administration use a database-backed expiring lease. Development can write invitation messages to `backend/.local-mail/`; this is limited to development and those files contain sensitive links. Production delivery requires configured SMTP; unavailable delivery is not reported as success.

## Implemented database collections and relationships

- **User**: `googleId` (required, immutable, unique), `name`, normalized unique `email`, optional `picture`, `emailVerified`, timestamps.
- **Workspace (foundation only)**: immutable `type` (`PERSONAL`, `ORGANIZATION`), `ownerUserId` User reference, `organizationId` Organization reference, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), and timestamps. Conditional validation requires exactly the reference for the selected type. Declared partial unique indexes specify one Personal Workspace per User and one Organization Workspace per Organization; each filter includes both type and BSON ObjectId reference type. `{ type, status }` is a lookup index. These are schema declarations only: the model is not imported at app startup, and no index deployment or data migration/backfill has occurred.
- **Organization**: `name`, unique normalized `slug`, optional `industry`, immutable `createdBy` User reference, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), internal membership-mutation lock fields, timestamps. Unique indexes exist for `slug` and `createdBy`.
- **Membership**: immutable User and Organization references, `role`, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), `joinedAt`, timestamps. Unique `{ user, organization }` index and organization/status/role lookup index.
- **Invitation**: immutable Organization reference, normalized invite email, offered role, `tokenHash` (unique and excluded from normal projection), immutable inviter User reference, status (`PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`), expiry/acceptance dates, timestamps. Partial unique `{ organization, email }` index for pending invitations.
- **Professional**: immutable required Organization reference; required trimmed first/last names; optional normalized email, phone, job title, department, uppercase employee ID; optional `profession` (`CPA`, `ATTORNEY`, `OTHER`, default `null`); status (`ACTIVE`, `INACTIVE`, default `ACTIVE`); User references `createdBy` and `updatedBy`; timestamps. Indexes `{ organization, status }` and partial unique `{ organization, employeeId }` for string employee IDs. Same employee ID can occur in different organizations.
- **License** (`backend/src/modules/licenses/models/license.model.js`): immutable Organization and Professional references; required trimmed `licenseType`, uppercase `licenseNumber`, trimmed `issuingAuthority`, uppercase `jurisdiction`; UTC date-only `issueDate` and `expiryDate` with expiry on/after issue; status (`ACTIVE`, `PENDING_RENEWAL`, `INACTIVE`); up to 100 renewal subdocuments (`previousExpiryDate`, `newExpiryDate`, `renewedAt`, `renewedBy`, optional notes); creator/updater User references; timestamps. Indexes `{ organization, professional }`, `{ organization, status, expiryDate }`, and partial unique `{ organization, jurisdiction, licenseType, licenseNumber }`. Duplicate identifiers are unique within an organization, not across organizations.
- **Certificate** (`backend/src/modules/certificates/models/certificate.model.js`): immutable Organization and Professional references; required trimmed `certificateName` and `issuingOrganization`; optional trimmed uppercase `certificateNumber`; required UTC date-only `issueDate`; optional UTC date-only `expiryDate`; optional description; status (`ACTIVE`, `INACTIVE`) for soft archive; immutable creator and updater User references; timestamps. Indexes `{ organization, status, expiryDate }`, `{ organization, professional }`, and partial unique `{ organization, professional, certificateNumber }` when a number is present. Duplicate numbers are prevented for the same professional in the same organization; another organization or professional may reuse the number.
- **Course** (`backend/src/modules/courses/models/course.model.js`): immutable Organization reference; required trimmed `name`; optional normalized uppercase `code`, provider, description, and category; non-negative `creditsAvailable`; optional paired `duration`/`durationUnit` (`HOURS`, `DAYS`, `WEEKS`, `MONTHS`); status (`ACTIVE`, `INACTIVE`); creator/updater User references; timestamps. Indexes support organization/status/name and organization/category; partial unique `{ organization, code }` applies when code is present.
- **CourseAssignment** (`backend/src/modules/course-assignments/models/course-assignment.model.js`): immutable Organization, Course, and Professional references; status (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`); UTC date-only `assignedAt`, optional `startDate` and `completionDate`; non-negative `creditsEarned`; optional notes; internal `isOpen` uniqueness marker and `cancelledAt`; creator/updater User references; timestamps. Indexes support organization/professional/status/date and organization/course/status/date. A partial unique `{ organization, course, professional }` index where `isOpen: true` prevents overlapping nonterminal assignments. Completion and cancellation close an assignment; the record remains as history and a later attempt is allowed.
- **Session**: managed by `connect-mongo` in `credenza_sessions`; includes authentication and server-side active organization context. This is infrastructure state, not a Mongoose domain model.

Relationships: User-to-Organization is many-to-many through Membership. The isolated Workspace foundation models PERSONAL ownership directly through `ownerUserId` and ORGANIZATION workspaces through `organizationId`; Organization and Membership remain unchanged. Existing organization-owned data continues to reference Organization directly. The future matching Workspace/Organization ID mapping has not been backfilled. Organization owns Professionals, Licenses, Certificates, Courses, CourseAssignments, and Invitations. Each License/Certificate references a Professional in its same organization. Each CourseAssignment links a Course and Professional within that same Organization. Assignment history is retained after cancellation and completion. Credential/learning records retain creator/updater User references.

Organization onboarding and invitation acceptance do not require MongoDB transactions. They use provisioning states and compensating writes; cleanup failure is surfaced as an operational error and may require repair. Last-admin coordination is an expiring lease on the Organization document, not an in-process lock.

## API architecture and implemented endpoints

The API has a `/api` prefix and currently no version segment. JSON errors use centralized error handling. CORS permits the configured frontend origin with credentials; unsafe browser requests validate the exact configured frontend Origin.

| Method and path | Access and behavior |
| --- | --- |
| `GET /api/health` | Public process health response; does not prove database or OAuth availability. |
| `GET /api/auth/google` | Starts Google sign-in when configured. |
| `GET /api/auth/google/callback` | Validates OAuth response, establishes session, redirects to frontend. |
| `GET /api/auth/me` | Authenticated safe user projection. |
| `POST /api/auth/logout` | Exact-Origin checked; idempotently destroys/clears session. |
| `GET /api/organizations/current` | Authenticated current organization/membership or explicit no-membership result; ambiguous context returns a conflict. |
| `GET /api/organizations/available` | Authenticated list of caller's active organization choices and membership-existence state. |
| `POST /api/organizations/active` | Authenticated, Origin-checked; verifies caller's active membership before selecting session context. |
| `POST /api/organizations` | Authenticated, Origin-checked; accepts organization name/industry only, derives creator and ORG_ADMIN server-side, rejects any existing membership. |
| `GET /api/workspaces` | Authenticated accessible Workspace list. Organizations require active Membership and Organization. Missing Workspace documents are marked `workspaceExists: false` and `NOT_PROVISIONED`, with deterministic `targetWorkspaceId`; they are not represented as existing. Availability reports when production provisioning is disabled. |
| `GET /api/workspaces/current` | Authenticated active context resolution. Validates explicit Workspace sessions; initializes Personal for uninitialized workspace-aware sessions; upgrades valid legacy organization context; legacy single-membership fallback is retained here. Stale explicit context does not fall back. |
| `POST /api/workspaces/personal/ensure` | Authenticated, Origin-checked, empty body; provisions/resolves the caller's Personal Workspace, authorizes it, then saves Workspace session fields. |
| `POST /api/workspaces/active` | Authenticated, Origin-checked; accepts only `workspaceId`, validates access or validates Organization membership before provisioning, resolves final access, then saves session context. |
| `GET /api/memberships` | Active member lists safe membership projections for current organization. |
| `PATCH /api/memberships/:membershipId/role` | Active ORG_ADMIN changes role; last active admin protected. |
| `PATCH /api/memberships/:membershipId/status` | Active ORG_ADMIN changes status; last active admin protected. |
| `POST /api/invitations` | Active ORG_ADMIN creates invitation with email and role. |
| `GET /api/invitations` | Active ORG_ADMIN lists current-organization invitations. |
| `POST /api/invitations/:invitationId/resend` | Active ORG_ADMIN rotates token/expiry and resends pending invite. |
| `POST /api/invitations/:invitationId/revoke` | Active ORG_ADMIN revokes pending invite. |
| `POST /api/invitations/accept` | Authenticated verified-email user accepts matching token; sets active organization context. |
| `GET /api/professionals` | Active member; search, `ACTIVE` default filter (`INACTIVE`/`ALL` supported), page/limit (default 20, max 100), allowlisted sort. |
| `POST /api/professionals` | Active ORG_ADMIN/OPERATIONS creates a professional; tenant and actor are server-derived. |
| `GET /api/professionals/:professionalId` | Active member reads only within current organization. |
| `PATCH /api/professionals/:professionalId` | Active ORG_ADMIN/OPERATIONS updates allowlisted profile fields in current organization. |
| `DELETE /api/professionals/:professionalId` | Active ORG_ADMIN archives (sets INACTIVE); no permanent deletion. |
| `POST /api/professionals/:professionalId/restore` | Active ORG_ADMIN restores an INACTIVE professional; repeated calls on an ACTIVE record succeed idempotently. Duplicate employee ID returns 409. |
| `GET /api/licenses` | Active organization member; search, professional filter, status/expiry-state filters, page/limit (default 20, max 100), allowlisted sorting; excludes INACTIVE by default and includes basic same-tenant professional info. |
| `POST /api/licenses` | Active ORG_ADMIN/OPERATIONS creates a license for an ACTIVE professional in the current organization. |
| `GET /api/licenses/:licenseId` | Active organization member reads only within current organization. |
| `PATCH /api/licenses/:licenseId` | Active ORG_ADMIN/OPERATIONS updates allowlisted fields; cannot change organization/professional or archive. |
| `POST /api/licenses/:licenseId/renew` | Active ORG_ADMIN/OPERATIONS atomically appends renewal history, updates expiry, and sets ACTIVE; stale/concurrent or archived renewal returns 409. |
| `DELETE /api/licenses/:licenseId` | Active ORG_ADMIN soft archives to INACTIVE; idempotent. |
| `GET /api/certificates` | Active organization member; search, professional, status, expiry-state filters, pagination (default 20, max 100), allowlisted sorting; ACTIVE by default. |
| `POST /api/certificates` | Active ORG_ADMIN/OPERATIONS creates a certificate for a Professional in the current organization. |
| `GET /api/certificates/:certificateId` | Active organization member reads only within current organization. |
| `PATCH /api/certificates/:certificateId` | Active ORG_ADMIN/OPERATIONS updates allowlisted fields; archived certificates are read-only. |
| `DELETE /api/certificates/:certificateId` | Active ORG_ADMIN soft archives to INACTIVE; repeated archive is idempotent. |
| `GET /api/courses` | Active organization member; search, category/status filters, pagination (default 20, max 100), allowlisted sorting; ACTIVE by default. |
| `POST /api/courses` | Active ORG_ADMIN/OPERATIONS creates a catalog course; tenant and actor are server-derived. |
| `GET /api/courses/:courseId` | Active organization member reads a tenant-scoped course. |
| `PATCH /api/courses/:courseId` | Active ORG_ADMIN/OPERATIONS updates allowlisted course fields; archived courses are read-only. Credits cannot be reduced below earned assignment credits. |
| `DELETE /api/courses/:courseId` | Active ORG_ADMIN soft archives a course; assignment history is retained. |
| `GET /api/course-assignments` | Active organization member lists assignments; filters by course, professional, and status; page/limit and allowlisted sorting. Default includes non-cancelled history. |
| `POST /api/course-assignments` | Active ORG_ADMIN/OPERATIONS assigns an active same-organization course to a same-organization professional. |
| `GET /api/course-assignments/:assignmentId` | Active organization member reads tenant-scoped assignment history. |
| `PATCH /api/course-assignments/:assignmentId` | Active ORG_ADMIN/OPERATIONS advances allowed progress and records dates/credits; completed/cancelled history is read-only. |
| `DELETE /api/course-assignments/:assignmentId` | Active ORG_ADMIN/OPERATIONS safely cancels an open assignment without deleting its history; repeated cancellation is idempotent. |

Professionals list sorting is limited to `firstName`, `lastName`, `createdAt`, and `status`; optional profession filtering accepts `CPA`, `ATTORNEY`, or `OTHER`. Create/update bodies reject unsupported fields and strictly validate the optional profession enum. Employee IDs are trimmed/uppercased, unique per organization when present; duplicate ID is HTTP 409. Archive is idempotent for an already-INACTIVE record in the same organization. Restore is an atomic organization-scoped status transition, ORG_ADMIN-only, and idempotent for already-ACTIVE records. Other modules and endpoints are not implied by directory scaffolds.

Certificate list sorting is limited to `certificateName`, `certificateNumber`, `issueDate`, `expiryDate`, `createdAt`, and `status`. Status defaults to ACTIVE and supports INACTIVE/ALL. Expiry states are computed in UTC at request time: expired before today, due soon from today through 30 days inclusive, valid after that, and no-expiry for certificates without an expiry date. Date range, text, and filters are validated; duplicate certificate numbers return HTTP 409. All reads/writes are scoped to the middleware-resolved organization and creation derives organization/actor server-side.

Course assignment transitions are `NOT_STARTED` to `IN_PROGRESS`, `COMPLETED`, or `CANCELLED`; `IN_PROGRESS` can transition to `COMPLETED` or `CANCELLED`. Completion requires a completion date; date ordering is validated. Completed/cancelled rows are terminal, retained and read-only. Only one NOT_STARTED/IN_PROGRESS assignment can exist for a course/professional pair in an organization. Credits earned cannot exceed the catalog course's available credits; lowering catalog credits below any retained earned amount returns a conflict.

The Courses implementation previously recorded 151 passing backend tests. After Phase 2 Checkpoint 2, the current suite has 220 automated tests and passed with `npm.cmd test -- --test-force-exit`. Workspace tests use Mongoose schema validation and injected fake models/services plus local HTTP route tests; no live MongoDB connection or index enforcement was tested. Session helper recovery restores in-memory fields only and cannot roll back a session-store write that may have partially succeeded.

License list sorting is limited to `expiryDate`, `issueDate`, `licenseType`, `createdAt`, and `status`; status filter supports `ACTIVE`, `PENDING_RENEWAL`, `INACTIVE`, and `ALL`. Expiry filters use UTC date-range queries. The service computes `expiryState` (`EXPIRED`, `DUE_SOON`, `VALID`) and integer `daysUntilExpiry` using a shared 30-day utility; no expiry-state flag is stored. Expiry is `DUE_SOON` from today through 30 days inclusive, `EXPIRED` before today, and `VALID` after day 30.

## Frontend routes, structure, and UI direction

Current implemented routes: `/` placeholder, `/login`, `/onboarding`, `/dashboard`, `/organizations/select`, `/team`, `/invitations/accept`, `/professionals`, `/licenses`, `/certificates`, and `/courses`. Compliance, notifications, audit logs, billing, settings, and Super Admin sections remain structural scaffolds. The dashboard intentionally has no invented business metrics or records; no course metrics were added.

The interface uses a restrained enterprise SaaS visual style: dark navy application navigation, light neutral content surfaces, clear typography and spacing, responsive forms/tables/dialogs, and explicit loading/empty/error states. Dashboard, Team, Professionals, Licenses, Certificates, and Courses use the shared `AppShell` with route-aware active navigation, mobile menu, and sign-out controls. Navigation order is Overview, Professionals, Licenses, Certificates, Courses, Team. Credential and learning routes use credentialed service modules, reusable dialogs/forms, role-aware actions, and backend session/membership data. Date-only values are displayed as UTC calendar dates. Expiry summary counts come from API totals, not fixture data.

Actual frontend source layout:

```text
frontend/
  app/                 App Router pages and global layout/styles
    (auth)/login/      Google sign-in
    (auth)/onboarding/ Organization creation
    dashboard/ organizations/select/ team/ invitations/accept/
    professionals/    Professionals directory
    [other named areas]/  scaffolds only
  components/          layout, common dialog, Professionals, Licenses, Certificates, and Courses UI
  hooks/               use-auth.ts
  services/            auth, organizations, team, professionals, licenses, certificates, courses
  types/               auth, organization, team, professional, license, certificate, course
  lib/                 shared utilities (currently minimal)
```

Actual backend source layout:

```text
backend/src/
  config/               env.js, database.js
  modules/
    auth/ users/ organizations/ memberships/ invitations/ professionals/
      models/ controllers/ routes/ services/ validators/ tests/ as applicable
    licenses/              License backend implemented
    certificates/          Certificate backend implemented
    courses/               Course catalog backend implemented
    course-assignments/    Professional learning assignment backend implemented
    compliance/ notifications/  scaffolds only
    audit-logs/ platform-admin/  scaffolds only
  middleware/           authentication, origin, organization context, errors
  utils/                app errors and request logger
  jobs/                  future background jobs
  app.js server.js
```

Each project has independent `package.json` and lockfile. For exact source files, run `rg --files frontend` or `rg --files backend/src`; the abbreviated structures above distinguish route/module boundaries from scaffolding.

## Security architecture

- OAuth state, nonce, PKCE, verified email, session ID rotation, HTTP-only cookies, and Mongo-backed session persistence protect sign-in lifecycle.
- Authentication middleware resolves session user ID to a database User. API responses expose safe projections, not raw User/session documents.
- Organization context is read from the server session and checked against an active Membership and ACTIVE Organization on each organization-scoped request. Client IDs/roles are not trusted.
- Configured-Origin checks cover unsafe API methods; credentialed CORS is pinned to the configured frontend origin.
- Professional, License, Certificate, Course, and CourseAssignment validators allowlist fields and query parameters. Every data operation is organization-scoped and writes derive actor/tenant from middleware. Course assignments verify same-organization Course and Professional references; their unique partial index protects open assignment duplication. Completed/cancelled assignments are retained. Archive is soft via status; Professional restore is ORG_ADMIN-only and organization-scoped. Certificates can only attach to a Professional found in the active organization.
- Invitation tokens are hashed at rest and omitted from ordinary API views/logs. Local outbox is development-only; production requires SMTP transport.
- Central error middleware returns safe error responses; request logging records method, pathname (without query string), status, and duration. Request bodies are not logged.
- Helmet sets backend security headers before routes. The API uses a 300-request/15-minute per-IP general limiter; Google OAuth start and callback each allow 60 requests per 15 minutes per IP. Invitation acceptance and organization creation share a 20-request/15-minute per-IP limiter with `skipSuccessfulRequests` and a 2xx-only success predicate, so only 2xx responses are skipped and all non-2xx responses count. These limiters use standard `RateLimit-*` headers, disable legacy `X-RateLimit-*` headers, and return the standard JSON error shape on 429. The current express-rate-limit store is in-memory and per application instance; limits are not shared between backend instances and reset on process restart.
- Next.js adds `nosniff`, frame denial, strict-origin referrer policy, and restrictive Permissions-Policy headers for all routes. Its CSP is `Content-Security-Policy-Report-Only`; it is not enforced.
- Secrets belong in ignored environment files or deployment secret stores, never source control. Do not expose `.env` or `.local-mail` content.

## Configuration and development commands

Backend: copy `backend/.env.example` to `backend/.env`. `MONGODB_URI` is required. `PORT` defaults to 5000. Configure matching `FRONTEND_URL` and `CORS_ORIGIN`; Google OAuth client ID/secret/callback and a `SESSION_SECRET` of at least 32 characters are required for OAuth. `NODE_ENV=production` requires HTTPS URLs. Invitation SMTP settings are required for production email delivery.

The backend test command preloads safe test-only environment defaults from `backend/src/config/preload-env.js` before Node discovers tests. Values are assigned only when the corresponding environment variable is unset; the test defaults do not provide real credentials or connect tests to a production database.

Frontend: copy `frontend/.env.example` to `frontend/.env.local` if needed and set `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:5000`). Never commit secrets.

```powershell
cd frontend
npm install
npm run dev
# npm run lint; npm run build

cd ..\backend
npm install
npm run dev
# npm test
```

The health endpoint is `GET http://localhost:5000/api/health`. It confirms the HTTP process responds, not that MongoDB, Google OAuth, or SMTP is available.

## Roadmap

1. Integrate Workspace context with OAuth/login and organization middleware, preserving legacy behavior; then plan frontend default routing and switching separately. Current business modules remain Organization-scoped.
2. Manually verify License, Certificate, Course, and assignment workflows and role-aware UI against a configured backend.
3. Validate real MongoDB persistence/index behavior, especially partial uniqueness for open assignments and Workspace indexes, and production authentication setup; retain an auditable record of the project-owner's completed Professionals browser checks.
4. Add Compliance workflows; separately design license/certificate/course reminders, notifications, and audit logging.
5. Define complete cross-module authorization and platform administration before building Super Admin controls.
6. Add billing only after subscription and entitlement requirements are established.

Architectural decisions: separate frontend/backend deployable projects; backend modular monolith; MongoDB/Mongoose; organization membership as tenant authorization boundary; server-side session active organization context; soft archive for Professionals; and compensating writes/database-backed lease instead of requiring MongoDB transactions. Do not introduce microservices or broaden the current phase without explicit product requirements.
