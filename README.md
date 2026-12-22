# 💬 Tayy

A real-time messaging web application inspired by modern chat platforms, built to demonstrate full-stack development skills including authentication, real-time communication, and responsive UI design.

## 📸 Preview

| Chat (English, LTR) | Chat (Arabic, RTL) |
|---|---|
| ![Chat](./client/public/shots/1-desktop-chat.png) | ![Arabic chat](./client/public/shots/2-desktop-arabic.png) |

| Mobile list | Mobile chat |
|---|---|
| ![Mobile list](./client/public/shots/3-mobile-list.png) | ![Mobile chat](./client/public/shots/4-mobile-chat.png) |

Call, menu and information-panel screenshots from the acceptance run are in [docs/acceptance/screens](docs/acceptance/screens).

## 🧠 Features
🔐 Sign up, log in, revocable sessions
💬 Real-time text, photos and voice messages, typing, delivered / read receipts
✏️ Edit, reply, forward, copy, unsend (for me / for everyone)
📌 Pin, mute, archive, mark unread, delete chats; message and people search
👥 Groups with admins, add / remove / rename / leave; block users
🟢 Presence, with a "hide my online status" privacy switch
🔔 Browser notifications (muted chats stay quiet)
📞 One-to-one voice and video calls (WebRTC), incoming-call UI, missed calls, call history, reconnection
🌍 English / Arabic (RTL), responsive desktop and mobile

## 🛠️ Tech Stack
## Frontend
- Next.js 15 (App Router) and React 19
- Apollo Client (GraphQL)
- NextAuth.js (session bridge to the server's cookie auth)
- Hand-written CSS (a dark, flat design system; English LTR and Arabic RTL)
- Socket.IO Client and the browser's WebRTC API

## Backend
- Node.js 20+ (the Docker image uses Node 22)
- Express with Apollo Server (GraphQL) and Socket.IO
- PostgreSQL (`pg`), with plain SQL migrations in `server/db/migrations/`
- Redis for presence (online users)
- JWT in an httpOnly cookie, bcrypt password hashing
- Cloudinary for uploads

## 🏗️ Architecture

```
Browser (Next.js 15 / React 19)
  ├─ GraphQL over HTTPS ──────┐   queries and mutations, cookie auth, multipart uploads
  ├─ REST /auth ──────────────┤   sign up, log in, log out, session check
  ├─ Socket.IO ───────────────┤   live events and call signalling
  └─ WebRTC (peer to peer) ─── other browser      audio and video never touch the server
                              ▼
        Node server (Express, Apollo Server 5, Socket.IO)
          ├─ PostgreSQL (Neon)   source of truth: users, sessions, conversations, messages, calls
          ├─ Redis               presence (who is online)
          └─ Cloudinary          images, voice notes, video
```

- **Auth:** a JWT in an httpOnly cookie names a row in `sessions`; deleting the row revokes it for HTTP and sockets. NextAuth only bridges that cookie to the Next.js session.
- **Real time:** a socket joins only its own `user:<id>` room. Clients cannot send messages through sockets; the server emits after the database commit, so a client never sees something that was not saved.
- **State:** `conversation_members` holds each person's role, read/delivered watermarks and private state (pinned, archived, muted, unread, hidden). `messages.seq` is a global ordering used for receipts and recovery after a reconnect.
- **Calls:** one `calls` row per attempt. The server authorizes (membership, blocks, busy), relays SDP and ICE, times out ringing at 45 s, and writes the history message. Details in [docs/CALLS_CONTRACT.md](docs/CALLS_CONTRACT.md).
- **Where to look:** `server/Services/` (rules), `server/schema/` and `server/resolvers/` (GraphQL), `server/Socket.IO.js`, `client/src/components/chat/`, `client/src/utils/call.js` (WebRTC engine).

## ⚠️ Known limitations

These are accepted for this portfolio project.

- **No TURN server.** Calls use public STUN only. Two people behind symmetric NATs or strict firewalls cannot connect and see "Call failed". Fix: run coturn and set `NEXT_PUBLIC_ICE_SERVERS`.
- **Single server instance.** Rate limits, socket rooms and call timers (ring timeout, reconnect grace) are in memory.
- A callee who reconnects while a call is still ringing does not get the offer again.
- The Archived tab and message search cover the first 50 chats loaded.
- Deleting a chat in one browser tab does not clear another open tab's cache until it refreshes.
- Real packet loss during a call (ICE restart) was tested by forcing the code path, not by degrading a real network.
- Verified on Postgres 17 locally and 18 on Neon.

Test and acceptance evidence: [docs/acceptance/FUNCTIONAL_CLOSURE.md](docs/acceptance/FUNCTIONAL_CLOSURE.md) and [docs/acceptance/DEPLOYMENT_CLOSURE.md](docs/acceptance/DEPLOYMENT_CLOSURE.md).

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

The frontend's tests need no services (Node 22.15+): `cd client && npm test`.

### Calls (WebRTC)

Media is peer to peer; the server only relays signalling over the existing Socket.IO connection (contract: [docs/CALLS_CONTRACT.md](docs/CALLS_CONTRACT.md)). Browsers need **HTTPS** (or `localhost`) for camera and microphone access.

By default calls use one public STUN server, which works for most home and office networks. Users behind symmetric NATs or strict firewalls need a **TURN** server (for example coturn): set `NEXT_PUBLIC_ICE_SERVERS` (a JSON array of `RTCIceServer`) at client build time. Docker: `NEXT_PUBLIC_ICE_SERVERS` in `docker-compose.yml`, `PUBLIC_ICE_SERVERS` with the production override. Without TURN, such pairs will see "Call failed".

### Checks

```bash
cd server && npm run lint && npm test     # lint fails on duplicate object keys
cd client && npm run lint && npm test && npm run build
```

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

1. Take a backup of the database (on Neon: `neon branches create --name backup-<date> --parent <production branch>`, an instant copy-on-write snapshot).
2. Run migrations **before** starting the new server:
   ```bash
   cd server
   DATABASE_URL_UNPOOLED=... npm run db:migrate
   ```
   With the compose stack, the `migrate` service does this automatically before the server starts.
3. Start the new server and client.

The latest migration, `003_functional_completion.sql`, is additive (new columns, the `calls` table); nothing is dropped. It must be applied before the new server starts, because the server now selects the new columns.

Migrations are idempotent and tracked in the `schema_migrations` table, so re-running them is safe.

**Rollback.** Migration 003 only adds columns and a table, and the previous server code ignores them, so the safe rollback is to redeploy the previous server build and leave the schema as it is. Restoring the data to the backup (`neon branches restore <production> backup-<date>`) discards everything written since the backup, so use it only if the data itself is damaged.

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
