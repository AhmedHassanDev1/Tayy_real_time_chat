# Backend closure report

Date: 2026-12-19 · Branch: `backend-closure`, merged into `master` locally on 2026-12-22 · Nothing was pushed or deployed. `.env` files were not modified.

## Verdict: HOLD

All workflows pass against isolated Postgres and Redis. One essential check could not be completed here:

| Blocker | Evidence | Smallest next action |
|---|---|---|
| The repository Dockerfiles were never built as written. | `npm ci` inside containers fails on this machine with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` (TLS interception). Images were built from dependencies fetched on the host, with scratch Dockerfiles. | Run `docker compose build` on a network without TLS interception, or in CI. |

No known critical or high exploitable vulnerability remains in the runtime code or runtime dependencies.

## 1. Initial repository condition

- The owner's uncommitted MongoDB to Postgres migration was committed unchanged as the baseline (`0aa5f3f`), using the repository's previous author identity.
- No tests existed. No type checking (JavaScript project).
- `npm audit`: server 36 findings (3 critical, 21 high), client 32 (3 critical, 17 high).
- A search of Git history found no committed secrets. The current `.env` values appear in no tracked or new file and in no commit, so no rotation is required on that evidence.

## 2. Architecture

- **Server:** Node (ESM), Express 4, Apollo Server 5 (`/graphql`), REST (`/auth`), Socket.IO 4, Postgres through `pg`, Redis for presence, Cloudinary for files. `app.js` builds the app, `server.js` runs it, rules live in `Services/`.
- **Auth:** JWT (HS256) naming a row in `sessions`, in an httpOnly SameSite=Lax cookie. Deleting the row revokes it for HTTP and sockets.
- **Real time:** a socket joins only its own `user:` and `session:` rooms; clients cannot join rooms. Events are sent after the database commit.
- **State:** `conversation_members` holds role and delivered/read watermarks. The database is authoritative.
- **Client:** Next.js 15, React 19, next-auth 4, Apollo Client 3.

## 3. Feature completion matrix

"API only" means the server works and is tested, but the current UI has no control or display for it.

| Capability | At start | Now | UI |
|---|---|---|---|
| Sign up, log in, log out | Defective | Verified | Yes |
| Password hashing, expiry, revocation, unique email | Partial | Verified | n/a |
| Profile update | Absent (empty stub) | Verified | API only |
| Password recovery | Absent | Out of scope | No |
| Direct conversations: create, no duplicates, list, order, preview, history, paging | Defective | Verified | Yes |
| Unread counts | Absent | Verified | API only |
| Conversation removal or archive | Absent | Out of scope (archive icon is a placeholder) | No |
| Groups: create, add, remove, roles, leave, delete | Partial (stubs) | Verified | Listing and chat only |
| Send, receive, persist, order, validate, idempotency | Defective | Verified | Yes |
| Delete for everyone / for me | Defective | Verified | Existing UI, not clicked in the browser run |
| Message edit, replies, reactions | Absent | Out of scope (reply icon is a placeholder) | No |
| Socket auth, delivery, reconnect recovery, multiple tabs | Defective | Verified | Yes |
| Presence | Defective | Verified | Yes |
| Typing indicator | Absent (empty stub) | Verified | API only |
| Delivered / read receipts | Absent | Verified | API only (client sends them, shows none) |
| Attachments: validation, limits, cleanup | Defective | Verified with stubbed storage | Yes |
| Attachments: real storage | Unknown | Verified for images on real Cloudinary (upload, delete, URL stops serving); audio and video not tried | Yes |
| User search and privacy | Partial | Verified | Yes |
| Block and unblock | Absent | Verified | API only |
| Push or browser notifications | Absent | Out of scope | No |

## 4. Vulnerabilities found and repairs

| Severity | Finding | Repair | Regression test |
|---|---|---|---|
| Critical | Sockets unauthenticated; identity taken from a query string | Session-authenticated handshake | `security.test.js` |
| Critical | Clients could forge message events to any user | Client relay removed; server emits after commit | `security.test.js` |
| Critical | Anyone could delete any message, or crash the server | Ownership and membership checks, safe handlers | `security.test.js`, `integration.test.js` |
| Critical | Read and write access to other users' conversations (IDOR) | Membership check on every operation; same error for missing and forbidden | `security.test.js` |
| Critical | NextAuth accepted any identity the browser posted | Identity verified against the backend `/auth/me` | `client/test/authorize.test.mjs` |
| Critical | Vulnerable dependencies, including Next.js remote code execution | Upgraded (see section 8) | `npm audit` |
| High | Uploads: path traversal, no content or size checks | Random temp names, magic-byte detection, 10 files of 10 MB | `uploads.test.js`, `integration.test.js` |
| High | Deleted attachments stayed reachable at their public URL (CDN cache) | Delete now purges the CDN copy | `uploads.test.js` |
| High | 30-day token readable by scripts, not revocable | httpOnly cookie, revocable sessions, pinned algorithm | `integration.test.js`, `security.test.js` |
| High | No brute-force or abuse limits | Limits on login, signup, send, new conversations, search, uploads, sockets, events, API | `security.test.js`, `smoke.test.js` |
| Medium | Account enumeration at login | Same message and hashing cost for unknown email | `integration.test.js` |
| Medium | CORS allowed any origin | One allowed origin, plus Origin check on writes and socket upgrade | `security.test.js` |
| Medium | Internal errors and introspection exposed | Masked errors; introspection off in production | `security.test.js` |

Functional repairs: logout no longer hangs; history shows the newest messages past 30; the client keeps one socket instead of one per render; retries no longer duplicate messages; groups appear in the list; login redirect no longer assumes port 3000.

## 5. Database and migrations

`db/schema.sql` (idempotent) then `db/migrations/002_backend_closure.sql`, applied once, in a transaction, under an advisory lock. **Additive only; nothing is dropped.**

- Unique index on `lower(email)`.
- New `sessions`, `conversation_members` (backfilled from `members[]`) and `blocks` tables.
- `messages.seq` (backfilled by creation time), `client_id` (unique per sender), `deleted_at`.
- `conversations.direct_key`, unique, one direct conversation per pair. For existing duplicates only the oldest gets the key.

Tested on Postgres 17 with synthetic legacy data (8 tests). **Applied to the owner's Neon database on 2026-12-22** at the owner's request. Before it, a read-only check found that database empty (0 users, 0 conversations, 0 messages, no duplicate emails), so there was no data to migrate; afterwards the new tables exist and `schema_migrations` lists `002_backend_closure.sql`. Neon runs Postgres 18; the tests ran on 17. The migration has not been exercised on a database that already holds legacy data other than through the synthetic test.

## 6. Reliability

Database connect and query timeouts; transactions with per-conversation locking; idempotent sends; failed sends destroy their uploaded files; `/health` and `/ready`; JSON logs; graceful shutdown with a 10 s limit; `after_id` recovery after reconnect.

## 7. Tests added

| File | Covers |
|---|---|
| `server/test/integration.test.js` | accounts, conversations, groups, receipts, attachments, constraints |
| `server/test/security.test.js` | three users over HTTP and sockets, tokens, origins, limits, leaks |
| `server/test/realtime.test.js` | delivery, tabs, receipts, presence, expiry, revocation, reconnect, restart |
| `server/test/migration.test.js` | backfill, rerun, constraints |
| `server/test/uploads.test.js`, `rateLimit.test.js` | unit |
| `server/test/smoke.test.js`, `contract.test.js` | end to end; frontend queries against the schema |
| `client/test/authorize.test.mjs` | login identity forgery |

Run `npm test` in `server/` (needs a local Postgres and Redis, see README) and in `client/`.

## 8. Verification results

Test names and totals from the final run, made after the last code change: [docs/acceptance/test-results.txt](docs/acceptance/test-results.txt).

- Server `npm test`: **106 passed, 0 failed, 0 skipped**.
- Client `npm test`: 2 passed.
- Server `npm audit`: 0 findings.
- Client `npm audit --omit=dev`: 0 findings. Including dev tools: 7 (2 high, 5 moderate) in the lint toolchain, not shipped to users.

**Browser run** (built-in browser, two further users scripted, Docker stack with a throwaway database):

| Step | Result |
|---|---|
| Sign up, log in, cookie hidden from scripts | Pass |
| Search, start a conversation, send and receive live | Pass, after fixing a schema mismatch that rejected every UI send (now covered by `contract.test.js`) |
| Delivered and read receipts, unread counts | Pass through the API; the UI shows neither |
| Duplicate send | Stored and shown once |
| Group created through the API: appears live, survives refresh | Pass |
| Server restart and missed messages | Recovered without reload |
| Database outage | `/health` 200, `/ready` 503, generic error, recovered on its own |
| Block | Send refused and not stored; UI drops it without explanation |
| Attachment with invalid storage credentials | Refused, nothing stored |
| Logout | Session deleted, `/chat` redirects |
| Notifications | Not supported |

**Real Cloudinary** (one 1x1 PNG through `utils/uploads.js`, then deleted): upload succeeded, URL returned 200 `image/png`, the asset was gone from the account after delete, the same URL still returned 200 from cache. This led to the `invalidate` fix. A second real run after the fix: upload and delete again, and the public URL returned 404 within 15 seconds. Not run through the UI.

**Timing** (one machine, in-process server, Postgres and Redis in Docker, other work running; indicative only, numbers varied about 2x between runs):

| Measure | p50 | p95 |
|---|---|---|
| Send, one writer | 75-158 ms | 128-229 ms |
| Send, 20 concurrent writers (500 messages, about 20-40 per second) | 420-740 ms | 0.9-2.3 s |
| History page, 10,000 messages | 16-24 ms | 18-54 ms |
| Conversation list, 25 of 201 | 20 ms | 33-92 ms |

In the 20-writer runs, one send failed once while waiting more than 5 s for a database connection. The limit is now 10 s. A burst of 50 simultaneous sends all succeeded; in a burst of 200, 13 still failed (nothing stored for them).

## 9. Production build and startup

- Client `next build` succeeded on Next.js 15.5.
- The server has no build step. Server and client started as containers in production mode; the migration container applied the migration and exited 0; `/health`, `/ready` and the client returned 200.
- `docker stop` exited 0 in about 2 s.
- `docker compose config` passes. The reverse proxy example in the README was not tested.

## 10. Remaining limitations

- Failed or blocked sends disappear from the UI with no error, and the client does not retry.
- No UI for group management, blocking, profile, typing, receipts or unread counts. Group messages show no sender name.
- Blocking does not hide members from each other inside a shared group.
- One server instance only: rate limits and socket rooms are in memory.
- Attachment URLs are public to anyone holding the link.
- Signup reveals that an email is already registered.
- Login limits are per address and per address plus email, so attempts spread over many addresses are not capped per account.
- Upload size and count limits apply while the request streams to disk, so the proxy should cap body size too.
- Sustained overload returns errors rather than queueing.
- Apollo Client prints deprecation warnings during the build.

## 11. Deployment requirements

1. Node 22 or later, Postgres, Redis, a Cloudinary account.
2. Server: `CLIENT_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `REDIS_URL`, `JWT_SECRET` (32+ characters), `CLOUD_NAME`, `CLOUD_API_KEY`, `CLOUD_API_SECRET`, `NODE_ENV=production`, `TRUST_PROXY=1` behind one proxy (otherwise all users share one login limit), `COOKIE_DOMAIN` if client and API are on sibling subdomains.
3. Client: see `client/.env.example`; set `NEXTAUTH_SECRET`.
4. Back up or branch the database, run `npm run db:migrate`, then start the new server. All users must log in again.
5. HTTPS in front of both, with WebSocket upgrade for `/socket.io`.

**Copies already running on this machine** (ports 3100 and 8100) still run the old code, and the frontend runs a Next.js version with a critical remote code execution advisory while listening on all interfaces. Stop it, then `npm ci` in `client/` and `server/`, migrate, and restart.

## 12. Agent delegation

Six Haiku agents, each with its own files: auth and sessions; uploads and rate limiter; frontend compatibility; integration tests; real-time and security tests; deployment and documentation. The supervising Sonnet agent wrote the migration, services, sockets, GraphQL layer, app entry and test harness, reviewed the agents' work, and fixed what review and the browser run found.

Review passes (engineering and adversarial) led to: presence computed once per list request instead of per aliased field; a global per-user API limit; a per-user socket cap; group typing no longer silenced by one block; conversation list dropping groups the user left.
