# CREDENZA Development Log

This log records implemented work in chronological phase order. Dates are included only where established in project records; this consolidated log does not infer dates, commits, or unrecorded results. Test results labeled “current documentation audit” were run while preparing this revision. Earlier run reports are identified as such.

## Phase 1 — Project foundation and setup

**Status: Completed.** Separate `frontend/` and `backend/` projects were established with independent package manifests and lockfiles. The frontend foundation uses Next.js App Router, React, TypeScript, and Tailwind CSS. The backend foundation uses Node.js ES modules, Express, Mongoose, dotenv, credentialed CORS, request logging, centralized error handling, environment validation, and a MongoDB connection configuration. The root README and `.gitignore` were added. The only initial backend endpoint was `GET /api/health`.

The Phase 1 implementation report recorded dependency installation and vulnerability scan results, frontend production build verification, backend startup, HTTP 200 from the health endpoint, and graceful health availability with MongoDB unavailable. These are prior-run reported results; this documentation audit did not repeat the initial standalone setup scenarios. The original implementation report did not preserve a dependency vulnerability count in this log, so no count is asserted here.

## Phase 2.1 — Google authentication

**Status: Implemented.** Google OAuth/OIDC uses authorization code flow, PKCE, state and nonce, verified identity checks, unique Google identity/email handling, regenerated server-side session, and safe current-user endpoint. OAuth-dependent routes report unavailable configuration rather than pretending sign-in is configured. Automated auth tests use an injected provider client; live Google OAuth has not been independently verified against Google Cloud credentials.

## Phase 2.2 — Organization onboarding

**Status: Implemented.** Organization and membership models, slug normalization, authenticated current/create organization endpoints, first-user `ORG_ADMIN` assignment, onboarding UI, and organization selection context were added. The user identity and role are derived on the backend. A user with any existing membership record, including inactive membership, cannot create another organization. Ordered provisioning and compensating cleanup handle standalone MongoDB without requiring transactions.

## Phase 2.3 — Membership and invitation workflow

**Status: Implemented for current scope.** Membership listing and admin role/status changes, invitation create/list/resend/revoke/accept, verified-email matching, server-side active organization context, and team UI were added. Invitation tokens are hashed in storage; acceptance uses the invited role. The local outbox is development-only and production requires configured SMTP. A database-backed, expiring organization lease coordinates last-active-admin changes and invitation acceptance. A persistent organization switcher and complete RBAC are not included.

### Authentication and organization routing corrections

The frontend resolves current organization/membership after authentication. No membership leads to onboarding; one active membership leads to the authenticated area; multiple memberships without selected context require organization selection. Existing membership data is rendered from the API rather than assigning a hardcoded role. A basic protected `/dashboard` page shows the current organization and actual membership role; it does not contain business metrics or fake data. Invitation acceptance establishes active context and sends the user to the authenticated area. The acceptance request handling was made resilient to React Strict Mode effect replay. Unsafe organization creation/selection and other mutations use configured-Origin validation.

### Logout correction

Investigation identified that a missing/expired session was rejected by authenticated-user middleware on the logout route. Logout now keeps Origin validation while safely destroying/clearing the session without requiring a currently authenticated session; unrelated errors are not converted to success. Prior task records note the frontend sends credentialed requests and the configured CORS/cookie behavior is consistent. Browser network capture was not available for that investigation.

## Phase 3 — Professionals Management

### Step 1: Professional model

**Status: Completed.** Added a Professional model with immutable organization reference, required normalized names, optional normalized profile/employee fields, `ACTIVE`/`INACTIVE` status, creator/updater User references, and timestamps. Added organization/status index and partial unique organization/employee ID index. Employee IDs are trimmed and uppercased; the same ID may be used by different organizations. Model schema/index tests were added. Prior step verification recorded 6 model tests passing; no live MongoDB unique-index operation was part of those tests.

### Backend API

**Status: Implemented.** Added strict create/update/list validators, service, controller, route registration, and tests. All reads and writes include the server-resolved active organization. Defaults: active professionals only, page 1, limit 20; maximum limit 100. Search covers names, email, phone, job title, department, and employee ID. Status filter supports `ACTIVE`, `INACTIVE`, and `ALL`; sort fields are `firstName`, `lastName`, `createdAt`, and `status`. Archive changes status to `INACTIVE`. Duplicate employee ID returns 409. Backend permissions are ORG_ADMIN read/create/edit/archive, OPERATIONS read/create/edit, STAFF read-only. Current tests use model fakes for route/service behavior; they do not prove real database index creation or live MongoDB isolation.

### Frontend integration

**Status: Implemented.** Added `/professionals` with searchable/filterable/paginated listing, details view, add/edit forms, archive confirmation, role-aware action visibility, and loading/empty/error states. API calls are isolated in the Professionals service; types and reusable components are included. Backend authorization remains authoritative. No frontend automated test framework or test script is configured.

The project owner reports that Phase 3 was manually verified in a browser. That manual verification was not rerun in this documentation-only audit, and detailed case-by-case browser results are not recorded here. Live Google OAuth, SMTP delivery, and live MongoDB Professionals persistence/index behavior are not established by the automated suite.

## Phase 4 — License Management backend

**Status: Backend implemented; frontend and adjacent workflows planned.** Added the License Mongoose model with immutable organization/professional references, normalized license fields, UTC date-only issue/expiry dates, statuses, bounded renewal history, actor references, timestamps, and organization-scoped indexes including partial uniqueness for jurisdiction/type/number. Added a shared UTC expiry utility (30-day inclusive `DUE_SOON` window), strict validators, tenant-scoped service, safe serializer, controller, and routes registered at `/api/licenses`.

Implemented endpoints: list/search/filter/sort/page; create for an active same-organization Professional; read; allowlisted update; atomic renewal with expected expiry/status/renewal-cap filter; and idempotent soft archive. Reads are available to active organization members; create/edit/renew are ORG_ADMIN and OPERATIONS; archive is ORG_ADMIN only. The API never trusts tenant/user/role fields from request data. Tests cover model/indexes/normalization, UTC date boundaries, validation, role restrictions, Origin/auth requirements, tenant isolation, professional association checks, duplicate conflict, renewal history/stale state, and archive behavior.

### Phase 4 backend verification

- Focused: `node --test src/modules/licenses/tests/*.test.js` in `backend/` — **17 passed, 0 failed**.
- Full suite: `npm.cmd test -- --test-force-exit` in `backend/` — **106 passed, 0 failed**. This includes the prior 89 tests plus the new License tests.
- License tests use Mongoose schema validation and injected/fake models/HTTP test servers. No live MongoDB, real unique-index collision, browser, or end-to-end test was run.

License frontend, reminders/cron, notifications, and audit-log integration were intentionally not implemented in this backend-only task.

## Current verification before Phase 4

Commands actually run in the current audit:

| Working directory | Command | Result |
| --- | --- | --- |
| `backend/` | `npm.cmd test -- --test-force-exit` | **89 passed, 0 failed** (Node test runner; completed successfully). Tests include auth, organization/membership/invitation, and Professionals layers using injected/fake dependencies where applicable. No live MongoDB was confirmed. |
| `frontend/` | `npm.cmd run lint` | **Passed** (ESLint exited 0). |
| `frontend/` | `npx.cmd tsc --noEmit` | **Passed** (TypeScript exited 0). |

The 89-test result above is from the prior documentation audit; after Phase 4, the latest full suite result is **106 passed, 0 failed** as recorded above. Production build verification was not rerun in this backend-only task. The most recent recorded Phase 3 build investigation found direct Next.js build attempts in the OneDrive workspace failed with Windows `EPERM` while removing `frontend/.next/static/BpeQukSzVs5JMeBkDuZOZ`. A production build of an isolated temporary snapshot of the final frontend source, located outside OneDrive and reusing installed dependencies, completed successfully with `npm.cmd run build -- --webpack` and included `/professionals`. This workaround verifies the snapshot build; it does not make the direct OneDrive build pass. Investigation observed OneDrive synchronization and generated `.next` paths with restrictive cloud-file/ACL behavior, plus a running local Next process, but did not establish a definitive file-handle owner. The likely issue is interaction between generated files, OneDrive/Windows file permissions, and a process holding build artifacts; describe it as likely, not proven.

## Backend/frontend security hardening

Added exact backend dependencies Helmet **8.3.0** and express-rate-limit **8.7.3**. Express applies `helmet()` before routes; a configurable API-wide limit defaults to 300 requests per 15 minutes per IP. Google OAuth start and callback each allow 60 requests per 15 minutes per IP. Invitation acceptance and organization creation share a 20-request per 15-minute IP limiter with `skipSuccessfulRequests: true` and a custom 2xx-only success predicate, so all non-2xx responses count. Standard rate-limit headers are enabled, legacy headers disabled, and 429 responses use the existing `{ error, code }` JSON shape. The default store is in-memory and per application instance, so counts are not shared across replicas and reset on restart. `createApp` accepts `rateLimitOptions` for testing.

`frontend/next.config.ts` sets `nosniff`, `X-Frame-Options: DENY`, strict-origin referrer policy, a restrictive Permissions-Policy, and a report-only CSP header. No enforced frontend CSP was added. Backend `npm test` preloads safe test defaults from `src/config/preload-env.js` only when variables are unset.

Verification: `npm.cmd test -- --test-force-exit` in `backend/` — **109 passed, 0 failed**; `npm.cmd run lint` in `frontend/` — **passed**; `npx.cmd tsc --noEmit` in `frontend/` — **passed**. The test verifies OAuth route limits, mutation success skipping, a normal health route, and Helmet headers. No production build was run for that task. `npm install --save-exact helmet@8.3.0 express-rate-limit@8.7.3` reported 0 vulnerabilities in its audit. No live multi-instance rate-limit behavior was tested.

### Rate-limit adjustment

OAuth start and callback limits were raised to 60 requests per 15 minutes per IP, with independent counters. Invitation acceptance and organization creation retain a shared 20-request limit but now use `skipSuccessfulRequests: true` with a custom 2xx-only success predicate, so all non-2xx responses count. General API limiting remains 300 per 15 minutes per IP. `rateLimitOptions` remains injectable through `createApp`.

Verification: `npm.cmd test -- --test-force-exit` in `backend/` — **110 passed, 0 failed**, including all 109 tests from the prior suite. Updated tests verify 60 OAuth requests per route before 429 and verify 2xx responses are skipped while 3xx/4xx responses count. No dependency changes, production build, or live distributed-store verification was part of this adjustment.

No frontend test command was run because the frontend package has no test script or established test runner. No live MongoDB, Google OAuth provider, SMTP delivery, or application browser interaction was run during this documentation audit.

## Important decisions and known limitations

- Frontend/backend remain separate deployable projects; backend is a modular monolith, not microservices.
- Organization membership and server-side session context are the authorization boundary. Never authorize from a client organization ID or role.
- MongoDB transaction support is not required for onboarding/invitation workflows; provisioning and compensation are used. Cleanup can fail and require repair.
- Last-admin coordination is a database lease, tested with model fakes rather than a live concurrent multi-process MongoDB deployment.
- Session persistence requires MongoDB for configured authentication. `GET /api/health` does not constitute a database health check.
- Production invitation email requires deployment-specific SMTP configuration. No real email delivery was verified.
- No complete RBAC policy, persistent organization switcher, platform Super Admin UI, certificates/courses/compliance workflows, license reminders, billing, or audit event pipeline exists yet.
- Direct build inside the OneDrive working tree remains an environment limitation as described above; do not report it as fixed by the temporary snapshot build.

## Professionals backend extension: profession and restore

**Status:** Implemented. Added optional `profession` (`CPA`, `ATTORNEY`, `OTHER`, default `null`) to the Professional model, create/update validation, serialized view, and organization-scoped list filter. DELETE archive now returns the same-organization inactive record on repeated calls while keeping foreign/missing IDs indistinguishable as 404. Added `POST /api/professionals/:professionalId/restore`, protected by the existing authentication, Origin, and active-membership middleware plus ORG_ADMIN authorization. Restore atomically filters by ID, organization, and `INACTIVE`, updates status and actor, succeeds idempotently for already-active records, and maps duplicate employee IDs to 409 `EMPLOYEE_ID_TAKEN`.

**Verification:** `npm.cmd test -- --test-force-exit` in `backend/` — **116 passed, 0 failed** (110 existing suite cases plus 6 new cases). Coverage includes profession model enum/default and validators/filter; archive and restore idempotency; restore role matrix; cross-organization 404; and duplicate employee ID conflict. Tests use fake/in-memory models and HTTP test servers, not live MongoDB.

**Limitations:** No live MongoDB persistence, unique-index conflict, or concurrent restore/archive behavior was exercised.

## License frontend and Professionals UI additions

**Status:** Implemented in frontend source. Added typed License models and credentialed API service functions for list/create/read/update/renew/archive and active professional options. Replaced the Licenses route scaffold with a responsive license directory, search and filters, pagination, allowlisted sorting, live expiry count cards, create/edit/details/renew/archive dialogs, renewal history, role-aware actions, UTC-safe date-only display and inputs, and API error mapping. Enabled Licenses in the application navigation.

The Professionals UI now includes optional profession selection, display, and filtering; ORG_ADMIN can restore inactive professionals through a confirmation dialog. Professional details queries related licenses from the current-tenant API and shows expiry badges with a link to Licenses. Backend API behavior and code were not modified.

**Verification:** `npm.cmd run lint` in `frontend/` — **passed**. `npx.cmd tsc --noEmit` in `frontend/` — **passed**. No production build or browser test was run. The frontend has no automated test runner. License reminder notifications and audit integration remain unimplemented.

**Limitations:** UI/API integration has not been manually exercised in a browser or against live MongoDB. Counts issue three independent list requests and show loading/error feedback.

## Frontend navigation and layout refinement

**Status:** Implemented. Ordered primary navigation as Overview, Professionals, Licenses, Team and replaced the Licenses letter placeholder with a document glyph matching the existing icon size. Dashboard and Team now use the shared `AppShell`; Dashboard content and access logic were retained. Audited Dashboard, Team, Professionals, and Licenses for consistent shell use and route-aware active links. Updated both Professionals and Licenses filter toolbars to responsive grids that wrap controls on narrower widths.

**Verification:** `npm.cmd run lint` and `npx.cmd tsc --noEmit` in `frontend/` — both passed. No browser test or production build was run for this refinement.

## Phase 5 — Certificates Management

**Status:** Backend and frontend implementation completed. Added an organization-scoped Certificate Mongoose model with immutable Organization/Professional references, required certificate name/issuer/issue date, optional number/expiry/description, actor references, timestamps, archive status, and organization/status/expiry plus organization/professional indexes. A partial unique index prevents duplicate certificate numbers for the same professional in the same organization when a number is present. Dates use UTC calendar-day handling and expiry state is computed, not persisted.

Added strict create/update/list/ID validators; a service, controller, and router registered at `/api/certificates`; authenticated-user, configured-Origin, active organization membership, role authorization, tenant-scoped queries, same-organization Professional checks, search/filter/sorting/pagination, duplicate conflict handling, read-only archived updates, and idempotent soft archive. Permissions: all active roles read; ORG_ADMIN and OPERATIONS create/edit; only ORG_ADMIN archives.

Frontend now has `/certificates` in the shared AppShell navigation, a credentialed API service and types, responsive searchable/filterable/sortable/paginated directory, API-derived expiry summary counts, Professional selection, create/edit/details/archive dialogs, role-aware actions, and loading/empty/error/success states. Professional details now includes related certificates. No fixture records or metrics were added.

**Verification:** `npm.cmd test -- --test-force-exit` in `backend/` — **130 passed, 0 failed**. Tests include Certificate model schema/index validation, strict validators and date ranges, expiry calculations and filters, service CRUD/archive and tenant scoping, invalid/foreign Professional handling, duplicate conflict mapping, route authentication/Origin/RBAC, cross-organization 404 behavior, and rejection of client tenant fields. Tests use Mongoose schema validation, injected fake models, and local HTTP test servers; no live MongoDB/index behavior was tested. `npm.cmd run lint` in `frontend/` — passed. `npx.cmd tsc --noEmit` in `frontend/` — passed. `npm.cmd run build -- --webpack` in `frontend/` — production build passed directly from the OneDrive working tree and emitted `/certificates`. No browser verification was performed.

**Limitations:** Real MongoDB persistence/index creation and duplicate-key behavior remain unverified. Certificate UI/API behavior has not been manually tested in a browser. Earlier builds in this OneDrive workspace encountered intermittent `.next` EPERM cleanup failures; this direct build passed but does not prove the environment issue is permanently resolved. The module does not send expiry reminders or write audit events; both remain planned work.

**Next at the time:** Specify Courses as a separate phase. Phase 6 is recorded below; validate Certificate workflows against configured MongoDB and browser sessions during manual QA.

## Phase 6 — Courses Management

**Status:** Course catalog and Professional course assignments implemented in the backend and frontend as separate concepts. No new dependencies were added.

**Backend:** Added the Course model with organization-scoped search/status/category indexes and partial organization/course-code uniqueness. Added CourseAssignment with immutable Organization/Course/Professional references, assignment status and UTC calendar dates, earned credits, notes, actor references, timestamps, and indexes for organization/course/professional histories. A partial unique index on organization/course/professional where `isOpen: true` prevents duplicate nonterminal assignments; completing or cancelling closes the assignment and retains it in history so a later attempt is possible. Course credit reductions below already-earned credits return 409.

Added strict catalog and assignment validators, services, controllers, routes, and registration in `backend/src/app.js`. Catalog APIs support tenant-scoped CRUD, search/category/status filters, allowlisted sorting, pagination, duplicate code conflict handling, and soft archive. Assignment APIs support tenant-scoped list/get/create/update/cancel, filtering by course/professional/status, and pagination. Course and Professional references are independently checked in the active organization. Completion requires a date; date ordering and credits earned not exceeding available credits are validated. Completed/cancelled assignments are terminal read-only history. DELETE is a safe cancellation operation, never a physical delete. All routes use existing authentication, configured-Origin, active membership, and role middleware patterns.

Permissions: all active roles can read courses and assignments. ORG_ADMIN and OPERATIONS can create/edit courses and manage assignments. Only ORG_ADMIN can archive catalog courses. STAFF remains read-only.

**Frontend:** Added `/courses` with catalog and assignment tabs, responsive lists/tables, search, category/status filters, course/professional/status assignment filters, sorting, pagination, create/edit/details/archive course dialogs, assignment creation/progress forms, completion/credit fields, assignment details and cancellation confirmation. Added role-aware controls, loading/empty/error/success states, a Courses sidebar link, typed credentialed services, and course history in Professional details. No fake records or dashboard metrics were added; dashboard integration was optional and omitted. Course and Professional selectors request up to 100 records, respecting the API maximum page size.

**Verification:** `npm.cmd test -- --test-force-exit` in `backend/` — **151 passed, 0 failed**. Tests cover model validation/indexes, strict validation, course CRUD/archive and duplicate codes, assignment creation/progress/cancellation, duplicate open assignment conflict mapping, course/professional relationship checks, credits/date/status rules, tenant isolation, configured Origin, authentication, and role matrix. Tests use Mongoose schema validation, fake/injected models, and HTTP test servers; no live MongoDB was used. `npm.cmd run lint` in `frontend/` — passed. `npx.cmd tsc --noEmit` in `frontend/` — passed. `npm.cmd run build -- --webpack` in `frontend/` — passed directly in the OneDrive working tree and emitted `/courses`. No browser verification was performed. `git diff --check` passed with existing line-ending warnings.

**Limitations:** MongoDB index creation, partial unique behavior, and real persistence were not verified against live MongoDB. Course/assignment workflows and the updated Professional details view have not been manually tested in a browser. Selectors show at most 100 course/professional options. Earlier OneDrive `.next` EPERM cleanup failures remain historically reported; this direct build passed, but does not prove the environmental issue is permanently resolved.

**Next:** Manually verify role-specific catalog and assignment workflows with a configured backend/database. Scope Phase 7 Compliance separately; reminders, notifications, and audit-event integration remain unimplemented.

## Phase 7 — Phase 1: Workspace Foundation

**Status:** Workspace foundation implemented and intentionally isolated. Added a first-class Workspace model with `PERSONAL` and `ORGANIZATION` types, `PROVISIONING`/`ACTIVE`/`INACTIVE` statuses, conditional ownership validation, timestamps, typed partial unique index declarations, and a type/status lookup index. Added injected provisioning services for idempotent Personal Workspace creation and Organization Workspace creation using the existing Organization ID, plus caller-scoped access resolution that returns `PERSONAL_OWNER` or the actual active Organization Membership role.

Provisioning rejects inactive Personal Workspaces without reactivating them. Organization Workspace resolution checks both `_id` and `organizationId`, rejects inconsistent mappings, and requires an active Organization. It rechecks Organization status before returning an already-ACTIVE Workspace and before activating a PROVISIONING one. Valid provisioning records are conditionally activated only after revalidation. Duplicate-key races reload and validate the winner; generated Personal Workspace `_id` collisions retry a bounded number of times. Failed provisioning records are retained. Cross-collection status checks are separate operations and are not atomic; the access resolver rechecks Organization status before granting access.

**Compatibility and limitations:** The Workspace module is not imported by `app.js` or `server.js`; no route, middleware, auth/session, frontend, or business module uses it. Current users still have Organization-only runtime behavior. Personal Workspace is not available to users, and no Personal Workspaces were created for existing users. Organization, Membership, and business-record IDs/fields remain unchanged. Existing `activeOrganizationId` sessions continue unchanged. The Organization `createdBy` unique index remains and still limits organization creation. Workspace indexes in the model are declarations only and are not deployed database indexes. No MongoDB connection, index deployment, migration, or backfill occurred.

**Verification:** `node --import ./src/config/preload-env.js --test src/modules/workspaces/tests/workspace.model.test.js src/modules/workspaces/tests/workspace.service.test.js src/modules/workspaces/tests/workspace-access.service.test.js` in `backend/` — **36 passed, 0 failed**. `npm.cmd test -- --test-force-exit` in `backend/` — **187 passed, 0 failed**. Tests use Mongoose schema validation and injected fakes. Duplicate-key races are simulated; no MongoDB connection, index creation, migration, or backfill occurred. `git diff --check` is run after this review; no frontend checks were relevant because frontend files were untouched.

**Next:** Phase 2 prerequisites remain outstanding. Obtain approval before runtime integration; plan explicit index deployment and migration/backfill, Organization creator-index changes, `activeOrganizationId` compatibility, auth/login provisioning, and business-module scoping. Do not treat the isolated model/services as user-accessible Workspace functionality.

## Phase 2 — Checkpoint 1: Session & Context Foundation

**Status:** Implemented as an isolated backend foundation. Added `workspace-context.service.js` with explicit injected dependencies on Workspace, Organization, Membership, the Phase 1 provisioning service, and the Phase 1 access service. It resolves existing Personal and Organization Workspaces, ensures Personal Workspaces for an authenticated user, and ensures Organization Workspaces only after independently checking active Organization and active Membership. The Organization order is validation, provisioning, final Phase 1 access resolution, then prepared session fields; cross-collection checks are not atomic.

Added supported session marker `workspaceContextVersion: 1`, legacy/workspace-aware state classification, Personal and Organization session-field helpers, and a session save helper that rejects failed persistence and restores in-memory context fields on failure. No authorization roles are written to sessions. The marker is produced only by server-side helpers; context service methods do not consume client marker or role values.

Production provisioning gate settings are `WORKSPACE_PROVISIONING_ENABLED` and `WORKSPACE_INDEXES_READY`. Both default to `false` in environment configuration. In production, provisioning requires both explicitly set to `true`; index readiness is an operator attestation and is not inferred from Mongoose declarations or database connectivity. Development/test can inject a readiness gate and fake models. No indexes were deployed.

**Limitations:** This checkpoint does not modify `app.js`, OAuth/auth controllers, organization middleware/controllers, invitation flows, frontend, or business modules. The service is not registered at runtime; no Workspace HTTP API or user-accessible Personal Workspace exists. Existing sessions and routes therefore continue using the prior organization-only behavior. Workspace index declarations remain undeployed.

**Verification:** `node --import ./src/config/preload-env.js --test src/modules/workspaces/tests/workspace-context.service.test.js src/modules/workspaces/tests/workspace.model.test.js src/modules/workspaces/tests/workspace.service.test.js src/modules/workspaces/tests/workspace-access.service.test.js` in `backend/` — **48 passed, 0 failed**. `npm.cmd test -- --test-force-exit` in `backend/` — **199 passed, 0 failed**. `git diff --check` — passed. Tests use Mongoose schema checks and injected/fake models/services. No live MongoDB connection, index verification/deployment, migration, or backfill occurred.

**Next:** Stop at Checkpoint 1 pending review. Do not integrate routes, authentication, middleware, or frontend until separately authorized.

## Phase 2 — Checkpoint 2: Workspace APIs

**Status:** Backend Workspace APIs are implemented and mounted. Added an API service, controller, strict validators, and router for `GET /api/workspaces`, `GET /api/workspaces/current`, `POST /api/workspaces/personal/ensure`, and `POST /api/workspaces/active`. All endpoints require an authenticated session. Mutating endpoints require the configured frontend Origin; selection accepts only `workspaceId`, while Personal ensure accepts an empty body.

Workspace discovery includes the caller's Personal Workspace state and only active Memberships in active Organizations. If an Organization Workspace does not exist, the response sets `workspaceExists: false`, `workspaceId: null`, `status: NOT_PROVISIONED`, and includes the deterministic `targetWorkspaceId`; it does not claim a document exists. Availability distinguishes provisionable records from provisioning disabled by production readiness settings. Current-context resolution validates explicit workspace-aware sessions without fallback, initializes Personal for uninitialized sessions, and upgrades legacy sessions using their selected Organization or a single active membership. Multiple legacy active memberships require selection. Switching verifies access before session updates; a missing deterministic Organization Workspace can be provisioned only after independent active Organization and Membership checks, followed by the Phase 1 access resolver.

Mounted the Workspace model with schema `autoIndex: false` so application registration does not deploy its declared indexes. Existing Organization middleware, OAuth callback, invitation flows, frontend, and business modules were not changed. The APIs do not yet make business modules Workspace-scoped or add Workspace UI. Production provisioning remains gated by both `WORKSPACE_PROVISIONING_ENABLED` and operator-attested `WORKSPACE_INDEXES_READY`, defaulting to false.

**Verification:** `node --import ./src/config/preload-env.js --test --test-force-exit src/modules/workspaces/tests/workspace-api.service.test.js src/modules/workspaces/tests/workspace.routes.test.js src/modules/workspaces/tests/workspace-context.service.test.js src/modules/workspaces/tests/workspace.model.test.js src/modules/workspaces/tests/workspace.service.test.js src/modules/workspaces/tests/workspace-access.service.test.js` in `backend/` — **69 passed, 0 failed**. `npm.cmd test -- --test-force-exit` — **220 passed, 0 failed**. `git diff --check` — passed. Tests use injected/fake models and services and local HTTP servers; they do not verify live MongoDB persistence or indexes. No database connection, index deployment, migration, backfill, or production data change occurred.

**Next:** Checkpoint 3 organization middleware/session integration and Checkpoint 4 OAuth/frontend integration are recorded below.

## Phase 2 — Checkpoint 3: Organization Middleware Integration

**Status:** Implemented. Integrated `workspaceContextService` into `requireOrganizationMembership` and passed it from `app.js` into all organization-scoped routers (`invitations`, `memberships`, `professionals`, `licenses`, `certificates`, `courses`, `course-assignments`). Workspace-aware sessions resolve `ACTIVE` Organization Workspaces against `ACTIVE` Organization and `ACTIVE` Membership, verify session `activeWorkspaceId`/`activeOrganizationId` consistency, deny `PERSONAL` Workspaces on organization-only routes (`403 ORGANIZATION_WORKSPACE_REQUIRED`), and fail closed on stale, uninitialized, or invalid contexts without silent fallback. Legacy sessions retain backward-compatible resolution and upgrade to workspace-aware context when provisioning is available.

**Verification:** Focused middleware and workspace suite (`organization-context.test.js` + `workspaces/tests/*.test.js`) — **81 passed, 0 failed**; full backend suite (`npm.cmd test -- --test-force-exit`) — **229 passed, 0 failed**; `git diff --check` — passed.

## Phase 2 — Checkpoint 4: OAuth & Frontend Integration

**Status:** Implemented. Updated `auth.controller.js` and `auth.routes.js` so Google OAuth callback ensures a Personal Workspace via `workspaceContextService.ensurePersonalWorkspace` before session regeneration and stores the server-controlled Workspace context as the default active context via `saveWorkspaceContext`. Provisioning/readiness or session-save failures fail safely without creating an authenticated or partially initialized session. Frontend adds `types/workspace.ts`, `services/workspaces.ts`, `components/layout/workspace-switcher.tsx` inside `AppShell`, and Workspace-aware routing in `/login`, `/dashboard`, and `/organizations/select`, while keeping organization-only navigation and pages intact under Organization Workspace. Invitation inbox remains out of scope.

## Phase 4 — Business Modules Integration

**Status:** Implemented. Added `requireWorkspaceContext` middleware and `workspace-scope.js` (`resolveTenantFromRequest`, `scopeFilter`, `scopeCreateFields`, `isPersonalOwner`). Updated the five business models (`Professional`, `License`, `Certificate`, `Course`, `CourseAssignment`) to support `workspace` ownership (immutable, default `null`, requiring `organization` or `workspace`), updated their services, controllers, and routes to scope all queries and mutations to the active Workspace (`PERSONAL_OWNER` full CRUD + archive/restore in `PERSONAL`, existing `ORG_ADMIN`/`OPERATIONS`/`STAFF` permissions in `ORGANIZATION`), and updated the corresponding frontend pages (`/professionals`, `/licenses`, `/certificates`, `/courses`) and `AppShell` navigation so Personal Workspace owners can manage their own records while `/team` and `/invitations` remain strictly organization-only.

## Phase 5 — Workspace Frontend Experience

**Status:** Implemented. Refined `WorkspaceSwitcher` so switching to `PERSONAL` preserves the current business route (`/professionals`, `/licenses`, `/certificates`, `/courses`) and only redirects away from organization-only routes (`/team`, `/organizations/select`) to `/dashboard`. Updated `/team` to check `fetchCurrentWorkspace()` first, hide organization-only controls and sidebar links under `PERSONAL` Workspace, and redirect to `/login` on sign-out. Updated `/onboarding` to sync `switchActiveWorkspace` after organization creation, and updated stale-workspace error handling across `/professionals`, `/licenses`, `/certificates`, and `/courses` to route consistently to `/organizations/select`.

## Phase 6 — Invitation Inbox

**Status:** Implemented. Added `REJECTED` status (`rejectedAt`) and email/status index declaration on `Invitation`. Added `GET /api/invitations/inbox`, `POST /api/invitations/inbox/:invitationId/accept`, and `POST /api/invitations/inbox/:invitationId/reject` for authenticated users with verified emails matching the invitation address. Acceptance reuses the organization mutation lock and provisioning flow, does not reactivate existing `INACTIVE` memberships, and preserves the user's active `PERSONAL` Workspace session while making the new Organization Workspace available in `WorkspaceSwitcher`. Rejection is terminal (`REJECTED`). Added `InvitationInbox` UI on the Personal Workspace dashboard (`/dashboard`) with loading, empty, error, expired/processed, and refresh states.

## Phase 7 — Workspace Migration Readiness

**Status:** Implemented (code and runbook ready; no live migration or index deployment executed). Added `backend/src/modules/workspaces/migrations/workspace-backfill.js` (`runWorkspaceMigration`, defaulting to `dryRun: true`) and `docs/WORKSPACE_MIGRATION.md`. The migration module validates deterministic `Organization._id -> Workspace._id` mapping, scans Users/Organizations/Memberships/Workspaces and business collections for collisions, mapping conflicts, orphaned records, and tenant mismatches, blocks non-dry-run execution when blockers exist, and performs idempotent Workspace creation and `workspace` field backfill when explicitly confirmed. Documented index inventory, `Organization.createdBy` (`uniq_organization_creator`) multi-org implications, prerequisites, operator sequence, and rollback strategy.

## Super Admin — Read-Only Platform Control Center

**Status:** Implemented. Added server-side `SUPER_ADMIN_EMAILS` configuration in `backend/src/config/env.js` and `backend/.env.example`, `requireSuperAdmin` middleware (requiring `emailVerified === true` and allowlisted email), and `isSuperAdmin` projection on `GET /api/auth/me`. Implemented read-only `GET /api/super-admin/{overview,organizations,organizations/:id,users,users/:id,activity}` with structured `SUPER_ADMIN_ACCESS` audit logging, avoiding multi-org user double-counting and omitting private certificate/googleId data. Added frontend `/super-admin/{dashboard,organizations,users,activity}` pages and `SuperAdminShell`.

### Checkpoint 1 code-review corrections

Hardened context resolution to reject unsupported Workspace types and to validate Organization Workspace `_id`, `organizationId`, and the actively authorized Organization before final access resolution. Applied this check to existing and newly provisioned Organization Workspaces. Session-state classification treats only a truly absent marker as legacy; malformed, inherited, null, undefined, or unsupported marker values are invalid. `saveWorkspaceContext()` now consistently rejects Promise callers for context application and session save failures, including synchronous save throws, and restores prior in-memory context fields. This restoration cannot roll back a session-store write that may already have partially succeeded.

**Verification:** `node --import ./src/config/preload-env.js --test src/modules/workspaces/tests/workspace-context.service.test.js src/modules/workspaces/tests/workspace.model.test.js src/modules/workspaces/tests/workspace.service.test.js src/modules/workspaces/tests/workspace-access.service.test.js` in `backend/` — **54 passed, 0 failed**; `npm.cmd test -- --test-force-exit` in `backend/` — **205 passed, 0 failed**; `git diff --check` — passed. Tests use injected/fake models and services; no live MongoDB verification occurred.

## Future log entry template

```text
## Phase N — <phase name>

**Status:** Planned | In progress | Completed
**Scope:** <what was authorized>
**Implemented:** <verified changes and paths/modules>
**Verification:** <exact commands, environment, counts, and results; distinguish automated/manual/live>
**Decisions:** <material architectural decisions>
**Limitations/issues:** <known gaps or failures>
**Next:** <next approved task>
```

Do not add inferred dates, commits, test results, or implementation claims. Keep planned work separate from completed work.
