# One-to-one calls: signalling contract

Media is peer to peer (WebRTC). The server only authorises, relays signalling and records history.
Sockets are already authenticated by session; identity is always `socket.data.user_id`, never a payload field.
Every client event takes an ack `{ ok: true, ...data } | { ok: false, error }` (the `on()` wrapper in `Socket.IO.js` does this).
Only **direct** conversations (type `conversation`) can call. Blocked pairs cannot call. Rate limit: 10 invites / minute / user.

## Client -> server

| Event | Payload | Behaviour |
|---|---|---|
| `call:invite` | `{ conversation_id, media: "audio"\|"video", offer }` (`offer` = RTCSessionDescriptionInit, <= 32 KB) | Caller must be a member and not blocked. If either user is in a `ringing`/`active` call -> `{ok:false,error:"busy"}`. Inserts `calls` row (`ringing`), starts a 45 s ring timer, emits `call:incoming` to the callee's `user:` room. Ack `{ ok:true, call_id }`. |
| `call:answer` | `{ call_id, answer }` | Callee only, call `ringing`. State -> `active`, `answered_at = now()`. Emits `call:answered {call_id, answer}` to the caller and `call:ended {call_id, state:"answered-elsewhere"}`-style `call:handled {call_id}` to the callee's other sockets (so other tabs stop ringing). |
| `call:decline` | `{ call_id }` | Callee only, `ringing`. State `declined`. |
| `call:end` | `{ call_id }` | Either party. `ringing` + caller -> `cancelled`; `ringing` + callee -> `declined`; `active` -> `ended`. |
| `call:signal` | `{ call_id, description?, candidate? }` | Either party, call `ringing` (caller candidates) or `active`. Relayed verbatim (size-limited (a socket packet is capped at 64 KB), shape-checked) to the other user as `call:signal`. Used for ICE candidates and renegotiation / ICE restart (`description` = offer or answer). |
| `call:resume` | `{ call_id }` | After a socket reconnect. Ack `{ ok:true, state, media, peer_id }` if the caller is a participant and the call is `ringing`/`active`, cancelling the disconnect grace timer; else `{ok:false}`. |

## Server -> client

| Event | Payload | To |
|---|---|---|
| `call:incoming` | `{ call_id, conversation_id, media, offer, from: { _id, name, image } }` | callee |
| `call:answered` | `{ call_id, answer }` | caller |
| `call:handled` | `{ call_id }` | callee's other sockets (stop ringing) |
| `call:signal` | `{ call_id, description?, candidate? }` | the other party |
| `call:ended` | `{ call_id, conversation_id, state, duration }` (`state`: ended, missed, declined, cancelled, failed) | both parties' `user:` rooms |

## Lifecycle rules

- Ring timeout 45 s: `ringing` -> `missed`.
- A participant whose **last** socket disconnects while the call is `active` or `ringing` (caller) starts a 30 s grace timer; if they do not `call:resume` in time the call ends `failed` (active) or `cancelled` (ringing). The peer receives `call:signal`-independent `call:ended` only when the call really ends; during grace the peer's client just sees ICE go `disconnected` and attempts an ICE restart.
- Every terminal state writes **one** message into the conversation (so it shows in the thread, the list preview and search): `messages.type = 'call'`, `sender_id = caller`, `text_content = JSON {"call_id","media","state","duration"}` (duration seconds, 0 if never answered). It is inserted under the conversation row lock, emitted as `message-reception` to both members, and advances nothing else (no unread bump for the caller; it counts as unread for the callee only when `missed`).
- Server restart loses timers: on startup, `ringing`/`active` rows older than a minute are closed as `failed` (best effort, in `registerCalls` module init is fine).
- `listCalls(userId, limit)` returns `[{ _id, conversation_id, peer:{_id,name,image}, media, state, direction:"out"|"in", createdAt, duration }]`, newest first, limit 1..100.

## ICE servers

Public STUN by default. Configure `NEXT_PUBLIC_ICE_SERVERS` (JSON array of RTCIceServer) at build time to add TURN. Without TURN, calls between peers behind symmetric NAT will not connect.
