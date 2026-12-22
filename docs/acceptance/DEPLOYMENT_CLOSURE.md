# Tayy — deployment closure

Date: 2026-12-22. Decision: **GO for the portfolio release.** Nothing was published or deployed by me: there is no hosted copy of Tayy yet, so the "deployed smoke test" below ran the production build and the production-mode server on this machine against a copy of the real Neon database and the real Cloudinary account.

## Database (Neon project "chat app", branch `production`)

| Step | Result |
|---|---|
| Read-only inspection | PostgreSQL 18.7; only `002_backend_closure.sql` applied; 19 users, 11 conversations, 56 messages (real data, not empty any more) |
| Backup | Neon branch `backup-pre-003`, created from `production` before any change (instant copy-on-write snapshot). **Kept.** |
| Rehearsal | Branch `rehearsal-003` from `production`; migration 003 applied there. Row counts unchanged (19 / 11 / 56 / 24 members), new columns carry their defaults for every existing row, `calls` table empty. Branch deleted. |
| Apply | Migration 003 applied to `production` (single transaction, additive). Same counts and defaults verified afterwards. `schema_migrations`: 002, 003. |

**Rollback plan.** 003 adds columns and one table; the previous server build never reads them, so redeploying the previous server build is a complete rollback and keeps all data. If the data itself were damaged: `neon branches restore production backup-pre-003` (this discards everything written after 2026-12-22 11:25 UTC). Delete `backup-pre-003` once you are satisfied.

## Cloudinary (real account, credentials from `server/.env`, never printed)

- A 2.5 s voice note (audio/webm) and a 2.5 s video (video/webm) recorded in Chrome were uploaded through `server/utils/uploads.js`. Both URLs served 200 (31,972 and 134,757 bytes), then were deleted, and both URLs returned 404 within 5 s.
- Through the UI: a voice note sent in the browser reached the other user as a `res.cloudinary.com` URL (200), and "Unsend for everyone" purged it (404 in about 5 s).
- Cloudinary serves audio under `video/webm`; browsers play it normally.

## Final smoke test (production build, `NODE_ENV=production` server, Neon branch copy, real Cloudinary, two Chrome sessions)

6 / 6 on Next.js 15.5.31: readiness; search, start chat and live text; voice note via real Cloudinary and playback; video call with remote video rendering on both sides (640×480); unsend purges the asset; no page errors. The temporary Neon branches were deleted afterwards; production data was not touched by the smoke test.

## Dependency finding

`client/node_modules` on this machine was stale (Next 14.2.3 / React 18) against `package.json` and the lockfile (Next 15.5.31 / React 19), so my earlier client checks ran on the wrong versions. I re-ran everything from a clean `npm ci` copy: `npm audit` 0 vulnerabilities, client tests 2/2, `next lint` 0 errors, production build passes, and the browser suites passed again on the locked versions (messaging 14/14, management 17/17, calls 12/12 plus the ICE-restart check). Docker builds use `npm ci`, so they get the locked versions. Run `npm ci` in `client/` locally.

## Secrets

`server/.env`, `client/.env.local` and `.env*.local` are git-ignored; only the `.env.example` files are tracked. No credential appears in the tracked tree or the new files.

## Accepted limitations and remaining blockers

- **TURN is not configured (accepted portfolio limitation).** Calls use public STUN; strict-NAT pairs cannot connect. Remedy documented in the README.
- No hosted deployment exists. To publish: build with the `PUBLIC_*` URLs in `docker-compose.prod.yml`, put both services behind HTTPS with WebSocket upgrade, set `NODE_ENV=production`, `TRUST_PROXY=1`, and use the existing Neon database (already migrated).
- The repository Dockerfiles were not built here (TLS interception on this network broke `npm ci` in containers, as recorded in BACKEND_CLOSURE.md); `docker compose build` should be run once in CI or on another network.
- Other minor limitations are listed in the README.
