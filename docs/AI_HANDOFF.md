# CREDENZA AI Developer Handoff

This document is a source-oriented handoff for any AI developer, including Claude. It is not tied to a particular provider. Read it with `PROJECT_CONTEXT.md` and `DEVELOPMENT_LOG.md`, then inspect the current code before proposing or making changes.

## Project identity and purpose

CREDENZA is a multi-tenant SaaS product for organizations to manage professionals and their licenses, then later credentials, learning, and compliance. It has a Next.js frontend and a separate Express/MongoDB backend implemented as a modular monolith. Professionals Management is implemented in the backend and frontend; License Management is implemented in the backend only. Other product folders do not imply working features.

## Current status

- Foundation and Google authentication: implemented.
- Organization creation/onboarding, membership and invitation workflow, team view, active-organization resolution, and a minimal dashboard: implemented for current scope.
- Professionals backend and frontend: implemented. The project owner reports browser manual verification complete. This handoff audit did not repeat that testing, and detailed manual test results are not preserved in the repository.
- Licenses backend: implemented at `/api/licenses`; License frontend, reminders, notifications, and audit integration are not implemented.
- Backend automated suite: 109/109 passed after security hardening using `npm.cmd test -- --test-force-exit` in `backend/`. License module tests use schema validation, injected/fake models, and HTTP test servers; no live MongoDB was verified. Frontend lint and TypeScript checks pass; frontend has no automated test runner.
- Frontend `npm.cmd run lint` and `npx.cmd tsc --noEmit`: passed during the current documentation audit.
- Frontend has no automated test runner or package test script.
- Most recent production build record: direct build in OneDrive failed with Windows `EPERM` removing generated `.next` content; build passed from an isolated temporary source snapshot outside OneDrive using `npm.cmd run build -- --webpack`. The temporary build is not evidence that direct build in the working tree succeeds. See `DEVELOPMENT_LOG.md` for limitations.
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
    app/{licenses,certificates,courses,compliance,notifications,
         audit-logs,billing,settings,super-admin}/  scaffolds only
    components/ hooks/ lib/ services/ types/
  backend/                      independent Node/Express project
    src/config/                 validated environment and database setup
    src/modules/                auth, users, organizations, memberships,
                                 invitations, professionals, licenses backend
                                 implemented; other named modules are scaffolds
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

On this Windows OneDrive workspace, direct Next.js production builds have failed with `EPERM` removing `frontend/.next/static/BpeQukSzVs5JMeBkDuZOZ`. A prior isolated temporary snapshot build passed outside OneDrive. Inspect process/file state before retrying direct builds; do not delete user data or change build architecture without cause. The health API is `GET /api/health` on port 5000, but it does not verify MongoDB/OAuth/SMTP.

Backend request hardening: Helmet runs before backend routes. General API limit is 300 per 15 minutes per IP; a shared stricter limiter is 20 per 15 minutes per IP for GET OAuth start/callback, POST invitation acceptance, and POST organization creation. `createApp({ rateLimitOptions })` can override these values for tests. The express-rate-limit default store is in-memory and per process/instance; do not treat it as a distributed limit. Frontend headers are set in `next.config.ts`; CSP is report-only, not enforced. Backend tests preload safe env defaults from `src/config/preload-env.js` only when unset.

## Implemented functionality and API contract

API prefix is `/api`; Express registers routes in `backend/src/app.js`.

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
| `DELETE /api/professionals/:professionalId` | ORG_ADMIN archive; status becomes INACTIVE. |
| `GET /api/licenses` | Active organization member; search, professionalId, status and expiryState filters, pagination, allowlisted sort; INACTIVE excluded by default. |
| `POST /api/licenses` | ORG_ADMIN or OPERATIONS; active same-organization Professional required. |
| `GET /api/licenses/:licenseId` | Any active organization member, tenant-scoped. |
| `PATCH /api/licenses/:licenseId` | ORG_ADMIN or OPERATIONS; allowlisted fields; cannot change tenant/professional or archive. |
| `POST /api/licenses/:licenseId/renew` | ORG_ADMIN or OPERATIONS; atomic expiry compare-and-update and renewal-history append. |
| `DELETE /api/licenses/:licenseId` | ORG_ADMIN only; idempotent soft archive. |

For precise response/error shapes and implementation, use the route/controller/service source rather than inferring behavior from this summary.

## Models and relationships

- `User`: unique Google ID and normalized email, name, optional picture, verified-email flag, timestamps.
- `Organization`: name, normalized unique slug, industry, creator User, status, lease fields, timestamps; unique slug and creator indexes.
- `Membership`: User + Organization, role (`ORG_ADMIN`, `OPERATIONS`, `STAFF`), status, join date; unique User/Organization compound index.
- `Invitation`: Organization, normalized email, offered role, hash-only token, inviter User, status/expiry/acceptance; partial unique pending organization/email index.
- `Professional`: immutable Organization, first/last name, optional email/phone/jobTitle/department/employeeId, status, creator/updater User, timestamps; org/status and partial unique org/employeeId indexes.
- `License`: immutable Organization and Professional references; normalized type/number/authority/jurisdiction; UTC date-only issue/expiry; ACTIVE/PENDING_RENEWAL/INACTIVE status; up to 100 renewal subdocuments; creator/updater User references and timestamps. Indexes support organization/professional, organization/status/expiry, and partial unique organization/jurisdiction/type/number.
- Session data: Mongo-backed `credenza_sessions` collection, including authenticated user and active org context; not a domain Mongoose model.

Users relate to organizations through memberships. Organizations own invitations, professionals, and licenses; each license references a professional within the same tenant. Professional and License IDs are tenant-scoped; foreign-org IDs are indistinguishable from missing records. Membership permits future multi-organization participation, but self-service onboarding currently rejects users with any membership record.

License expiry fields are computed at response time, not persisted: `EXPIRED` when expiry date is before today UTC, `DUE_SOON` today through 30 days inclusive, otherwise `VALID`; `daysUntilExpiry` is an integer and negative for expired records. The threshold/date rules are centralized in `services/license-expiry.js` and accept an injected clock.

## Authentication, authorization, and tenant rules

Google auth in `backend/src/modules/auth/` validates state, nonce, PKCE and verified identity, rotates the session after login, and exposes only safe user data. `frontend/hooks/use-auth.ts` and service modules use credentialed requests. Missing/expired sessions are handled as unauthenticated in the frontend; logout remains idempotent.

For organization-scoped endpoints, middleware resolves the user from the server session, obtains `activeOrganizationId` from the server-side session, and validates an ACTIVE membership plus ACTIVE organization. If exactly one active membership exists and context is absent, the middleware may establish it; if multiple exist, selection is required. The frontend can submit an organization ID only to the selection endpoint, where the server checks membership before saving it. Never trust request-body organization, user, owner, or role values.

Unsafe API requests require exact configured frontend Origin; credentialed CORS is restricted to configured origin. Backend authorization is authoritative. Current Professionals access matrix: ORG_ADMIN read/create/edit/archive; OPERATIONS read/create/edit; STAFF read only. Current invitation and membership administration is ORG_ADMIN-only. No complete cross-module RBAC or Platform Super Admin implementation exists.

License permissions: all active members may read; ORG_ADMIN and OPERATIONS may create, edit, and renew; only ORG_ADMIN may archive. The backend enforces these permissions.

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

Phase 3 Professionals implementation and Phase 4 License backend are represented in source. License frontend and real MongoDB index/persistence validation remain outstanding. Retain an auditable record of the project owner's completed Professionals browser checks if needed. Resolve the OneDrive `.next` EPERM environment issue for direct frontend builds without modifying application behavior. Next product work should be separately specified and approved; likely next task is the License frontend, followed by Certificates, Courses, and Compliance, then reminders/notifications/auditability and broader permissions. Do not infer scope from folder names.

For further data on verification, known limitations, and phase chronology, see `DEVELOPMENT_LOG.md`; for detailed architecture and endpoint summary, see `PROJECT_CONTEXT.md`.
