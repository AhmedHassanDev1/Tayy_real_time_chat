# Deployment

Docker, production, upgrade and reverse-proxy notes for Tayy.

## Tests

Server tests use their own Postgres and Redis on fixed ports, so they never touch dev data. Start both containers before `npm test`:

```bash
docker run -d --name messenger-test-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=messenger_test -p 127.0.0.1:55611:5432 postgres:17-alpine
docker run -d --name messenger-test-redis -p 127.0.0.1:55612:6379 redis:7-alpine

cd server
npm test
```

The client tests need no services (Node 22.15+): `cd client && npm test`.

## Calls (WebRTC)

Media is peer to peer; the server only relays signalling over Socket.IO (contract: [CALLS_CONTRACT.md](CALLS_CONTRACT.md)). By default calls use one public STUN server. Users behind symmetric NATs or strict firewalls need a TURN server such as coturn: set `NEXT_PUBLIC_ICE_SERVERS` (a JSON array of `RTCIceServer`) at client build time. Docker: `NEXT_PUBLIC_ICE_SERVERS` in `docker-compose.yml`, `PUBLIC_ICE_SERVERS` with the production override.

## Docker deployment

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
