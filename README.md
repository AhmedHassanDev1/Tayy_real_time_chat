<div align="center">

<img src="client/public/tayy-mark.png" alt="Tayy logo" width="96" />

# Tayy

**An independent real-time messaging platform, built end to end.**
Chat, voice notes, video messages, one-to-one voice and video calls, and groups, in English and Arabic.

[![Watch the showcase](docs/video/thumbnail.png)](docs/video/tayy-showcase.mp4)

<sub>Showcase video, 1080p 60 fps. Every scene is a recording of the running application.</sub>

</div>

---

## Overview

Tayy is a full-stack messenger written from scratch: a Next.js client, a Node.js server with a GraphQL API and Socket.IO, PostgreSQL for the source of truth, in-memory presence, and WebRTC for calls.

It is built to show engineering depth rather than a feature checklist:

- **Real time that cannot lie.** The server emits an event only after the database commit, so a client never sees a message that was not saved.
- **Authorization on every path.** Conversation membership, blocks and call state are enforced in the service layer, with negative tests for each (an outsider cannot read, pin, edit, forward or call into a conversation they are not part of).
- **Peer-to-peer calls.** Audio and video never touch the server. The server authorizes, relays signalling, times out ringing and writes call history.
- **Two languages.** Full English and Arabic interface with right-to-left layout.

## Screenshots

### Chat

| Conversations | Group chat |
|---|---|
| ![Chat list](docs/screenshots/desktop/05-chat-list.png) | ![Group conversation](docs/screenshots/desktop/06-group-conversation.png) |

| Live typing | Photo stacks |
|---|---|
| ![Live typing indicator](docs/screenshots/desktop/09-live-typing.png) | ![Photo stack](docs/screenshots/desktop/10-photo-stack-expanded.png) |

| Full-screen photo viewer | Message actions |
|---|---|
| ![Photo viewer](docs/screenshots/desktop/11-photo-viewer.png) | ![Message actions](docs/screenshots/desktop/12-message-actions.png) |

### Voice and video messages

| Voice message | Recording in the composer | Video message |
|---|---|---|
| ![Voice message playing](docs/screenshots/desktop/21-voice-message-playing.png) | ![Voice recording](docs/screenshots/desktop/22-voice-recording.png) | ![Video message](docs/screenshots/desktop/20-video-message.png) |

### Voice and video calls

Two real browsers, a real WebRTC connection (the camera is a stand-in feed for the demo).

| Incoming voice call | Voice call | Video call | Call in history |
|---|---|---|---|
| ![Incoming voice call](docs/screenshots/desktop/23-incoming-voice-call.png) | ![Voice call active](docs/screenshots/desktop/25-voice-call-active.png) | ![Video call](docs/screenshots/desktop/27-video-call-active.png) | ![Call in history](docs/screenshots/desktop/29-call-in-history.png) |

### Groups

| Create a group | Members and admins | Add members |
|---|---|---|
| ![Create group](docs/screenshots/desktop/30-group-create.png) | ![Group members](docs/screenshots/desktop/32-group-members-admin.png) | ![Add members](docs/screenshots/desktop/33-group-add-members.png) |

### Arabic (RTL) and search

| Arabic conversation | Arabic interface | Search |
|---|---|---|
| ![Arabic conversation](docs/screenshots/desktop/13-arabic-conversation.png) | ![Arabic interface](docs/screenshots/desktop/19-arabic-interface.png) | ![Search](docs/screenshots/desktop/14-search.png) |

### Mobile

| Chats | Group | Voice message | Voice recording | Video message |
|---|---|---|---|---|
| <img src="docs/screenshots/mobile/03-chat-list.png" width="170" /> | <img src="docs/screenshots/mobile/04-group-conversation.png" width="170" /> | <img src="docs/screenshots/mobile/11-voice-message.png" width="170" /> | <img src="docs/screenshots/mobile/12-voice-recording.png" width="170" /> | <img src="docs/screenshots/mobile/13-video-message.png" width="170" /> |

### Landing and sign-in

| Landing | Features | Sign in |
|---|---|---|
| ![Landing](docs/screenshots/desktop/01-landing-hero.png) | ![Features](docs/screenshots/desktop/02-landing-features.png) | ![Login](docs/screenshots/desktop/03-login.png) |

The full set, with the loader frames, is in [`docs/screenshots`](docs/screenshots).

## Features

| Area | What it does |
|---|---|
| **Messaging** | Real-time text, typing indicators, delivered and read receipts, replies, edit, forward, copy, unsend for me or for everyone |
| **Media** | Photos with stacks and a full-screen viewer, voice messages with waveform, video messages |
| **Recording** | Voice recording in the composer with preview, discard and send |
| **Calls** | One-to-one voice and video over WebRTC, incoming-call screen, mute and camera toggles, missed calls, call history, call back, reconnection with ICE restart |
| **Groups** | Create, add and remove members, admins, rename, leave |
| **Chat management** | Pin, mute, archive, mark unread, delete; message and people search |
| **Privacy** | Block users, hide online status |
| **Accounts** | Sign up, log in, revocable sessions |
| **Interface** | English and Arabic (RTL), responsive desktop and mobile, a rope-shaped logo loader |

## Tech stack

| Layer | Technology |
|---|---|
| Client | Next.js (App Router), React 19, Apollo Client, NextAuth session bridge, hand-written CSS design system |
| Real time | Socket.IO for events and call signalling, WebRTC for media |
| API | Node.js 22, Express, Apollo Server 5 (GraphQL), REST for `/auth` |
| Data | PostgreSQL with plain SQL migrations; presence (who is online) is held in server memory |
| Storage | Cloudinary for images, voice notes and video |
| Security | JWT in an httpOnly cookie that names a revocable session row, bcrypt (cost 12), rate limits, authorization in the service layer |
| Quality | Node test runner: 142 server tests and 14 end-to-end call checks, recorded in [`docs/acceptance`](docs/acceptance) |
| Showcase | Remotion, Playwright (see [`video/`](video)) |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser · Next.js + React"]
    UI[Chat UI]
    RTC[WebRTC engine]
  end
  subgraph Server["Node server · Express"]
    GQL[Apollo GraphQL /graphql]
    AUTH[REST /auth]
    IO[Socket.IO]
    SVC[Service layer · rules and authorization]
  end
  UI -- "queries, mutations, uploads" --> GQL
  UI -- "sign up, log in, session" --> AUTH
  UI <-- "events, typing, call signalling" --> IO
  GQL --> SVC
  AUTH --> SVC
  IO --> SVC
  SVC --> PG[(PostgreSQL)]
  SVC --> CL[Cloudinary · media]
  RTC <-. "audio and video, peer to peer" .-> RTC2[Other browser]
```

- **Auth.** A JWT in an httpOnly cookie names a row in `sessions`. Deleting the row revokes it for HTTP and sockets.
- **Real time.** A socket joins only its own `user:<id>` room. Clients cannot send messages over sockets; the server emits after the commit.
- **State.** `conversation_members` holds each person's role, read and delivered watermarks, and private state (pinned, archived, muted, unread, hidden). `messages.seq` is a global ordering used for receipts and for recovery after a reconnect.
- **Calls.** One `calls` row per attempt. The server checks membership, blocks and busy state, relays SDP and ICE, times out ringing at 45 s and writes the history message. See [docs/CALLS_CONTRACT.md](docs/CALLS_CONTRACT.md).
- **Where to look.** `server/Services/` (rules), `server/schema/` and `server/resolvers/` (GraphQL), `server/Socket.IO.js`, `client/src/components/chat/`, `client/src/utils/call.js` (WebRTC engine).

## Getting started

Requirements: Node.js 22 and Docker (for Postgres).

```bash
# 1. Environment files (set JWT_SECRET; Cloudinary keys are only needed for uploads)
cp server/.env.example server/.env
cp client/.env.example client/.env.local

# 2. Postgres on 127.0.0.1 (the compose file may also start a Redis container the server no longer needs)
docker compose -f docker-compose.dev.yml up -d

# 3. Server: install, migrate, run
cd server
npm ci
npm run db:migrate
npm run dev

# 4. Client, in a second terminal
cd client
npm ci
npm run dev
```

Open <http://localhost:3000>. Browsers need HTTPS or `localhost` for camera and microphone access.

```bash
cd server && npm run lint && npm test       # server tests need their own Postgres, see docs/DEPLOYMENT.md
cd client && npm run lint && npm test && npm run build
```

Docker, production, upgrade and reverse-proxy notes: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## The showcase video

[`video/`](video) holds the editable Remotion project and the capture scripts.

- **Footage is real.** Playwright drives the running app (headless Chrome) against a seeded demo database, recording the page frame by frame together with the real mouse path. Remotion then draws the cursor, click ripples and the automatic zoom from that recorded path.
- **Calls are two browsers.** A caller and a callee run at once and connect over real WebRTC.
- **Demo data is synthetic.** Names, photos (picsum.photos), the voice note (synthesised) and the camera feed are stand-ins. The demo runs against a throwaway Docker Postgres, never a real database.
- **Frame rate.** The final file is 1080p at 60 fps. Headless screen capture delivers roughly 20 to 50 frames per second, so app footage is resampled to 60 and the cursor and camera motion are what run at a true 60.

```bash
cd video
npm install
npm run audio        # synthesises the soundtrack into public/audio (not committed)
npm run studio       # edit
npm run render       # out/tayy-showcase.mp4 (1920x1080, 60 fps)
npm run thumbnail    # out/thumbnail.png
```

To re-capture the footage, start the demo stack described in [`video/scripts`](video/scripts) (`env.sh`, `client-env.sh`, `seed.mjs`, `bots.mjs`, `reset.sh`) and run the `clips-*.mjs` scripts.

## Known limitations

These are accepted for this portfolio project.

- **No TURN server.** Calls use public STUN only, so two people behind symmetric NATs or strict firewalls see "Call failed". Run coturn and set `NEXT_PUBLIC_ICE_SERVERS` to fix it.
- **Single server instance.** Rate limits, presence, socket rooms and call timers live in memory.
- A callee who reconnects while a call is still ringing does not get the offer again.
- The Archived tab and message search cover the first 50 chats loaded.
- Real packet loss during a call (ICE restart) was tested by forcing the code path, not by degrading a real network.

Evidence: [FUNCTIONAL_CLOSURE](docs/acceptance/FUNCTIONAL_CLOSURE.md), [DEPLOYMENT_CLOSURE](docs/acceptance/DEPLOYMENT_CLOSURE.md).
