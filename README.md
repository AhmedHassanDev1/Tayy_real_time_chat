# 💬 Messenger Clone

A real-time messaging web application inspired by modern chat platforms, built to demonstrate full-stack development skills including authentication, real-time communication, and responsive UI design.

## 📸 Preview
### home page
![Home Page](./overview/home.png)
### log in page
![login Page](./overview/login.png)
### sign up page
![signup Page](./overview/signup.png)

Chat interface
Conversations list
Online users indicator

## 🧠 Features
🔐 User authentication (Login / Register)
💬 Real-time messaging between users
🟢 Online / Offline user status
📂 Conversation management
🔔 Live message updates (WebSockets / Socket.io)
📱 Responsive UI (Mobile + Desktop)
🧾 Message history persistence

## 🛠️ Tech Stack
## Frontend
- Next.js 14 (App Router) and React 18
- Apollo Client (GraphQL)
- NextAuth.js (session bridge to the server's cookie auth)
- Tailwind CSS
- Socket.IO Client

## Backend
- Node.js 20+ (the Docker image uses Node 22)
- Express with Apollo Server (GraphQL) and Socket.IO
- PostgreSQL (`pg`), with plain SQL migrations in `server/db/migrations/`
- Redis for presence (online users)
- JWT in an httpOnly cookie, bcrypt password hashing
- Cloudinary for uploads

## 🧠 What I Learned
- Building real-time systems with Socket.io
- Handling authentication securely with JWT
- Structuring scalable full-stack applications
- Managing state in real-time UI

---

## 🚀 Local development

Requirements: Node.js 22, Docker (for Postgres and Redis).

```bash
# 1. Clone and create the env files (fill in JWT_SECRET; Cloudinary keys are only needed for uploads)
cp server/.env.example server/.env
cp client/.env.example client/.env.local

# 2. Start Postgres and Redis on 127.0.0.1 (ports 5432 and 6379)
docker compose -f docker-compose.dev.yml up -d

# 3. Backend: install, migrate, run with reload
cd server
npm ci
npm run db:migrate
npm run dev

# 4. Frontend, in a second terminal
cd client
npm ci
npm run dev
```

Open http://localhost:3000.

Hosted Postgres (for example Neon) works the same way: set `DATABASE_URL` to the pooled string and `DATABASE_URL_UNPOOLED` to the direct string.

### Tests

Tests use their own Postgres and Redis, on fixed ports so they never touch your dev data. Start both containers before `npm test`:

```bash
docker run -d --name messenger-test-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=messenger_test -p 127.0.0.1:55611:5432 postgres:17-alpine
docker run -d --name messenger-test-redis -p 127.0.0.1:55612:6379 redis:7-alpine

cd server
npm test
```

The frontend's one test needs no services (Node 22.15+): `cd client && npm test`.

## 🐳 Docker deployment

Images: `server/Dockerfile` (Node 22 Alpine, non-root `node` user, `/health` healthcheck, port 8000) and `client/Dockerfile` (multi-stage Next.js build, port 3000).

`docker-compose.yml` runs the full stack: Postgres 17, Redis 7, a one-off `migrate` service (the server starts only after it succeeds), the server and the client. Create a `.env` file in the repository root (it is git-ignored) with:

```env
POSTGRES_PASSWORD=...          # no default; use a URL-safe value
JWT_SECRET=...                 # 32+ characters
CLOUD_NAME=...
CLOUD_API_KEY=...
CLOUD_API_SECRET=...
NEXTAUTH_SECRET=...            # openssl rand -base64 32
```

Local, production-like run (browser on `localhost`):

```bash
docker compose -f docker-compose.yml up -d --build
```

Production (behind a reverse proxy, with public URLs):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The production override additionally requires `CLIENT_URL`, `NEXTAUTH_URL`, `PUBLIC_API_URL`, `PUBLIC_AUTH_URL` and `PUBLIC_SOCKET_IO_URL`. Set `COOKIE_DOMAIN` (for example `.example.com`) when the frontend and API are sibling subdomains. The server container and client container bind to `127.0.0.1` only; postgres and redis publish no ports.

Notes:
- `NEXT_PUBLIC_*` URLs are baked into the client bundle at build time. Changing them means rebuilding the client image.
- Uploads go to Cloudinary, so no persistent volume is needed for files.
- The server must run as a **single instance**: rate limits and socket rooms are held in memory.
- The server image runs `node db/migrate.js` only as the compose `migrate` step. Do not run more than one server replica.

### Upgrading an existing database

Moving from the earlier MongoDB version is a breaking change. Users must log in again.

1. Take a backup of the database (or create a Neon branch).
2. Run migrations **before** starting the new server:
   ```bash
   cd server
   DATABASE_URL_UNPOOLED=... npm run db:migrate
   ```
   With the compose stack, the `migrate` service does this automatically before the server starts.
3. Start the new server and client.

Migrations are idempotent and tracked in the `schema_migrations` table, so re-running them is safe.

### Reverse proxy (nginx example)

```nginx
server {
    listen 443 ssl;
    server_name api.example.com;
    # ssl_certificate / ssl_certificate_key ...

    client_max_body_size 110m;   # headroom above the server's upload limits (MAX_FILE_BYTES x MAX_FILES in server/utils/uploads.js)

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;          # WebSocket (Socket.IO)
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Set `TRUST_PROXY=1` for one proxy hop so rate limits see real client IPs. The frontend (`app.example.com` → `127.0.0.1:3000`) gets the same TLS and header setup, without the upload size limit.

## 🔌 API overview

- **GraphQL** at `/graphql`. Queries and mutations are defined in `server/schema/index.js`. Requests use cookie authentication, and multipart uploads are accepted only from authenticated users.
- **REST auth** at `/auth`: `POST /signup`, `POST /login`, `DELETE /logout`, `GET /me`.
- **Socket.IO** events are wired in `server/Socket.IO.js` (for example `typing`, `mark-read`, `message-delivered`, `delete-message`).
- **Health**: `GET /health` (liveness), `GET /ready` (checks Postgres and Redis).
