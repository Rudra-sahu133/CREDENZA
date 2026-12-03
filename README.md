# CREDENZA

CREDENZA is a SaaS platform for managing professional credentials and organizational compliance. The current implementation provides separate frontend and backend applications, Google authentication, organization onboarding, and an initial team invitation and membership workflow. Broader business workflows remain planned.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS
- Backend: Node.js, Express, ES modules, Mongoose, MongoDB
- Authentication: Google OAuth 2.0 / OpenID Connect with PKCE and server-side sessions

## Requirements

- Node.js 20.9 or newer
- npm
- MongoDB instance for database-backed development (the health endpoint remains available if MongoDB is offline)

## Frontend

```sh
cd frontend
npm install
npm run dev
```

Visit http://localhost:3000 and select **Sign in**, or go directly to http://localhost:3000/login. `NEXT_PUBLIC_API_BASE_URL` defaults to `http://localhost:5000`; see `frontend/.env.example` if the API is hosted elsewhere. To create a production build, run `npm run build`; serve it with `npm start`.

On this OneDrive-synced Windows workspace, use `npm run build -- --webpack` if the default Turbopack build encounters an `EPERM` while cleaning generated `.next` output.

## Backend

Before starting for the first time, create `backend/.env` from `.env.example` only if `.env` does not already exist. If it exists, preserve it and add/update the required variables without replacing unrelated local settings. On PowerShell: `if (!(Test-Path .env)) { Copy-Item .env.example .env }`; on macOS/Linux: `test -f .env || cp .env.example .env`.

```sh
cd backend
npm install
npm run dev
```

The API listens on port 5000 by default. `GET http://localhost:5000/api/health` returns service status.

## Environment configuration

Backend configuration is read from `backend/.env`; see [backend/.env.example](backend/.env.example). Set `MONGODB_URI` to a valid MongoDB connection URI. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, and a random `SESSION_SECRET` (at least 32 characters) to enable Google authentication. `PORT` defaults to 5000; `FRONTEND_URL` and `CORS_ORIGIN` default to `http://localhost:3000`. Until Google OAuth and session settings are configured, the backend and health endpoint still start, while `/api/auth/*` returns HTTP 503 with the missing configuration names. The `.env` file is ignored by Git.

### Google OAuth setup

1. In Google Cloud Console, create/select a project and configure its OAuth consent screen for the intended audience.
2. Create an OAuth client ID of type **Web application**.
3. Add the frontend origin (local default `http://localhost:3000`) as an authorized JavaScript origin.
4. Add the exact backend callback URL (local default `http://localhost:5000/api/auth/google/callback`) as an authorized redirect URI.
5. Copy the client ID and secret into `backend/.env`. Generate a private session secret, for example with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
6. Keep the client secret and session secret server-side. Never commit `backend/.env` or place these values in frontend environment variables.

For production, use HTTPS callback/frontend URLs. The session cookie is HTTP-only and Secure in production. If frontend and API are cross-site, configure `SESSION_COOKIE_SAME_SITE=none` over HTTPS; otherwise the default `lax` setting is suitable for local development and same-site deployments.

## Development commands

| Location | Command | Purpose |
| --- | --- | --- |
| `frontend/` | `npm run dev` | Start Next.js development server |
| `frontend/` | `npm run build` | Build frontend for production |
| `frontend/` | `npm start` | Serve production build |
| `frontend/` | `npm run lint` | Lint frontend |
| `backend/` | `npm run dev` | Start backend with file watching |
| `backend/` | `npm start` | Start backend |
| `backend/` | `npm test` | Run backend auth tests |

Frontend and backend have independent package manifests and dependency trees.

## Authentication endpoints

- `GET /api/auth/google` starts Google sign-in.
- `GET /api/auth/google/callback` validates the OAuth transaction and establishes the server session.
- `GET /api/auth/me` returns the current user or HTTP 401 when unauthenticated.
- `POST /api/auth/logout` destroys the authenticated session and requires the configured frontend origin.

Google sign-in has not been verified against live Google credentials in this repository. The Google authentication callback creates a user identity; the separate onboarding flow creates the organization and initial membership. For current implementation status and roadmap, see [docs/AI_HANDOFF.md](docs/AI_HANDOFF.md).

## Organization onboarding endpoints

- `GET /api/organizations/current` requires an authenticated session and returns the active organization and membership, or `{ "organization": null, "membership": null }`.
- `POST /api/organizations` requires an authenticated session and accepts only an organization `name` and optional `industry`. The backend assigns the creator and initial `ORG_ADMIN` membership.

Users who sign in are directed to `/onboarding` to create their first organization.

## Team and invitation endpoints

- `GET /api/memberships` lists safe member details for the active organization.
- `PATCH /api/memberships/:membershipId/role` and `/status` let an Organization Admin manage member role/status while preserving at least one active Organization Admin.
- `POST /api/invitations`, `GET /api/invitations`, `POST /api/invitations/:invitationId/resend`, and `/revoke` are Organization Admin operations scoped to the active organization.
- `POST /api/invitations/accept` accepts a token for an authenticated Google user with a verified matching email.

The active organization is resolved from server-side session context and an active membership check. There is no organization switcher or complete RBAC policy yet. Development invitations use a local outbox under ignored `backend/.local-mail/`; production delivery requires SMTP configuration. See [docs/AI_HANDOFF.md](docs/AI_HANDOFF.md) and `backend/.env.example` for current details.
