# DoubtSolve

DoubtSolve is a full-stack academic question-and-answer platform where students can ask doubts, discuss solutions, vote on answers and receive real-time notifications. It brings subject-based discussions and community moderation into a single web application.

**Live application:** https://doubt-solver-web.onrender.com/

## Features

- User registration, login and email verification during account creation.
- Email verification link and dedicated check-email and verification screens.
- Admin verification and protected administration dashboard for moderation.
- Create, browse, search and filter doubts by subject.
- Post replies, vote and mark accepted answers.
- Image attachments and user profiles.
- Real-time notifications and typing indicators using Socket.IO.
- Unique doubt-view tracking.
- Authentication rate limiting and upload handling.
- Docker-based development and deployment configuration for Render.

## Technology stack

| Layer                     | Technology                                             |
| ------------------------- | ------------------------------------------------------ |
| Frontend                  | React, Vite, React Router, Axios, CSS                  |
| Backend                   | Node.js, Express                                       |
| Database                  | PostgreSQL, Prisma ORM                                 |
| Real-time communication   | Socket.IO                                              |
| Supporting infrastructure | Redis, Docker, Nginx                                   |
| Testing                   | Backend automated tests, Vitest, React Testing Library |
| Deployment                | Render                                                 |

## Project structure

```text
doubt-solver-platform/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   ├── test/
│   ├── .env.example
│   └── Dockerfile
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── services/
│   ├── test/
│   ├── scripts/
│   ├── uploads/
│   ├── server.js
│   ├── .env.example
│   └── Dockerfile
├── docker-compose.yml
├── docker-compose.dev.yml
├── render.yaml
├── README.md
└── Info.md
```

## Local development

### Prerequisites

- Node.js (use the version specified in `.node-version`) and npm
- PostgreSQL and Redis instances accessible to the backend
- Email delivery credentials for account verification
- Docker and Docker Compose (optional)

From the project root, create local environment files in PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Populate the environment files using their existing keys. Configure the database connection, authentication secret, Redis connection, frontend/backend URLs, email delivery settings and administrator authorization settings as required by the implementation. Never commit credentials or `.env` files.

### Backend

```powershell
cd backend
npm install
npx prisma generate
npx prisma validate
npx prisma migrate deploy
node prisma/seed-subjects.js
node server.js
```

Use a development database for local setup. The optional `prisma/seed-showcase.js` script is intended for showcase data; review it before running it against any database.

### Frontend

Open another terminal from the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite. Ensure the frontend API configuration points to the running backend.

### Docker

The repository contains development and deployment Compose configurations. After configuring environment variables, inspect the resolved development configuration and start it from the project root:

```powershell
docker compose -f docker-compose.dev.yml config
docker compose -f docker-compose.dev.yml up --build
```

Stop the development services with `docker compose -f docker-compose.dev.yml down`.

## Account verification and administration

New users register and receive an email verification link. The check-email screen guides them through verification, and the verification page processes the token. The backend includes dedicated email, verification and rate-limiting services. Email verification establishes ownership of the registered email address; administrative authorization is a separate permission check.

The admin dashboard is backed by admin routes, middleware and moderation services. Administrative operations include deleting doubts, replies and users, and removing uploaded media. Admin privileges must be configured through the backend's supported authorization mechanism, not granted by frontend state.

## Deployment

The repository includes `render.yaml`, separate frontend and backend Dockerfiles, and an Nginx configuration. Configure the Render services using the blueprint and the actual environment templates. Set the production database, Redis, authentication, mail delivery, allowed frontend origin and public verification-link URL before deploying. Apply committed Prisma migrations to the production database and verify the registration-to-email-verification flow on the live application.

## Testing

Run `npm run` in each application directory to inspect the available scripts, then run the configured test command (typically `npm test`). The repository includes tests for email verification, verification configuration, moderation, deployment and unique views, plus frontend verification tests.
