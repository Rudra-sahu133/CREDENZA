# CREDENZA Project Context

## Identity and objective

CREDENZA is a multi-tenant SaaS product for organizations to manage professional credentials, education records, and compliance activity. Organizations are the tenant boundary. The backend is one modular monolith; frontend and backend are separate applications.

## Status: implemented and planned

### Implemented

- Separate Next.js frontend and Express backend with independent package manifests and lockfiles.
- Responsive Google sign-in and organization onboarding pages. Google OAuth/OIDC uses authorization code flow, PKCE, one-time state, nonce, identity verification, user upsert, and MongoDB-backed sessions. Authenticated users without an active membership can create one organization and become its first `ORG_ADMIN`.
- Mongoose `User`, `Organization`, and `Membership` models. Organization creation and membership activation use a compensating cleanup sequence that works with standalone MongoDB; it does not require transactions.
- Backend environment validation, dotenv loading, credentialed CORS, request logging, centralized error responses, and graceful handling when the startup MongoDB connection fails.
- Organization APIs listed below. Other product modules remain scaffolds or planned work.
- Automated backend tests for authentication and onboarding, including model, validator, service, conflict, lookup, and unauthenticated route tests.

Live Google OAuth has not been verified with a real Google Cloud client. Automated OAuth tests use an injected fake provider client. Current frontend build and lint results are recorded in `DEVELOPMENT_LOG.md`.

### Planned

- Invitations and acceptance, additional organization membership management, Operations and Staff roles, and full authorization/RBAC.
- Tenant-scoped product workflows for professionals, licenses, certificates, courses, compliance, notifications, and audit logs.
- Platform Super Admin interfaces and controls, billing, and organization/team administration beyond initial onboarding.
- Fine-grained authorization policies, API versioning, pagination/response compatibility, and the detailed retention/deletion policy.

Folders are scaffolding unless an implementation is explicitly identified above. Do not infer features from a directory name.

## Target SaaS architecture

1. **Frontend:** Next.js App Router, React, TypeScript, and Tailwind CSS.
2. **Backend:** Node.js and Express ES modules in a modular monolith: modules share one API process and deployment boundary; they are not microservices.
3. **Persistence:** MongoDB with Mongoose. Sessions are stored separately in the `credenza_sessions` collection.
4. **Tenancy:** organization-based. Every organization-owned read/write must verify the authenticated user's membership and authorization on the server. A client-supplied organization ID is never proof of access.

### Planned roles

- **Platform Super Admin:** platform-wide access, separately privileged and audited.
- **Organization Admin (`ORG_ADMIN`):** initial organization creator is assigned this membership role by the backend. Broader admin permissions remain to be defined.
- **Operations** and **Staff:** future organization-scoped roles; permissions remain to be specified.

The current membership schema only accepts `ORG_ADMIN`. It is not a complete RBAC system.

## Authentication and onboarding

### Implemented

- Google OAuth/OIDC uses `openid`, `email`, and `profile` scopes; PKCE S256; a random one-time state and OIDC nonce held in the pre-auth server session; and ID token audience, nonce, subject, name, and verified-email checks.
- User email is trimmed/lowercased. Google identity is unique. Conflicting verified email is not silently linked to a different Google identity.
- Successful login rotates the session ID. HTTP-only cookies are used, with Secure production behavior and configurable SameSite. Tokens are not persisted or returned to the browser.
- `GET /api/auth/me` returns a safe user projection. Logout requires the authenticated session and configured frontend Origin.
- After authentication the frontend checks current organization membership and presents onboarding when no active organization exists.
- Organization creation derives the user and `ORG_ADMIN` role from the server session, validates only name/industry input, and returns a safe organization/membership view.

### Still planned

Invitation flow, membership management, role changes, permissions, and tenant authorization beyond the organization onboarding endpoints. Google login itself does not assign organization membership or a role.

## Product modules

- Auth and user identity/session lifecycle: implemented at initial Google sign-in level; broader user management remains planned.
- Organizations and initial memberships: onboarding creation/current lookup implemented; general organization/membership management planned.
- Invitations, professionals, licenses, certificates, courses, compliance, notifications, audit logs, team management, billing, and platform administration: planned.

## Database architecture and relationships

### Implemented models

- **User** (`backend/src/modules/users/models/user.model.js`): `googleId` (required, immutable, unique), `name`, normalized unique `email`, optional `picture`, `emailVerified`, timestamps. Google ID and email have unique indexes.
- **Organization** (`backend/src/modules/organizations/models/organization.model.js`): required `name` (max 120), unique normalized `slug` (max 100), optional `industry` (max 100), required immutable `createdBy` User reference, `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), timestamps. Unique indexes: slug and createdBy. The createdBy index enforces the current first-organization onboarding rule; it does not prevent future memberships in multiple organizations.
- **Membership** (`backend/src/modules/memberships/models/membership.model.js`): immutable `user` and `organization` references, `role` (currently only `ORG_ADMIN`), `status` (`PROVISIONING`, `ACTIVE`, `INACTIVE`), `joinedAt`, timestamps. Unique compound index `{ user: 1, organization: 1 }`.

Organization onboarding inserts the organization and a provisioning membership, activates both, and removes partial records on failure where possible. This compensating approach avoids requiring MongoDB replica-set transaction support. If cleanup itself fails, the backend returns a generic support error and emits a safe generic log; operational repair may be needed.

### Planned relationships

- A User may join multiple Organizations through Memberships. Initial self-service onboarding is limited to creating one organization per user.
- An Invitation will target an organization and invitee, record offered role/lifecycle, then create/reconcile a membership on acceptance.
- Professionals and related credential/learning/compliance records are organization-scoped; exact associations are to be specified with their product requirements.
- Notifications and audit events carry organization and actor context where appropriate; platform events have separate scope. Billing relates to an organization/subscription.

## Technology stack and versions

Versions are pinned in the current manifests.

| Area | Dependency/version |
| --- | --- |
| Frontend | Next.js 16.4.6, React/React DOM 19.3.1 |
| Language | TypeScript 6.0.3 |
| Styling | Tailwind CSS 4.3.5, `@tailwindcss/postcss` 4.3.5 |
| Lint | ESLint 9.39.5, `eslint-config-next` 16.4.6 |
| Backend runtime | Node.js `>=20.9.0` (verification environment: 22.16.0) |
| API/database | Express 5.3.0, Mongoose 9.13.1 |
| Auth/session | `google-auth-library` 11.3.4, `express-session` 1.19.0, `connect-mongo` 6.0.0 |
| Config/CORS | dotenv 18.0.10, cors 2.8.6 |

## Actual source structure

### Frontend

```text
frontend/
|-- app/
|   |-- (auth)/login/page.tsx
|   |-- (auth)/onboarding/page.tsx
|   |-- dashboard/ professionals/ licenses/ certificates/ courses/
|   |-- compliance/ team/ notifications/ audit-logs/ billing/ settings/
|   |-- super-admin/{dashboard,organizations,analytics,activity,settings}/
|   `-- globals.css layout.tsx page.tsx
|-- components/{layout,dashboard,professionals,licenses,certificates,courses,compliance,team,super-admin,common}/
|-- hooks/use-auth.ts
|-- services/{auth,organizations}.ts
|-- types/{auth,organization}.ts
|-- lib/
|-- .env.example
`-- package.json package-lock.json and Next/TypeScript config
```
Only login, onboarding, and the root page contain page behavior. Other named routes/components are scaffolds.

### Backend

```text
backend/src/
|-- config/{env,database}.js
|-- modules/
|   |-- auth/{controllers/auth.controller.js,routes/auth.routes.js,services/{google-auth,oauth-state,session}.service.js,validators/oauth.validators.js,tests/*.test.js}
|   |-- users/models/user.model.js
|   |-- organizations/{models,controllers,routes,services,validators,tests}/
|   |-- memberships/{models,tests}/
|   `-- invitations, professionals, licenses, certificates, courses, compliance, notifications, audit-logs, platform-admin/ # scaffolds
|-- middleware/{error-handler,require-authenticated-user}.js
|-- utils/{app-error,logger}.js
|-- jobs/
`-- app.js server.js
```
Feature modules use `models/`, `controllers/`, `routes/`, `services/`, `validators/`, and `tests/` as their planned structure; only folders with source files are implemented. Frontend and backend each have their own `package.json` and lockfile.

## API architecture

The current API uses the `/api` prefix and has no version segment.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | HTTP 200 `{ "status": "ok", "message": "CREDENZA backend is running" }`; does not require Mongo or OAuth to answer. |
| GET | `/api/auth/google` | Starts Google authorization; returns 503 if OAuth/session config is incomplete. |
| GET | `/api/auth/google/callback` | Validates callback, verifies Google identity, creates session, redirects to `/login`. |
| GET | `/api/auth/me` | Safe user projection; 401 unauthenticated; 503 when auth config is missing. |
| POST | `/api/auth/logout` | Destroys the authenticated session after Origin validation. |
| GET | `/api/organizations/current` | Requires authenticated session; returns active organization and membership, or `{ "organization": null, "membership": null }`. |
| POST | `/api/organizations` | Requires authenticated session; body permits only `name` and optional `industry`; creates organization and `ORG_ADMIN` membership; returns 201. |

Organization errors use HTTP 400 for invalid body, 401 for missing authentication, and 409 for slug/user/membership/onboarding conflicts. Error JSON contains a safe message and optional conflict `code`; it does not expose session or user credentials.

Future API modules must use server-resolved identity, validation, shared error handling, and tenant-scoped authorization. API compatibility/versioning, response envelopes, and pagination remain undecided.

## Environment and security rules

- Backend reads `backend/.env` via dotenv. `MONGODB_URI` is required; `PORT` defaults to 5000. `FRONTEND_URL`/`CORS_ORIGIN` default to `http://localhost:3000` and must match for credentialed calls.
- OAuth uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, and `SESSION_SECRET` (minimum 32 characters). OAuth configuration may be absent at startup; auth endpoints then report 503. `SESSION_COOKIE_SAME_SITE` defaults to `lax`; `none` requires production HTTPS.
- Frontend API origin is `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:5000`), documented in `frontend/.env.example`.
- Never put secrets in source, client bundles, logs, commits, or documentation. `.env`/`.env.local` files are private and ignored.
- Authenticate every protected operation. Derive user ID and role from trusted server data. Scope reads and writes to authorized membership on the server; validate and normalize all external input. Do not trust organization IDs or roles submitted by clients.
- Use least privilege, secure cookies, safe response projections, and audit security-sensitive changes. The current onboarding endpoints do not constitute full tenant isolation/RBAC for future product features.

## Roadmap

1. **Phase 1 --- Project Foundation and Setup:** completed.
2. **Phase 2.1 --- Google Authentication:** implemented; live Google verification pending.
3. **Phase 2.2 --- Organization Onboarding:** initial organization creation/current lookup and first `ORG_ADMIN` membership implemented. Tests and frontend checks are logged in `DEVELOPMENT_LOG.md`.
4. **Next recommended: Phase 2.3 --- Membership and Invitation Workflow:** define invitation lifecycle, invite/accept flows, and organization membership management. Add tenant authorization and Operations/Staff role policy deliberately before broader organization features.
5. Later: core professional credential/learning/compliance modules, notifications/audit trails, platform administration, billing, and operational hardening.

## Architectural decisions

- Keep frontend and backend separately installable and deployable; keep backend as a modular monolith.
- Use server-side MongoDB sessions; do not store OAuth tokens in browser or application records.
- Model organization-specific roles on Membership, not as a global User role.
- Assign the initial `ORG_ADMIN` role on the backend only.
- Keep onboarding compatible with standalone local MongoDB using compensating cleanup rather than requiring transactions.
- Keep planned features explicitly marked as planned until source code implements and verifies them.
