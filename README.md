# DoubtSolve

DoubtSolve is a full-stack academic question-and-answer platform where students can ask doubts, discuss solutions, vote on answers and receive real-time notifications. It brings subject-based discussions and community moderation into a single web application.

**Live application:** https://doubt-solver-web.onrender.com/

## Features

- User registration, login and email verification during account creation.
- Email verification link and dedicated check-email and verification screens.
- Admin verification and protected administration dashboard for moderation.
- Create, browse, search and filter doubts by subject.
- Post threaded replies to specific answers, vote and mark accepted answers.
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

## Threaded answers and subject updates

- Signed-in users no longer see the Home page's **Join Free** button. It also stays
  hidden while an existing session is being restored.
- The new-doubt subject picker shows plain subject names without emoji prefixes.
- **Others** replaces **Literature** and appears last in subject lists and search results.
  Existing Literature doubts are preserved and assigned to Others by migration.
- Each answer has a **Reply** action that opens a composer directly underneath it.
  Replies appear beneath their parent with connecting lines and collapsible threads.
  Users can reply to follow-up answers, up to eight nested levels. Indentation is capped
  visually to keep long discussions usable on narrow screens.
- Top-level answers retain accepted-answer/vote sorting; children are chronological.
  Votes, acceptance, author deletion and admin moderation remain available.
- A response to an answer notifies that answer's author. A top-level answer notifies
  the doubt author. Self-replies do not send notifications to the same user.
- New replies appear after the API confirms them and also arrive via Socket.IO. Failed
  submissions preserve the draft and display an inline error so the user can retry.
- Deleting an answer preserves its child replies, which become top-level answers.
  Deleting a user similarly preserves other users' replies to that user's removed answers.
  Deleting an entire doubt still removes the complete discussion.

The existing reply creation endpoint accepts an optional parent ID:

```http
POST /api/doubts/:doubtId/replies
Authorization: Bearer <token>
Content-Type: application/json

{ "body": "Can you explain this step?", "parentReplyId": "<answer-id>" }
```

Omit `parentReplyId` or send `null` for a top-level answer. The server rejects missing,
malformed or cross-doubt parent IDs, and excessive nesting. Replies must contain 1 to
20,000 characters. API reply collections remain flat and include `parentReplyId`; the
frontend builds the tree and merges live events by reply ID to avoid duplicates.

### Deploying these updates

Migration `20261128090000_threaded_replies_and_others` adds the nullable parent relation
and index, then renames/merges Literature into Others while preserving all doubts.
Existing replies remain top-level answers. No database reset or reseeding is needed.
The existing Render `npm run start:deploy` command applies this migration automatically.
Deploy both frontend and backend from the updated `main` branch; the backend build
regenerates Prisma Client. Existing environment variables stay the same.

Tests in `backend/test/reply-threads.test.js` cover root/nested creation, parent validation,
thread depth, notification recipients and cache outages. Tests in
`frontend/test/reply-threads.test.jsx` cover tree construction, targeted submissions,
collapse/expand, ordering and preservation of failed drafts. These complement the existing
authentication, moderation and deployment tests. Database operations use test doubles;
they are not a production load test or full browser end-to-end coverage.

Validation for the 28 November 2026 update: **31 backend tests and 21 frontend tests
passed**. Prisma validation and client generation, frontend lint, and the production
build also completed successfully.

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

Files added for threaded conversations: `backend/src/services/replyThreadService.js`,
`backend/test/reply-threads.test.js`, `frontend/src/utils/replyThreads.js`,
`frontend/src/components/reply/ReplyThread.jsx`, and `frontend/test/reply-threads.test.jsx`.
Related updates are in the Prisma schema and subject seed; reply, subject and search
controllers; notification service; Home, CreateDoubt and DoubtDetail pages; ReplyCard,
ReplyForm and component styles.
