# CREDENZA Project Context

## Project identity and purpose

**CREDENZA** is a SaaS platform intended to help organizations manage professionals, credentials, learning records, and compliance activity. This document records enduring product and architecture context for future contributors. The architecture and roadmap below describe the intended product; they are not evidence that those features are implemented.

## Status: planned architecture versus current implementation

### Implemented foundation

- A standalone Next.js frontend and a standalone Express backend, each with its own package manifest and lockfile.
- A minimal frontend home page and shared root layout/styles.
- Backend environment loading and validation, CORS configuration, JSON parsing, request logging, not-found/error middleware, and a Mongoose connection attempt.
- One API endpoint: `GET /api/health`.
- Empty directory scaffolds for future routes, components, and modular-monolith feature areas.

### Planned product functionality

Authentication, OAuth, onboarding, user and organization management, memberships, invitations, role-based access, professional records, licenses, certificates, courses, compliance workflows, notifications, audit logs, billing, team management, and platform-admin tools are not implemented. Directories and route names are organizational scaffolding only. No business models, controllers, feature routes, services, validators, or tests have been implemented in the feature modules.

## Product architecture

The target is a **multi-tenant, organization-based SaaS** implemented as two separate applications:

1. **Frontend application:** Next.js with the App Router, React, TypeScript, and Tailwind CSS.
2. **Backend application:** Node.js and Express, organized as a **modular monolith**. Feature modules share one application/process and one API boundary; they are not separate microservices.
3. **Persistence:** MongoDB accessed through Mongoose. The connection bootstrap exists, but there are no application schemas or persisted domain relationships yet.

### Tenant and role model (planned)

- **Platform Super Admin:** platform-wide administration and visibility across organizations.
- **Organization Admin:** manages an organization and its members and organization-owned resources.
- **Operations:** organization-scoped operational work, with permissions to be defined during role design.
- **Staff:** organization-scoped access to the workflows assigned to staff, with permissions to be defined during role design.

Every organization-owned read and write must be scoped to an authorized organization. The acting user's membership and permissions must be checked server-side. A client-supplied organization identifier alone must never grant access. Platform Super Admin access is a separate privileged boundary and should be explicitly authorized and audited.

### Authentication and onboarding requirements (planned)

- Support Google OAuth as the planned authentication provider; OAuth credentials and secrets must be provided through environment/secret configuration, never source code.
- Resolve an authenticated identity to a CREDENZA user account.
- Support organization registration/onboarding and creation or association of the initial Organization Admin membership.
- Support invitations, invitation acceptance, and membership lifecycle handling.
- Establish role/permission checks and tenant context before exposing organization data.

The exact OAuth library, session/token model, invitation expiry rules, and role permission matrix have not been selected or implemented in the current codebase.

## Core application modules (planned)

These are product areas, not currently working features:

- Auth and user management
- Organizations, memberships, and invitations
- Professionals
- Licenses and certificates
- Courses
- Compliance
- Notifications
- Audit logs
- Team management (expected to use organization memberships and role assignments)
- Billing
- Platform administration: dashboard, organizations, analytics, activity, and settings

## Data and relationship architecture (planned)

There are currently no Mongoose domain models. The following describes the intended conceptual boundaries and must be refined when schemas are designed:

- A **User** is an account/identity and may participate in more than one organization.
- An **Organization** is a tenant boundary.
- A **Membership** associates one user with one organization and carries that member's organization role/status. This supports users who belong to multiple organizations without storing one global organization role on the user.
- An **Invitation** targets an organization and intended invitee, records the offered role and lifecycle, and becomes or is reconciled with a membership when accepted.
- **Professionals** are organization-owned records; depending on product decisions they may be linked to a user account, but that relationship is not yet specified in code.
- **Licenses, certificates, courses, and compliance records** are organization-scoped and may reference professionals and/or one another as domain requirements are defined.
- **Notifications** and **audit logs** need explicit organization and actor context where applicable; platform-level events require a separate scope.
- **Billing** is organization/subscription related, but no billing schema or backend module is currently scaffolded.

Use MongoDB document references and indexes deliberately. Define uniqueness (for example, organization membership pairs), lifecycle states, deletion/retention rules, and tenant-scoped query patterns before implementing data access. No current collection names, schemas, indexes, or migrations should be inferred from the empty module folders.

## Technology stack in the current manifests

Versions are pinned in the package manifests and lockfiles inspected for this documentation update.

| Area | Current dependency/version |
| --- | --- |
| Frontend framework | Next.js 16.4.6 |
| UI runtime | React 19.3.1, React DOM 19.3.1 |
| Frontend language | TypeScript 6.0.3 |
| Styling | Tailwind CSS 4.3.5 and `@tailwindcss/postcss` 4.3.5 |
| Frontend lint tooling | ESLint 9.39.5, `eslint-config-next` 16.4.6 |
| Backend runtime | Node.js (backend manifest requires `>=20.9.0`; Phase 1 verification used Node 22.16.0) |
| HTTP server | Express 5.3.0 |
| MongoDB ODM | Mongoose 9.13.1 |
| Environment loading / CORS | dotenv 18.0.10 / cors 2.8.6 |

Other exact development dependencies are recorded in `frontend/package.json`; complete resolved trees are captured in the respective lockfiles.

## Current source layout

### Frontend

```text
frontend/
├── app/
│   ├── (auth)/login/                 # empty scaffold
│   ├── (auth)/onboarding/            # empty scaffold
│   ├── dashboard/                   # empty scaffold
│   ├── professionals/                # empty scaffold
│   ├── licenses/                     # empty scaffold
│   ├── certificates/                 # empty scaffold
│   ├── courses/                      # empty scaffold
│   ├── compliance/                   # empty scaffold
│   ├── team/                         # empty scaffold
│   ├── notifications/                # empty scaffold
│   ├── audit-logs/                   # empty scaffold
│   ├── billing/                      # empty scaffold
│   ├── settings/                     # empty scaffold
│   ├── super-admin/
│   │   ├── dashboard/                # empty scaffold
│   │   ├── organizations/            # empty scaffold
│   │   ├── analytics/                # empty scaffold
│   │   ├── activity/                 # empty scaffold
│   │   └── settings/                 # empty scaffold
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                      # minimal foundation page
├── components/
│   ├── layout/ dashboard/ professionals/ licenses/ certificates/
│   ├── courses/ compliance/ team/ super-admin/ common/  # empty scaffolds
├── hooks/ lib/ services/ types/      # empty scaffolds
├── eslint.config.mjs
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
├── package.json
└── package-lock.json
```

Next.js also generated `next-env.d.ts` and `AGENTS.md` during frontend verification. `.next/` and `node_modules/` are generated/installed and ignored; they are not application source.

### Backend

```text
backend/
├── src/
│   ├── config/ (env.js, database.js)
│   ├── modules/
│   │   ├── auth/ users/ organizations/ memberships/ invitations/
│   │   ├── professionals/ licenses/ certificates/ courses/ compliance/
│   │   ├── notifications/ audit-logs/ platform-admin/
│   │   └── each module has empty models/, controllers/, routes/, services/,
│   │       validators/, and tests/ scaffolds
│   ├── middleware/ (error-handler.js)
│   ├── utils/ (logger.js)
│   ├── jobs/                         # empty scaffold
│   ├── app.js
│   └── server.js
├── .env.example
├── package.json
└── package-lock.json
```

## API architecture

### Implemented

- `GET /api/health` returns HTTP 200 and JSON `{ "status": "ok", "message": "CREDENZA backend is running" }`.
- Express middleware configures CORS from `CORS_ORIGIN`, parses JSON, logs method/path/status/duration, returns JSON for unmatched routes, and centralizes errors.
- The API is currently unversioned. The `/api` prefix is present; no module routes or versioning convention is implemented.

### Planned

Feature routes should be mounted through their modular-monolith boundaries and use shared middleware for authentication, tenant resolution, authorization, validation, and error responses. Route naming/versioning, response envelopes, pagination, and API compatibility policy remain design decisions.

## Security and tenant isolation requirements

These are requirements for future implementation, not claims about current protections:

- Validate authentication and authorization on the server for every protected request.
- Derive tenant access from verified membership/privilege records; scope every organization-owned query, update, and delete.
- Prevent insecure direct object references and cross-tenant identifier probing.
- Validate and normalize all request input; do not trust frontend checks.
- Keep OAuth, database, and signing secrets out of source control; use environment/secret management and rotate exposed credentials.
- Apply secure session/token handling, CSRF protections where relevant, rate limiting, safe CORS policy, and production-safe error/log redaction when the auth design is selected.
- Record sensitive administrative actions in auditable events while avoiding secrets and unnecessary personal data in logs.
- Define data retention, deletion, backup, and privacy expectations before storing credential records.

Current code validates `PORT` and the MongoDB URI and defaults the CORS origin; it does not yet provide authentication, tenant isolation, permissions, request schema validation, rate limiting, or audit trails.

## Development roadmap

1. **Phase 1 — Project Foundation and Setup: completed.** Separate frontend/backend foundations, minimal frontend shell, backend health endpoint, configuration and error/logging groundwork.
2. **Phase 2 — Authentication and Organization Onboarding: pending.** Google OAuth, user management, organization registration, membership management, and invitation/acceptance workflow. Define security/session and role/tenant boundaries as part of this phase.
3. **Later phases — Core organization workflows: planned.** Professionals, licenses, certificates, courses, compliance, notifications, audit logs, team, billing, and platform administration. Sequence and detailed acceptance criteria remain to be decided.

## Architectural decisions and constraints

- Keep frontend and backend as separate applications with separate package manifests and dependency trees.
- Keep the backend a modular monolith; do not split feature modules into microservices without an explicit architecture decision.
- Keep feature code within module boundaries (models, controllers, routes, services, validators, tests) as work is added.
- Treat empty folders as scaffolding only; confirm behavior in source code before describing a capability as implemented.
- Do not add mock business/dashboard data or placeholder business behavior as a substitute for real requirements.
- Keep secrets in ignored environment configuration, not source files or documentation.
- Update this context and the development log when decisions, implementation status, or roadmap change.
