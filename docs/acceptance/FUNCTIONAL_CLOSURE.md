# Tayy — Functional completion & production readiness

Decision: **GO**, with the conditions under "Deployment requirements". The figures below were first produced on the client's installed dependencies, which turned out to be stale (Next 14); the browser suites were re-run on the locked versions (Next 15.5 / React 19), see DEPLOYMENT_CLOSURE.md. Evidence below was produced by executing the code against an isolated Postgres 17 + Redis 7 and two or three independent Chrome sessions (fake camera/microphone), not by reading it.

## Verified by execution

| Area | Result |
|---|---|
| Server test suite (`npm test`) | 142 / 142 pass (includes migration 003, message management, calls signalling, authorization negatives) |
| Server lint (`npm run lint`) | clean; duplicate object keys are errors (a planted duplicate was detected) |
| Client lint (`next lint`) | 0 errors; only `<img>` warnings |
| Client tests | 2 / 2 |
| Production build | passes; the dev-only `window.__tayyCall` hook is absent from the production bundle |
| `npm audit --omit=dev` | 0 vulnerabilities (server and client) |
| E2E messaging (2–3 sessions) | 14 / 14: user search, live text, read receipts, typing, reply, edit, copy, image, voice, forward, unsend, remove-for-me, refresh, re-login |
| E2E management | 17 / 17: pin, mute, browser notification (muted chats silent), unread, archive, message search + privacy, delete chat (and revival), presence + privacy, groups (create/rename/remove/leave, non-admin refused), blocking, server restart + reconnect |
| E2E calls | 14 checks, all pass (one was re-run after a test-timing fix) incl. voice and video with real media (`getStats`: audio packets and decoded video frames on both sides), mute/camera toggles (peer sees camera state), busy, decline, cancel while ringing, missed call after the 45 s ring timeout, call history sheet, call back, server restart mid-call, ICE restart (ufrag rotates, video keeps flowing), persistence after refresh |
| Console | no console or page errors in either session during messaging and calls |
| Layout | desktop 1440×900 and mobile 390×844, English LTR and Arabic RTL, screenshots in `docs/acceptance/screens/` |

Security tests (`server/test/closure-security.test.js`, `block-resolvers.test.js`): an outsider cannot pin, archive, mute, mark, delete, edit, forward, read or search another pair's conversation; a reply cannot target a message from a conversation the sender cannot see; blocked users cannot call or forward in either direction; unauthenticated sockets are refused; a third user cannot signal, answer, decline, end or resume someone else's call; calls are refused in groups; call history is private; hidden presence is hidden from every viewer.

A security review caught a real defect I introduced (`unblock_user` shadowed by a duplicate `block_user` key). It is fixed, covered by a regression test, and the new lint rule prevents the class of bug.

## Remaining issues

| Severity | Issue |
|---|---|
| Medium | **No TURN server.** Calls use public STUN only. Users behind symmetric NAT or strict firewalls will see "Call failed". Set `NEXT_PUBLIC_ICE_SERVERS` (see README). Not testable on loopback. |
| Resolved | Migration 003 was applied to the Neon database on 2026-12-22 (see DEPLOYMENT_CLOSURE.md). |
| Low | Call timers (ring timeout, reconnect grace) are in memory: single server instance only (already required for rate limits and sockets). |
| Low | A callee who reconnects while a call is still ringing does not receive the offer again. |
| Resolved | Real Cloudinary voice-note and video upload, playback and purge were verified (see DEPLOYMENT_CLOSURE.md). |
| Low | Archived tab and message search cover the first 50 chats loaded. |
| Low | Delete chat in one tab does not evict another tab's cache until refresh. |
| Low | Real touch long-press and real network loss (ICE restart after genuine packet loss) were not exercised; ICE restart was exercised by forcing the code path. |
| Info | Tested on Postgres 17, Neon runs 18. |

## Deployment requirements

- Migration 003 is already applied to the production Neon database. For other databases run migrations (003 is additive: new columns and the `calls` table, nothing dropped) before starting the server.
- Optional client build var `NEXT_PUBLIC_ICE_SERVERS` (JSON array) for TURN; docker compose passes it through (`PUBLIC_ICE_SERVERS` in the prod override).
- HTTPS is required for camera and microphone outside localhost.
- Socket.IO packet cap is 64 KB (SDP offers with video), `call:*` SDP limit 32 KB.
- No other env changes. Existing environments keep working; the app was renamed to Tayy (infrastructure names such as the `messenger` database are unchanged).
