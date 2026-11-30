# CREDENZA AI Handoff

## Identity and purpose

CREDENZA is a SaaS application foundation for organization-based professional credential and compliance management. The target architecture is a separate Next.js frontend plus an Express modular-monolith backend backed by MongoDB/Mongoose.

## Current phase

- **Phase 1: Project Foundation and Setup — completed.**
- **Phase 2: Authentication and Organization Onboarding — pending.**

## Completed implementation

- Separate frontend and backend packages with lockfiles.
- Frontend Next.js App Router, React, TypeScript, Tailwind configuration, a minimal CREDENZA home page, and empty future route/component directories.
- Backend Express app with ES modules, dotenv configuration and validation, CORS, Mongoose connection handling, request logging, centralized not-found/error handling, and graceful database-connect failure behavior.
- The only implemented API endpoint is `GET /api/health`.
- Root README and Git ignore configuration.

**Planned only:** Google OAuth, authentication/session handling, users, organizations/onboarding, memberships, invitations and acceptance, roles/permissions, and all business workflows. Empty folders do not represent working routes or data models.

## Actual folder structure

```text
.
├── docs/                              # project context, log, handoff
├── frontend/
│   ├── app/
│   │   ├── (auth)/login/ onboarding/
│   │   ├── dashboard/ professionals/ licenses/ certificates/ courses/
│   │   ├── compliance/ team/ notifications/ audit-logs/ billing/ settings/
│   │   ├── super-admin/dashboard/ organizations/ analytics/ activity/ settings/
│   │   ├── globals.css layout.tsx page.tsx
│   ├── components/
│   │   ├── layout/ dashboard/ professionals/ licenses/ certificates/
│   │   ├── courses/ compliance/ team/ super-admin/ common/
│   ├── hooks/ lib/ services/ types/
│   ├── eslint.config.mjs next.config.ts postcss.config.mjs tsconfig.json
│   ├── package.json package-lock.json
│   └── next-env.d.ts AGENTS.md        # generated during frontend setup/verification
├── backend/
│   ├── src/config/                    # env.js, database.js
│   ├── src/modules/{auth,users,organizations,memberships,invitations,
│   │   professionals,licenses,certificates,courses,compliance,
│   │   notifications,audit-logs,platform-admin}/
│   │   └── each module: models/ controllers/ routes/ services/ validators/ tests/
│   ├── src/middleware/                # error-handler.js
│   ├── src/utils/                     # logger.js
│   ├── src/jobs/                      # empty scaffold
│   ├── src/app.js src/server.js
│   ├── .env.example package.json package-lock.json
└── README.md .gitignore
```

Feature module and frontend route/component directories are scaffolds (with `.gitkeep` files), not implementations. Installed `node_modules/` and generated frontend `.next/` output are ignored and omitted above.

## Installed stack and versions

- Node.js backend engine requirement: `>=20.9.0`; previous verification used Node 22.16.0.
- Frontend: Next.js 16.4.6, React 19.3.1, React DOM 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, `@tailwindcss/postcss` 4.3.5.
- Backend: Express 5.3.0, Mongoose 9.13.1, dotenv 18.0.10, cors 2.8.6.
- Exact full dependency sets are in `frontend/package.json` and `backend/package.json`; lockfiles pin resolved dependency trees.

## Important configuration and source files

- `frontend/package.json`, `frontend/next.config.ts`, `frontend/tsconfig.json`, `frontend/postcss.config.mjs`, `frontend/eslint.config.mjs`
- `frontend/app/layout.tsx`, `frontend/app/globals.css`, `frontend/app/page.tsx`
- `backend/package.json`, `backend/.env.example`
- `backend/src/config/env.js`, `backend/src/config/database.js`
- `backend/src/app.js`, `backend/src/server.js`
- `backend/src/middleware/error-handler.js`, `backend/src/utils/logger.js`
- Root `README.md` and `.gitignore`

## API endpoints

| Method | Path | Current behavior |
| --- | --- | --- |
| GET | `/api/health` | Returns HTTP 200 JSON `{ "status": "ok", "message": "CREDENZA backend is running" }` |

No authentication, onboarding, user, organization, or business API routes currently exist.

## Environment requirements

Backend loads `backend/.env` using dotenv. Copy `backend/.env.example` to `.env` and set `MONGODB_URI` for the intended MongoDB instance. `PORT` defaults to 5000 and `CORS_ORIGIN` defaults to `http://localhost:3000`; both are represented in the example file. Environment validation rejects invalid ports or missing/invalid MongoDB URIs. The server logs a MongoDB connection failure and still starts the health API. Keep `.env` and credentials private; `.env` is ignored by Git.

## Known limitations

- Frontend is a minimal landing shell; scaffolded routes do not render feature pages.
- No Mongoose domain schemas, collections, seeds, migrations, or repository/data-access layer exist.
- No auth, Google OAuth, sessions/tokens, user/org onboarding, invitations, membership/role checks, or tenant isolation exists.
- No business endpoints, dashboard data, billing implementation, or job processing exists.
- The API currently has one health endpoint and no versioning policy.
- Dependency install/build/health checks below were reported in the previous implementation run; they have not been rerun as part of this documentation-only task.

## Last verified results

Reported by the previous implementation run (exact date not recorded): frontend production build passed; frontend dev server returned HTTP 200 for `/`; backend started on port 5000; `GET /api/health` returned HTTP 200 and the expected status JSON; MongoDB-unavailable startup still served health with HTTP 200; dependency installation reported zero vulnerabilities for both projects. No dedicated automated test suite was reported.

## Exact next phase and task

**Phase 2: Authentication and Organization Onboarding** — pending; do not treat any item below as implemented. Planned work:

1. Google OAuth.
2. User management.
3. Organization registration.
4. Membership management.
5. Invitation creation and acceptance workflow.

Before implementation, establish the auth/session approach, organization onboarding states, membership lifecycle, role/permission matrix for Platform Super Admin, Organization Admin, Operations, and Staff, and tenant isolation rules. Keep this work within the existing modular monolith and separate frontend/backend architecture. Do not begin later business modules as part of Phase 2 unless the user updates scope.

## Instructions for the next AI agent

1. Read `docs/PROJECT_CONTEXT.md`, `docs/DEVELOPMENT_LOG.md`, and this `docs/AI_HANDOFF.md`.
2. Inspect the actual source code and package manifests.
3. Verify the current implementation and relevant commands/results.
4. Compare documentation with source code and identify inconsistencies before making changes.
5. Follow the established architecture and preserve module boundaries.
6. Never rewrite existing functionality unnecessarily.
7. Update all relevant documentation after each completed task; record only observed dates, commits, and verification results.
8. Never expose secrets or credentials in code, logs, commits, or documentation.
9. Ask the user before making major architectural changes.

These instructions are provider-independent and apply to any AI agent or human contributor continuing the project.
