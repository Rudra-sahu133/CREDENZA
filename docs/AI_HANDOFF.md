# CREDENZA AI Handoff

## Project identity

CREDENZA is a multi-tenant SaaS application for organizations to manage professional credentials, learning records, and compliance. The frontend and backend are separate projects; the backend is a modular monolith.

## Current phase

- **Phase 1 - Project Foundation and Setup:** completed.
- **Phase 2.1 - Google Authentication:** implemented; live Google OAuth has not been tested.
- **Phase 2.2 - Organization Onboarding:** implemented and locally verified.
- **Next: Phase 2.3 - Membership and Invitation Workflow.** Plan invitation/acceptance and membership lifecycle. Define tenant authorization and future Operations/Staff policies deliberately. Do not expand into unrelated modules without direction.

## Implemented functionality

- Google OAuth/OIDC authorization code flow with PKCE, state/nonce validation, verified identity upsert, and MongoDB-backed sessions.
- Safe `/api/auth/me` user projection, logout with Origin validation, and responsive login UI.
- Authenticated users are directed to `/onboarding`; page checks for an existing active organization before offering create.
- Organization creation assigns the session user as creator and `ORG_ADMIN` on the backend. Organization and membership are provisioned/activated with compensating cleanup on write failure.
- Organization creation only accepts `name` and optional `industry`; the client cannot supply trusted `userId`, `createdBy`, or `role` values.
- No invitation system, Operations/Staff membership support, complete RBAC, super-admin panel, business modules, billing, or payment behavior is implemented.

## Actual source structure

```text
.
|-- docs/{PROJECT_CONTEXT,DEVELOPMENT_LOG,AI_HANDOFF}.md
|-- frontend/
|   |-- app/(auth)/{login,onboarding}/page.tsx
|   |-- app/{dashboard,professionals,licenses,certificates,courses,compliance,team,notifications,audit-logs,billing,settings}/ # scaffolds
|   |-- app/super-admin/{dashboard,organizations,analytics,activity,settings}/ # scaffolds
|   |-- components/{layout,dashboard,professionals,licenses,certificates,courses,compliance,team,super-admin,common}/ # scaffolds
|   |-- hooks/use-auth.ts
|   |-- services/{auth,organizations}.ts
|   |-- types/{auth,organization}.ts
|   |-- lib/ # scaffold
|   `-- package.json package-lock.json and Next/TypeScript configuration
|-- backend/
|   |-- src/config/{env,database}.js
|   |-- src/modules/auth/{controllers,routes,services,validators,tests}/
|   |-- src/modules/users/models/user.model.js
|   |-- src/modules/organizations/{models,controllers,routes,services,validators,tests}/
|   |-- src/modules/memberships/{models,tests}/
|   |-- src/modules/{invitations,professionals,licenses,certificates,courses,compliance,notifications,audit-logs,platform-admin}/ # scaffolds
|   |-- src/middleware/{error-handler,require-authenticated-user}.js
|   |-- src/utils/{app-error,logger}.js
|   |-- src/jobs/ # scaffold
|   |-- src/{app,server}.js
|   `-- package.json package-lock.json and .env.example
|-- README.md
`-- .gitignore
```

Directory scaffolds do not imply implemented features. The actual individual source files are discoverable under the paths above.

## Installed stack

- Node.js `>=20.9.0` (verification runtime: 22.16.0).
- Frontend: Next.js 16.4.6, React/React DOM 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, ESLint 9.39.5.
- Backend: Express 5.3.0, Mongoose 9.13.1, dotenv 18.0.10, cors 2.8.6, `google-auth-library` 11.3.4, `express-session` 1.19.0, `connect-mongo` 6.0.0.
- Frontend and backend have independent package manifests and lockfiles.

## Important files

- Backend environment validation and database connection: `backend/src/config/env.js`, `backend/src/config/database.js`.
- Backend app/API wiring: `backend/src/app.js`; executable startup: `backend/src/server.js`.
- Auth/session: `backend/src/modules/auth/`.
- User model: `backend/src/modules/users/models/user.model.js`.
- Organization model/service/routes/validation: `backend/src/modules/organizations/`.
- Membership model: `backend/src/modules/memberships/models/membership.model.js`.
- Frontend login/onboarding pages: `frontend/app/(auth)/login/page.tsx`, `frontend/app/(auth)/onboarding/page.tsx`.
- Frontend API/auth state: `frontend/services/`, `frontend/hooks/use-auth.ts`, `frontend/types/`.
- Backend environment template: `backend/.env.example`; frontend public API URL template: `frontend/.env.example`.

## Database models

- `User`: Google ID, name, normalized unique email, optional picture, verified-email flag, timestamps; unique Google ID and email indexes.
- `Organization`: name, unique normalized slug, optional industry, immutable `createdBy` User reference, status (`PROVISIONING`, `ACTIVE`, `INACTIVE`), timestamps; unique slug and creator indexes.
- `Membership`: immutable user and organization references, currently `ORG_ADMIN` role, status (`PROVISIONING`, `ACTIVE`, `INACTIVE`), `joinedAt`, timestamps; compound unique `{ user: 1, organization: 1 }` index.

The creator index supports the current one-organization self-service onboarding rule. General multi-org membership management remains planned. Onboarding uses compensating deletes/status changes rather than Mongo transactions to support a standalone MongoDB server.

## API endpoints

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | HTTP 200 service status. |
| GET | `/api/auth/google` | Starts Google OAuth; 503 if auth configuration is missing. |
| GET | `/api/auth/google/callback` | Verifies Google identity and establishes session. |
| GET | `/api/auth/me` | Safe user projection; 401 without an authenticated session. |
| POST | `/api/auth/logout` | Authenticated logout with configured Origin validation. |
| GET | `/api/organizations/current` | Authenticated current org/membership, or both values null. |
| POST | `/api/organizations` | Authenticated creation; body `{ "name": "...", "industry": "..." }` (industry optional); creator and `ORG_ADMIN` are assigned server-side. |

Example empty state: `{ "organization": null, "membership": null }`.

Example create response (IDs/timestamps are illustrative):

```json
{
  "organization": {
    "id": "<organization-id>",
    "name": "Northstar Health",
    "slug": "northstar-health",
    "industry": "Healthcare",
    "status": "ACTIVE",
    "createdAt": "<timestamp>"
  },
  "membership": {
    "id": "<membership-id>",
    "role": "ORG_ADMIN",
    "status": "ACTIVE",
    "joinedAt": "<timestamp>"
  }
}
```

## Environment requirements

- Copy `backend/.env.example` to `backend/.env`, keep credentials private. `MONGODB_URI` is required; `PORT` defaults to 5000.
- `FRONTEND_URL` and `CORS_ORIGIN` default to `http://localhost:3000` and must match.
- Google auth configuration uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, and a `SESSION_SECRET` of at least 32 characters. Missing auth config leaves health available but auth routes return 503.
- `SESSION_COOKIE_SAME_SITE` defaults to `lax`; `none` requires production HTTPS.
- Frontend reads `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:5000`).
- Never display, copy into docs, or commit `.env` values. No live Google sign-in has been tested.

## Last verified results

Run during Phase 2.2:

- `backend`: `node --test --test-force-exit` - 31 passed, 0 failed (includes existing auth tests and new organization/membership tests). Without force-exit the Node test runner retained idle fetch connections after results.
- `frontend`: `npm run lint` - passed.
- `frontend`: `npm run build -- --webpack` - passed; `/`, `/login`, and `/onboarding` were generated.
- `backend`: `npm start` started; `GET /api/health` returned HTTP 200. Unauthenticated `GET /api/organizations/current` returned HTTP 401.
- No organization write was performed against the configured MongoDB. No live Google OAuth was exercised.

## Known limitations

- There is no general RBAC or full tenant authorization framework yet; do not treat the initial membership role as proof that future product routes are secure.
- Only `ORG_ADMIN` is accepted by the Membership model currently. Operations and Staff are future roles.
- If the compensating cleanup itself fails during organization onboarding, the API reports a generic support error; operational repair/reconciliation may be needed.
- Current integration tests do not write to a real database. Live MongoDB and Google provider behavior were not exercised for this phase.

## Next task

**Phase 2.3 - Membership and Invitation Workflow:** design and implement invitation creation, acceptance, and organization membership lifecycle. Establish role/tenant authorization rules before expanding access. Keep Operations/Staff policies explicit, and stay within the modular-monolith design.

## Instructions for the next AI agent

1. Read `docs/PROJECT_CONTEXT.md`, `docs/DEVELOPMENT_LOG.md`, and this handoff.
2. Inspect the actual source code.
3. Verify the current implementation.
4. Compare documentation with the source and identify inconsistencies before changes.
5. Follow the established architecture.
6. Never rewrite existing functionality unnecessarily.
7. Update documentation after every completed task.
8. Never expose secrets or credentials.
9. Ask before making major architectural changes.

These instructions are independent of any particular AI provider.
