# CREDENZA Project Context

## Product overview

CREDENZA is a multi-tenant SaaS application for organizations to manage professionals and their licenses, and later their certificates, courses, compliance activities, notifications, and audit history. The product goal is to provide organization-scoped credential and workforce oversight with clear access boundaries. Professionals Management is implemented in the backend and frontend; License Management is currently backend-only. The wider product roadmap is not yet implemented.

## Current status

**Implemented:** project foundation; Google sign-in and session lifecycle; organization onboarding and context selection; membership and invitation workflows; team management; Professionals backend and frontend; Licenses backend APIs and model.

**Partially implemented:** authentication and authorization cover the current flows and routes, but do not form a complete cross-product RBAC policy. The dashboard is a protected client-side landing page with organization/role context and a placeholder welcome area. Organization selection resolves absent or ambiguous active context; there is no persistent global organization switcher.

**Planned:** Licenses frontend; license reminders/notifications and audit integration; certificates, courses, compliance, notifications, audit logs, billing, platform Super Admin workflows, and broader user administration. Directories for the latter modules are scaffolding only.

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

## Roles and permissions

Membership role values are `ORG_ADMIN`, `OPERATIONS`, and `STAFF`. There is no implemented Platform Super Admin role/panel and no complete application-wide RBAC system.

| Current action | ORG_ADMIN | OPERATIONS | STAFF |
| --- | --- | --- | --- |
| Read Professionals in active organization | Yes | Yes | Yes |
| Create or edit Professionals | Yes | Yes | No |
| Archive Professionals | Yes | No | No |
| List organization members | Yes | Yes | Yes |
| Invite, resend/revoke invitations | Yes | No | No |
| Change member role/status | Yes | No | No |
| Read licenses in active organization | Yes | Yes | Yes |
| Create, edit, renew licenses | Yes | Yes | No |
| Archive licenses | Yes | No | No |

These permissions are enforced by backend middleware/routes. Frontend action visibility is only a usability aid. Membership role/status administration uses a database-backed organization lease to protect the last active ORG_ADMIN during concurrent changes.

## Authentication and organization onboarding

Implemented Google OAuth/OIDC authorization-code flow requests `openid`, `email`, and `profile`, uses PKCE S256, one-time state and nonce in the pre-auth server session, verifies token audience/nonce and verified identity, and creates or resolves the User by Google identity. The session ID is regenerated after login; session cookies are HTTP-only and configured for local or secure production use. `GET /api/auth/me` returns a safe user projection. `POST /api/auth/logout` checks the configured frontend Origin and destroys/clears an existing, expired, or absent session without treating missing authentication as a failure.

After sign-in the frontend resolves organization state from backend APIs. No membership means onboarding; one active membership can become the current organization; multiple active memberships without context lead to organization selection; inactive/stale context produces a recoverable message or selection route. The backend derives organization creator and initial `ORG_ADMIN` from the authenticated user. Organization and provisioning membership creation use ordered writes and compensating cleanup, so standalone MongoDB does not require transaction support.

Invitations are created by active ORG_ADMIN members. Tokens are random, stored as hashes, and expire after seven days. Acceptance requires an authenticated Google identity with verified email matching the invite address, then creates membership with the invited role and sets active organization in server-side session context. Invitation acceptance and membership administration use a database-backed expiring lease. Development can write invitation messages to `backend/.local-mail/`; this is limited to development and those files contain sensitive links. Production delivery requires configured SMTP; unavailable delivery is not reported as success.

## Implemented database collections and relationships

- **User**: `googleId` (required, immutable, unique), `name`, normalized unique `email`, optional `picture`, `emailVerified`, timestamps.
- **Organization**: `name`, unique normalized `slug`, optional `industry`, immutable `createdBy` User reference, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), internal membership-mutation lock fields, timestamps. Unique indexes exist for `slug` and `createdBy`.
- **Membership**: immutable User and Organization references, `role`, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), `joinedAt`, timestamps. Unique `{ user, organization }` index and organization/status/role lookup index.
- **Invitation**: immutable Organization reference, normalized invite email, offered role, `tokenHash` (unique and excluded from normal projection), immutable inviter User reference, status (`PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`), expiry/acceptance dates, timestamps. Partial unique `{ organization, email }` index for pending invitations.
- **Professional**: immutable required Organization reference; required trimmed first/last names; optional normalized email, phone, job title, department, uppercase employee ID; status (`ACTIVE`, `INACTIVE`, default `ACTIVE`); User references `createdBy` and `updatedBy`; timestamps. Indexes `{ organization, status }` and partial unique `{ organization, employeeId }` for string employee IDs. Same employee ID can occur in different organizations.
- **License** (`backend/src/modules/licenses/models/license.model.js`): immutable Organization and Professional references; required trimmed `licenseType`, uppercase `licenseNumber`, trimmed `issuingAuthority`, uppercase `jurisdiction`; UTC date-only `issueDate` and `expiryDate` with expiry on/after issue; status (`ACTIVE`, `PENDING_RENEWAL`, `INACTIVE`); up to 100 renewal subdocuments (`previousExpiryDate`, `newExpiryDate`, `renewedAt`, `renewedBy`, optional notes); creator/updater User references; timestamps. Indexes `{ organization, professional }`, `{ organization, status, expiryDate }`, and partial unique `{ organization, jurisdiction, licenseType, licenseNumber }`. Duplicate identifiers are unique within an organization, not across organizations.
- **Session**: managed by `connect-mongo` in `credenza_sessions`; includes authentication and server-side active organization context. This is infrastructure state, not a Mongoose domain model.

Relationships: User-to-Organization is many-to-many through Membership; Organization owns Professionals, Licenses, and Invitations; each License references a Professional in its same organization and actor User records. User is the creator/actor/inviter referenced by those records. Certificates and learning/compliance relationships remain to be designed with their respective modules.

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
| `GET /api/licenses` | Active organization member; search, professional filter, status/expiry-state filters, page/limit (default 20, max 100), allowlisted sorting; excludes INACTIVE by default and includes basic same-tenant professional info. |
| `POST /api/licenses` | Active ORG_ADMIN/OPERATIONS creates a license for an ACTIVE professional in the current organization. |
| `GET /api/licenses/:licenseId` | Active organization member reads only within current organization. |
| `PATCH /api/licenses/:licenseId` | Active ORG_ADMIN/OPERATIONS updates allowlisted fields; cannot change organization/professional or archive. |
| `POST /api/licenses/:licenseId/renew` | Active ORG_ADMIN/OPERATIONS atomically appends renewal history, updates expiry, and sets ACTIVE; stale/concurrent or archived renewal returns 409. |
| `DELETE /api/licenses/:licenseId` | Active ORG_ADMIN soft archives to INACTIVE; idempotent. |

Professionals list sorting is limited to `firstName`, `lastName`, `createdAt`, and `status`. Create/update bodies reject unsupported fields. Employee IDs are trimmed/uppercased, unique per organization when present; duplicate ID is HTTP 409. Other modules and endpoints are not implied by directory scaffolds.

License list sorting is limited to `expiryDate`, `issueDate`, `licenseType`, `createdAt`, and `status`; status filter supports `ACTIVE`, `PENDING_RENEWAL`, `INACTIVE`, and `ALL`. Expiry filters use UTC date-range queries. The service computes `expiryState` (`EXPIRED`, `DUE_SOON`, `VALID`) and integer `daysUntilExpiry` using a shared 30-day utility; no expiry-state flag is stored. Expiry is `DUE_SOON` from today through 30 days inclusive, `EXPIRED` before today, and `VALID` after day 30.

## Frontend routes, structure, and UI direction

Current implemented routes: `/` placeholder, `/login`, `/onboarding`, `/dashboard`, `/organizations/select`, `/team`, `/invitations/accept`, and `/professionals`. Frontend folders (including `/licenses`) have no License UI yet; certificates, courses, compliance, notifications, audit logs, billing, settings, and Super Admin sections remain structural scaffolds. The dashboard intentionally has no invented business metrics or records.

The interface uses a restrained enterprise SaaS visual style: dark navy application navigation, light neutral content surfaces, clear typography and spacing, responsive forms/tables/dialogs, and explicit loading/empty/error states. The Professionals UI uses reusable form, details, dialog, and status badge components. It sends credentialed API requests through service modules and uses backend session/membership data.

Actual frontend source layout:

```text
frontend/
  app/                 App Router pages and global layout/styles
    (auth)/login/      Google sign-in
    (auth)/onboarding/ Organization creation
    dashboard/ organizations/select/ team/ invitations/accept/
    professionals/    Professionals directory
    [other named areas]/  scaffolds only
  components/          layout, common dialog, Professionals UI
  hooks/               use-auth.ts
  services/            auth, organizations, team, professionals
  types/               auth, organization, team, professional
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
    certificates/ courses/ compliance/ notifications/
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
- Professional validators allowlist fields and query parameters. Every data operation is organization-scoped and all writes derive actor/tenant from middleware. Archive is soft via status.
- Invitation tokens are hashed at rest and omitted from ordinary API views/logs. Local outbox is development-only; production requires SMTP transport.
- Central error middleware returns safe error responses; request logging records method, pathname (without query string), status, and duration. Request bodies are not logged.
- Helmet sets backend security headers before routes. The API uses a 300-request/15-minute per-IP general limiter and a shared strict 20-request/15-minute per-IP limiter on Google OAuth start/callback, invitation acceptance, and organization creation. Both use standard `RateLimit-*` headers, disable legacy `X-RateLimit-*` headers, and return the standard JSON error shape on 429. The current express-rate-limit store is in-memory and per application instance; limits are not shared between backend instances and reset on process restart.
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

1. Implement the Licenses frontend and verify it against the backend.
2. Validate real MongoDB persistence/index behavior and production authentication setup; retain an auditable record of the project-owner's completed Professionals browser checks.
3. Specify and implement Certificates, including verification requirements.
4. Add Courses and professional learning records.
5. Add Compliance workflows, notifications/reminders, and audit logging.
6. Define complete cross-module authorization and platform administration before building Super Admin controls.
7. Add billing only after subscription and entitlement requirements are established.

Architectural decisions: separate frontend/backend deployable projects; backend modular monolith; MongoDB/Mongoose; organization membership as tenant authorization boundary; server-side session active organization context; soft archive for Professionals; and compensating writes/database-backed lease instead of requiring MongoDB transactions. Do not introduce microservices or broaden the current phase without explicit product requirements.
