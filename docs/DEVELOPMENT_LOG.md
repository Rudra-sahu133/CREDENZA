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

Added exact backend dependencies Helmet **8.3.0** and express-rate-limit **8.7.3**. Express applies `helmet()` before routes; a configurable API-wide limit defaults to 300 requests per 15 minutes per IP, with a shared strict limit of 20 per 15 minutes per IP for Google OAuth start/callback, invitation acceptance, and organization creation. Standard rate-limit headers are enabled, legacy headers disabled, and 429 responses use the existing `{ error, code }` JSON shape. The default store is in-memory and per application instance, so counts are not shared across replicas and reset on restart. `createApp` accepts `rateLimitOptions` for testing.

`frontend/next.config.ts` sets `nosniff`, `X-Frame-Options: DENY`, strict-origin referrer policy, a restrictive Permissions-Policy, and a report-only CSP header. No enforced frontend CSP was added. Backend `npm test` preloads safe test defaults from `src/config/preload-env.js` only when variables are unset.

Verification: `npm.cmd test -- --test-force-exit` in `backend/` — **109 passed, 0 failed**; `npm.cmd run lint` in `frontend/` — **passed**; `npx.cmd tsc --noEmit` in `frontend/` — **passed**. The new test verifies the strict limiter returns 429, a normal health route remains available, and Helmet headers are present. No production build was run for this task. `npm install --save-exact helmet@8.3.0 express-rate-limit@8.7.3` reported 0 vulnerabilities in its audit. No live multi-instance rate-limit behavior was tested.

No frontend test command was run because the frontend package has no test script or established test runner. No live MongoDB, Google OAuth provider, SMTP delivery, or application browser interaction was run during this documentation audit.

## Important decisions and known limitations

- Frontend/backend remain separate deployable projects; backend is a modular monolith, not microservices.
- Organization membership and server-side session context are the authorization boundary. Never authorize from a client organization ID or role.
- MongoDB transaction support is not required for onboarding/invitation workflows; provisioning and compensation are used. Cleanup can fail and require repair.
- Last-admin coordination is a database lease, tested with model fakes rather than a live concurrent multi-process MongoDB deployment.
- Session persistence requires MongoDB for configured authentication. `GET /api/health` does not constitute a database health check.
- Production invitation email requires deployment-specific SMTP configuration. No real email delivery was verified.
- No complete RBAC policy, persistent organization switcher, platform Super Admin UI, Licenses frontend, certificates/courses/compliance workflows, license reminders, billing, or audit event pipeline exists yet.
- Direct build inside the OneDrive working tree remains an environment limitation as described above; do not report it as fixed by the temporary snapshot build.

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
