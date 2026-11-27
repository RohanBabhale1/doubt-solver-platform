# DoubtSolve: Project Explanation and Interview Guide

This guide describes the code currently in this repository. Use the suggested answers as preparation, not a script to memorize. Adapt statements about personal contribution to what you actually did. Planned improvements are explicitly separate from implemented features. Never disclose real environment credentials during an interview.

## 1. Thirty-second introduction

> DoubtSolve is a full-stack academic question-and-answer platform. Students can post subject-specific questions with images, answer each other, vote on useful replies and accept a solution. I used React for the interface, Express for the API, PostgreSQL with Prisma for persistent data, Redis for caching and token revocation, and Socket.IO for live updates. The deployed application uses Render, Neon, Upstash and Cloudinary. A key focus was keeping notifications consistent with database changes and making the transition from localhost to cloud hosting work correctly.

## 2. Two-minute explanation

> Students often discuss academic doubts in group chats, where useful answers become difficult to find. DoubtSolve organizes those discussions around subjects and individual questions. A visitor can browse and search; a registered user can post questions, contribute answers, vote and receive notifications.
>
> The React application calls an Express REST API. PostgreSQL stores the permanent records and their relationships. Redis supports short-lived cache entries, logout-token revocation, posting limits and online presence. Socket.IO delivers new replies, vote updates, accepted-answer events and personal notifications without a full page refresh. Images are uploaded through the backend to Cloudinary, and only their URLs are stored in the database.
>
> The application is a modular monolith with one backend instance, rather than a microservice system. Replies, upvotes and accepted answers save notifications in the same database transaction as the corresponding action. Live delivery happens after commit. Notifications remain available if the user was offline. The current hosting is a free demonstration deployment, so I distinguish functional correctness from production availability and scale guarantees.

## 3. Problem, users and scope

- **Problem:** academic questions and answers are fragmented across informal chats.
- **Audience:** students helping other students; the code does not verify university membership.
- **Value:** searchable questions, subject organization, visible answers, community voting and accepted solutions.
- **Implemented:** registration/login/logout, profiles, image attachments, question and reply operations, voting, accepted answers, notifications, search, filtering, pagination, live typing and unique view tracking.
- **Implemented additions:** Brevo email verification and administrator moderation of users, posts, replies and referenced uploads.
- **Not implemented:** AI-generated answers, video calls, general email notifications, browser push notifications, verified experts, payment plans or moderation audit history.
- **Demo content:** labeled fictional accounts and sample discussions demonstrate features. They are not evidence of real adoption or concurrent activity.

### Why not just use a group chat?

A chat emphasizes chronology. This project emphasizes a question, its answers, its subject and its resolution status. Search and accepted answers help users find a discussion later.

### Is this unique compared with existing Q&A sites?

The underlying idea is established. The project demonstrates implementation and engineering decisions, with an academic focus. Do not claim the Q&A concept itself is new.

## 4. Architecture

```text
Browser: React + React Router + Axios + Socket.IO client
       | HTTPS REST requests       | Socket.IO connection
       +---------------------------+
                     |
           Express + Socket.IO server
              |          |          |
         Prisma       ioredis    Cloudinary SDK
              |          |          |
        PostgreSQL     Redis     Image storage/CDN
```

| Component | Responsibility | Reason for choosing it |
| --- | --- | --- |
| React | Pages, reusable components and state | Component-based interface and ecosystem |
| Vite | Development server and production build | Straightforward SPA tooling |
| React Router | Browser-side routes | Navigate among questions, profiles and auth pages |
| Axios | HTTP client and interceptors | Central place for API base URL and bearer token |
| Node.js / Express | HTTP routing and business operations | JavaScript across the stack; suitable for I/O-heavy work |
| Socket.IO | Rooms, events and reconnection | Higher-level real-time protocol with transport fallback |
| PostgreSQL | Durable relational data | Foreign keys, uniqueness constraints and transactions |
| Prisma | Schema, migrations and database access | Centralized data model and structured queries |
| Redis | Temporary shared state | TTL support, counters and set operations |
| Cloudinary | Images and avatars | Uploaded files survive backend restarts |
| Docker Compose | Local infrastructure or full local stack | Reproducible service setup |

### Is it a monolith or microservices?

A modular monolith: routes, controllers, middleware and services are separate modules inside one backend process. Hosting the database separately does not make the application microservices.

### Why Node.js?

Most work waits for databases or network services. Node handles concurrent I/O without a thread per request. CPU-heavy tasks can still block the event loop; workers or separate services would be appropriate for those workloads.

### Why PostgreSQL instead of MongoDB?

Users, questions, replies and votes have structured relationships. Transactions and composite uniqueness constraints are useful here. MongoDB could implement the product too; the choice is about fit, not one database being universally better.

### Why Prisma?

It provides a schema, generated client and versioned migrations. This project uses JavaScript, so do not claim that all application code is statically type-checked just because Prisma generates types. Database constraints still provide essential enforcement.

## 5. Repository map

- `frontend/src/pages`: Home, DoubtList, DoubtDetail, CreateDoubt, Login, Register, Profile and Notifications.
- `frontend/src/components`: question/reply cards, navigation, avatars and notification UI.
- `frontend/src/context`: authentication and shared socket state.
- `frontend/src/services/api.js`: API requests and token/visitor headers.
- `frontend/src/utils/media.js`: resolves absolute cloud URLs and relative local media paths.
- `backend/server.js`: creates the HTTP server and attaches Socket.IO.
- `backend/src/app.js`: CORS, body parsing, routes, static uploads and error middleware.
- `backend/src/controllers`: endpoint-specific behavior.
- `backend/src/middleware`: authentication, optional viewer identity, uploads, rate limits and errors.
- `backend/src/services/notificationService.js`: transactional notification creation and post-commit delivery.
- `backend/src/services/viewService.js`: unique view tracking.
- `backend/src/services/uploadService.js`: local versus Cloudinary storage.
- `backend/prisma`: database schema, migrations and deliberate seed scripts.
- `backend/test`: regression tests.
- `render.yaml`: deployment configuration.
- `postman`: collection for manual API exploration; confirm it matches current routes before demonstrations.

## 6. Database design

| Model | Main purpose | Important relationships / constraints |
| --- | --- | --- |
| User | Name, email, hashed password, bio and avatar | Unique email; owns questions and replies |
| Subject | Academic category | Unique name; has many questions |
| Doubt | Question title/body, image, status and views | Belongs to author and subject |
| Reply | Answer, accepted flag and vote count | Belongs to question and author |
| Vote | Records who voted for a reply | Unique `(replyId, userId)` |
| Notification | Message, type, read status and reference | Belongs to recipient user |
| DoubtView | Identity counted for a question | Composite primary key `(doubtId, viewerKey)` |

Most entities use UUID string identifiers. The showcase seed deliberately uses stable identifiers for its demo discussions. IDs are not authorization checks.

### Relationships

- User to Doubt: one-to-many.
- Subject to Doubt: one-to-many.
- Doubt to Reply: one-to-many.
- User to Reply: one-to-many.
- User to Reply voting: many-to-many through Vote.
- User to Notification: one-to-many.
- Doubt to DoubtView: one-to-many, unique per viewer key.

### Indexes

The schema indexes question subject, author and creation time; reply question ID; and notification user/read status. Unique constraints also create indexes. Indexes improve selected reads but cost storage and writes. For further optimization, use actual query plans and measurements.

### Why keep voteCount if votes already exist?

It is a denormalized counter for convenient reads and sorting. Vote insertion/deletion and counter changes are performed in a transaction. The trade-off is maintaining consistency; reconciliation from Vote rows is a useful operational safeguard.

### What happens on deletion?

The schema uses cascade deletion for several user/question/reply relationships, so deleting a question removes its replies and their votes, as well as view records. Notification reference IDs are plain strings rather than foreign keys to every possible target, so references can become stale. Cloudinary asset cleanup is not automatically coupled to all record deletions.

### Does the database guarantee only one accepted answer?

The controller clears the previous accepted flag and accepts the chosen reply in one transaction. There is no database-level partial unique index enforcing one accepted reply per question. Concurrent acceptance requests need stronger locking/isolation or a suitable constraint for a robust guarantee.

## 7. Registration, login and logout

### Registration

1. Client sends name, email and password.
2. Backend validates required fields, basic email shape and password length.
3. Password is hashed with bcryptjs; current cost factor is 10.
4. User is inserted into PostgreSQL; unique email prevents duplicates.
5. Backend stores a hashed verification token and requests a Brevo email. No JWT is returned until verified login. Public responses do not reveal whether an address already exists.

### Login

1. Find the user by normalized email.
2. Compare supplied password with the stored bcrypt hash.
3. Require a verified email (and reject fictional demo accounts), then sign a token containing user identity and an expiry (currently seven days).
4. Client stores the token in localStorage and uses it as a bearer token.
5. AuthContext retrieves the current profile when restoring a session.

### Protected request

The middleware checks the Authorization header, checks Redis for token revocation and verifies the JWT signature/expiry before passing the identity to the controller.

### Logout

The token is blacklisted in Redis for its remaining lifetime. Matching sockets are disconnected, and the frontend clears its local session.

### Is JWT encrypted?

No. A normal signed JWT protects integrity, not confidentiality. Its payload can be read. Never put passwords or secrets into token claims.

### Why is logout stateful if JWT is stateless?

Signature verification is stateless, but immediate revocation requires server-side state. Redis stores that revocation state until token expiry.

### What are the security limitations?

- localStorage tokens are accessible to injected JavaScript. HttpOnly/Secure cookies with appropriate CSRF protection are an alternative to evaluate.
- Email verification is implemented; password reset and refresh-token rotation remain future work.
- Basic input checks exist, but comprehensive schema validation and length bounds are future work.
- CORS controls browser access; it is not authentication and does not stop non-browser callers.
- Prisma structured queries reduce injection risks, but future raw SQL must still be parameterized.
- Redis failure currently causes protected REST requests to be reported as invalid-token errors; a distinct service-unavailable response would be clearer.
- A production review should cover security headers, login throttling, dependency updates, account abuse and upload validation.

## 8. Posting a question with an image

1. A signed-in user submits multipart form data.
2. Authentication and question posting limits run before upload processing.
3. Multer accepts JPEG/PNG MIME types with a 5 MB limit.
4. With Cloudinary selected, the backend uploads the in-memory file using server-only credentials.
5. The returned HTTPS URL is stored in the Doubt record.
6. The popular-question cache is invalidated and a new-question socket event is emitted.

### Why not save uploaded files on Render?

The free backend filesystem is ephemeral. A restart or deployment can remove files. Cloudinary keeps media independent of backend lifetime. Local disk uploads remain available for local development.

### Is MIME checking enough?

No. MIME metadata is supplied by the client. File-signature checks, decoding/re-encoding and abuse controls would strengthen validation. Also, an image upload can succeed before a database write fails, leaving an orphaned asset; compensation or cleanup jobs would improve this.

## 9. Reply and notification flow

1. Authenticate the reply author and validate the question/body.
2. Start a PostgreSQL transaction.
3. Record the author as a unique viewer if necessary.
4. Insert the reply.
5. Create a notification for the question author, excluding a reply to their own question.
6. Commit the database transaction.
7. Emit the personal notification, invalidate the question cache and emit the new reply to its room.
8. Return the created reply to the client.

Upvotes and accepted answers use the same notification transaction pattern. The notification types used are `REPLY_RECEIVED`, `VOTE_RECEIVED` and `ANSWER_ACCEPTED`.

### What if the recipient is offline?

The notification remains in PostgreSQL. The client fetches saved notifications on return; socket reconnection also triggers relevant refreshes.

### Is live delivery exactly once?

No. Database atomicity is different from network delivery guarantees. If the process fails after commit but before emission, the stored notification survives but the instant event may be missed. Fetching saved state repairs the UI. A transactional outbox and idempotent delivery worker would be a stronger future design.

### Are these push notifications?

They are in-app notifications sent through Socket.IO, not operating-system/browser push notifications or email.

### Does it use Kafka?

No. Kafka existed in an earlier architecture and was removed, including its dependency, consumers, producer and ZooKeeper containers. The current single-process app uses database transactions plus Socket.IO. Explain the final design, not the abandoned version. An event broker would become useful for independent consumers, replay and buffered asynchronous workloads, but would add operational complexity.

## 10. Real-time communication

- REST endpoints perform mutations; Socket.IO distributes resulting UI events.
- Public question rooms use `doubt:<id>`.
- Authenticated personal rooms use `user:<id>`.
- Socket authentication verifies the JWT, revocation status and user existence.
- Personal room identity comes from the verified token, not a user-supplied ID.
- Typing events use the server-resolved user name and require room membership.
- Guest sockets can observe public questions but do not receive personal notifications.
- Token expiry disconnects an authenticated socket; incoming authenticated events also check revocation.
- The client reconnects and rejoins the question room after interruption.

### Is Socket.IO just WebSocket?

No. Socket.IO is a library/protocol that commonly uses WebSocket and can fall back to polling. A raw WebSocket client is not automatically compatible with a Socket.IO endpoint.

### Why separate REST and sockets?

REST gives explicit request validation and responses for writes. Sockets give subscribers timely updates. PostgreSQL remains the source of truth.

### Can it run on multiple backend instances?

Not correctly for all real-time behavior without more work. The current room adapter is in-memory. A shared adapter, cross-instance logout propagation, appropriate routing and robust presence tracking would be needed. The Redis client used for caching is not already a Socket.IO Redis adapter.

## 11. Redis, caching and rate limits

- Question details are cached for about 120 seconds.
- Popular-question results use a short cache, commonly 300 seconds in current controllers.
- Mutations invalidate relevant keys, but cache invalidation is not comprehensive across every edit path.
- View counts are read from PostgreSQL when returning question details so cached bodies do not freeze the displayed count.
- Revoked tokens have TTLs matching their remaining validity.
- Presence uses an `online:users` set, with cleanup when the last local socket leaves a personal room.

### What is the rate-limiting algorithm?

A counter with expiry, effectively a fixed window anchored to the first counted request, not a sliding-window algorithm. Question creation is wired to a limit of 10 per hour per authenticated user. A 50-per-hour reply limiter is defined but is not wired into the reply route; do not claim it is enforced.

### What happens when Redis fails?

Behavior varies. The rate limiter fails open. Auth revocation checks fail closed, though the error currently appears as an authentication error. Some controllers directly await cache calls, so Redis failure can cause an API error even after a database change committed. Improving failure handling and mutation retry semantics is a real next step.

### Is the rate-limit increment fully atomic?

Redis INCR is atomic, but INCR followed by EXPIRE is two commands. A failure between them can leave a counter without expiry. A Lua script or appropriate transactional approach would improve this.

### Is online presence exact?

It is approximate and designed for one instance. Abrupt process termination can leave stale Redis entries. Heartbeats with expiring presence records would be more reliable. Total registered users must not be presented as proof of currently active users.

## 12. Unique views

- Logged-in identities use `user:<id>`; guest identities use a browser-generated visitor ID.
- The frontend stores the guest ID in localStorage and sends `X-Visitor-Id`.
- The database composite key prevents repeat insertions for the same question/viewer.
- The service inserts with duplicate skipping and increments only if a row was inserted.
- That insertion and increment share a transaction.
- A first reply uses the same account-based identity and transaction mechanism.
- A migration backfilled distinct existing reply authors and preserved larger old totals.

### Why can a guest who logs in count twice?

Anonymous browser identity and account identity are separate; there is no identity merge. Clearing browser storage also creates a new guest identity. This is a useful approximate engagement counter, not fraud-proof unique-human analytics.

### Why were there two demo replies and zero views earlier?

The seed inserted replies directly without page visits, and the older endpoint returned a pre-increment or cached count. Unique viewer records, updated responses and a backfill addressed those specific issues.

## 13. Voting and concurrency

A user cannot vote for their own reply. The unique vote key prevents duplicate active votes from the same account. Toggling adds/removes the Vote row and updates the counter in a database transaction.

Transactions do not solve every race automatically. The current toggle checks for an existing vote before the transaction. Concurrent requests can conflict and need better conflict handling/retries or a more explicit idempotent vote API. A constraint prevents duplicate rows; it does not guarantee every simultaneous toggle has intuitive behavior.

## 14. Search, sorting and pagination

- Search uses case-insensitive substring matching on title/body through Prisma.
- It is not PostgreSQL full-text search or Elasticsearch.
- Subject filtering narrows questions by category.
- Newest/popular/unsolved views support discovery.
- Listing endpoints use offset pagination with skip/take and total counts.
- For large datasets, enforce strict page-size bounds, consider cursor pagination and evaluate full-text or trigram indexes.

## 15. Frontend decisions

AuthContext shares session state; SocketContext shares the socket instance. Page-local state handles form fields, loading and errors. A centralized Axios client attaches the token and visitor ID. React Router handles SPA navigation. This scale does not require Redux; more complex cross-page server state could justify a query/cache library.

Vite injects `VITE_*` variables at build time. Changing them in a hosting dashboard requires rebuilding the frontend. They are public browser configuration, never a place for database passwords or API secrets.

The browser tab title is in `frontend/index.html`. The favicon is `frontend/public/doubtsolve-icon.svg`.

## 16. Deployment and troubleshooting story

| Service | Deployment role |
| --- | --- |
| Render static site | Built frontend assets |
| Render Node web service | Express and Socket.IO |
| Neon | PostgreSQL |
| Upstash | Redis using TLS |
| Cloudinary | Persistent media |

Backend build: `npm ci --include=dev && npx prisma generate`.
Backend start: `npm run start:deploy`, which applies migrations before starting the server.
Frontend build: `npm ci && npm run build`; publish directory: `dist`.
SPA rewrite: `/*` to `/index.html`.

### Why two database URLs?

Runtime uses a pooled Neon URL. The migration wrapper uses the direct URL, falling back to the runtime URL locally. Prisma client generation generates code; it does not create database tables. Migrations apply versioned schema changes.

### What went wrong during deployment?

Useful concrete examples from this project:

1. The frontend referenced a planned backend hostname, but Render assigned a hostname with a suffix. The wrong server returned 404s. Inspecting the built frontend URL and testing the actual API identified the mismatch.
2. Redis configuration contained a duplicated assignment prefix. Normalizing the connection URL and enabling TLS restored connectivity.
3. The cloud database needed migrations and subject initialization; a successful HTTP health response alone did not prove tables existed.
4. Localhost image URLs and local disk storage were unsuitable for a public deployment. Media URL handling and Cloudinary solved those deployment-specific problems.
5. Socket identities previously depended on client-supplied IDs. Server-side token verification and personal-room authorization fixed that exposure.

### Is it always on?

No. The current Render free backend can sleep when idle; service quotas and maintenance also apply. An always-on requirement needs a hosting-plan decision, not fake keep-alive traffic or a claim that removing unused code guarantees uptime. See the README and provider terms for current limits.

### Is this CI/CD?

The repository has repeatable build/test commands and Render deploys linked commits. There is no demonstrated GitHub Actions pipeline enforcing all tests before every merge. Describe automated hosting deployment accurately; do not imply a complete CI quality gate exists.

## 17. Testing and evidence

Current regression tests cover notification mapping, transactional error propagation using mocks, upload URL/error behavior, actual local Socket.IO handshakes and room identity, Multer image/size rejection, and view identity deduplication with a fake transaction object.

Commands:

```sh
cd backend
npm test
npx prisma validate
# In a separate terminal / from repository root:
cd frontend
npm run build
npm run lint
```

Live deployment checks during development confirmed public API responses, PostgreSQL queries, Redis-backed online count and Socket.IO handshakes. A temporary two-user test confirmed a reply notification was persisted and delivered live; its accounts and content were removed.

Limitations: these are not full browser E2E coverage, load tests, measured uptime, or proof of every concurrency edge case. The view unit test is not a real simultaneous PostgreSQL stress test. A build passing does not prove every user journey works.

### What tests would you add?

- Browser journeys with two sessions: register, question, reply, vote, acceptance and notifications.
- Real-database concurrency tests for votes, views and accepted answers.
- Redis/Cloudinary failure injection and cleanup checks.
- Reconnection and token expiry tests.
- Authorization matrix across edit/delete/profile/notification endpoints.
- Load tests with latency percentiles, database pool metrics and error rates.

## 18. Production improvements, in priority order

1. Harden validation, login throttling, HTTP error handling and security headers.
2. Extend the implemented admin moderation with audit history and add password recovery.
3. Make cache failures safe and distinguish dependency outages from invalid credentials.
4. Add accepted-answer concurrency protection and robust vote retry semantics.
5. Add outbox-based event delivery if asynchronous reliability requirements grow.
6. Improve presence expiration, notification reference cleanup and media deletion/compensation.
7. Add readiness checks, structured logs, alerts and tested backup/restore procedures.
8. Add browser E2E tests and required CI checks.
9. Measure bottlenecks before adopting cursor pagination, specialized search or multiple instances.
10. Choose hosting with availability guarantees appropriate to the intended users.

## 19. HR and behavioral questions

### Tell me about your contribution.

Structure the answer around what you actually implemented or reviewed: feature design, database modeling, API/frontend integration, debugging, testing and deployment. Separate your work from teammates, libraries, tutorials and AI assistance. Do not claim independent authorship of code you cannot explain.

### Did you use AI tools?

> Yes, AI tools helped with implementation and debugging. I reviewed the changes, ran checks and used the resulting code to understand the design. I can explain the data flow, constraints and remaining limitations. I would not treat generated code as correct without verification.

Adjust that answer honestly to your involvement. Be ready to explain one function line by line.

### What was your biggest challenge?

Use the frontend/backend URL mismatch as a STAR example:

- **Situation:** the frontend loaded, but questions failed to load after deployment.
- **Task:** identify whether the problem was data, CORS or routing.
- **Action:** inspect the deployed bundle's API URL, test endpoints and compare Render's assigned hostname.
- **Result:** configure the correct URL and rebuild; the API could supply the seeded discussions.

Do not invent time savings or performance percentages.

### What did you learn from a mistake?

> A successful deployment status is not the same as a working application. I now verify frontend configuration, API routes, database queries, Redis and a complete user flow separately.

### How do you prioritize under time pressure?

Prioritize a working vertical slice, data integrity, authorization and observability before optional infrastructure. Explain how the project removed unnecessary broker infrastructure while preserving saved and live notifications.

### How would you handle disagreement with a teammate?

Explain the requirement, compare alternatives with evidence, run a small experiment and document the decision. This is a hypothetical approach unless you have a real team example; do not invent one.

### What would you do differently?

Start with deployment environment requirements, a minimal architecture, validation conventions and automated integration tests. Add infrastructure when requirements justify it.

### What is the project's impact?

Describe demonstrated functionality and learning. The sample accounts/questions do not establish real user adoption, retention or business impact. Gather actual usage metrics before making those claims.

## 20. Interview quick-reference table

| Question | Short answer |
| --- | --- |
| Source of truth? | PostgreSQL |
| Cache? | Redis; it is not the permanent notification store |
| Real-time transport? | Socket.IO, usually over WebSocket |
| Notifications without Kafka? | Transactional DB records plus post-commit socket emission |
| Password storage? | bcrypt hashes, not plaintext or reversible encryption |
| Logout? | Redis token blacklist, remaining-expiry TTL and socket disconnect |
| Duplicate votes? | Composite uniqueness plus transactional counter changes |
| Duplicate views? | Unique question/viewer key and transactional increment |
| Search engine? | Case-insensitive database substring queries |
| Image storage? | Cloudinary in deployment; local disk for development |
| Architecture? | Single-instance modular monolith |
| Exact online count? | No; approximate presence tracking |
| Always-on hosting? | No; free-plan limitations apply |
| Demo users real? | No; explicitly labeled showcase data |
| Exactly-once event delivery? | Not guaranteed; persisted notifications can be fetched |
| Ready for massive scale? | Not claimed; requires measurement and architectural changes |

## 21. Suggested demonstration sequence

1. Open the deployed site and identify demo data as samples.
2. Register a real test account; do not disclose passwords on screen.
3. Post a question with an image and subject.
4. Open a second account in a separate browser session.
5. Reply and show the first session updating.
6. Vote, accept an answer and demonstrate saved notifications.
7. Refresh to show persistence and repeat-visit view deduplication.
8. Log out and explain token revocation.
9. Show the schema and the notification/view services.
10. Finish with limitations and the next improvement you would prioritize.

Before the interview, verify the site is awake, inspect provider usage limits, prepare a local fallback and hide credentials. Keep this guide aligned with future code changes.


## 22. Email verification and administration update

See README.md for exact environment variables, deployment steps, migration and test scope.
The admin identity is `babhale.rohan6@gmail.com` (server-side `ADMIN_EMAIL`), and inbox
verification is mandatory before admin access is granted. Existing real accounts must verify;
showcase accounts retain their content but have authentication and email delivery disabled.
REST and Socket.IO recheck account eligibility. Redis Lua quotas are atomic and fail closed.
Admin deletion uses transactions, dependent-count repairs, socket disconnects and a durable
media-deletion queue. Uploaded image cleanup retries on startup and each minute while running.
The public verification page requires a POST confirmation and removes the URL token before
rendering without third-party requests. Deployment/inbox checks must be performed separately
from the automated mocked tests; do not claim live verification based only on test results.
