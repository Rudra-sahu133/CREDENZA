# CREDENZA

CREDENZA is a SaaS platform foundation for managing professional credentials and organizational compliance. Phase 1 provides separate frontend and backend applications; business workflows are intentionally not implemented.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS
- Backend: Node.js, Express, ES modules, Mongoose, MongoDB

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

Visit http://localhost:3000. To create a production build, run `npm run build`; serve it with `npm start`.

## Backend

```sh
cd backend
npm install
Copy-Item .env.example .env # PowerShell; on macOS/Linux: cp .env.example .env
npm run dev
```

The API listens on port 5000 by default. `GET http://localhost:5000/api/health` returns service status.

## Environment configuration

Backend configuration is read from `backend/.env`; see [backend/.env.example](backend/.env.example). Set `MONGODB_URI` to a valid MongoDB connection URI and optionally set `PORT` and `CORS_ORIGIN`. Missing or invalid configuration is reported at startup without exposing credentials. The `.env` file is ignored by Git.

## Development commands

| Location | Command | Purpose |
| --- | --- | --- |
| `frontend/` | `npm run dev` | Start Next.js development server |
| `frontend/` | `npm run build` | Build frontend for production |
| `frontend/` | `npm start` | Serve production build |
| `backend/` | `npm run dev` | Start backend with file watching |
| `backend/` | `npm start` | Start backend |

Frontend and backend have independent package manifests and dependency trees.
