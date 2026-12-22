// One-to-one WebRTC call signalling. Event contract in docs/CALLS_CONTRACT.md.
// Media is peer to peer; the server authorises, relays signalling and records history.
import { query, transaction } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { toUsers } from "../utils/realtime.js"
import { log } from "../utils/log.js"
import { limit, badInput, isId, membership, memberIds, assertNotBlocked } from "./access.js"
import { toMessage } from "./chat.js"

// Exported so tests can shrink them.
export const timing = { ring: 45_000, grace: 30_000 }

const MAX_SDP = 32 * 1024
const MAX_CANDIDATE = 2048
const notFound = () => new AppError("NOT_FOUND", "call not found")

// shortcut: timers are per process, so a second server instance would not see them; move to Redis then.
const timers = new Map()
const later = (key, ms, work) => {
  clearTimeout(timers.get(key))
  const timer = setTimeout(() => {
    timers.delete(key)
    work().catch(error => log("error", "call timer failed", { error: error.message }))
  }, ms)
  timer.unref()
  timers.set(key, timer)
}
const clearTimers = callId => {
  for (const [key, timer] of timers) if (key.includes(callId)) { clearTimeout(timer); timers.delete(key) }
}

function description(value, type) {
  if (!value || typeof value !== "object" || !["offer", "answer"].includes(value.type) || (type && value.type !== type) ||
      typeof value.sdp !== "string" || !value.sdp || value.sdp.length > MAX_SDP) throw badInput("invalid session description")
  return { type: value.type, sdp: value.sdp }
}

function candidate(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || JSON.stringify(value).length > MAX_CANDIDATE) throw badInput("invalid ice candidate")
  return value
}

// Same error for "does not exist" and "not yours".
async function participantCall(userId, callId) {
  if (isId(callId)) {
    const { rows: [call] } = await query("SELECT * FROM calls WHERE _id = $1 AND (caller_id = $2 OR callee_id = $2)", [callId, userId])
    if (call) return call
  }
  throw notFound()
}

// Moves a call to a terminal state exactly once (the conditional UPDATE decides), writes the history
// message under the conversation lock and tells both users. Returns null if it was already over.
async function finish(callId, from, state) {
  const done = await transaction(async run => {
    const { rows: [lock] } = await run(
      "SELECT c._id FROM conversations c JOIN calls k ON k.conversation_id = c._id WHERE k._id = $1 FOR UPDATE OF c", [callId])
    if (!lock) return null
    const { rows: [call] } = await run(
      `UPDATE calls SET state = $3, ended_at = now() WHERE _id = $1 AND state = ANY($2::text[])
       RETURNING *, coalesce(floor(extract(epoch FROM ended_at - answered_at)), 0)::int AS duration`,
      [callId, from, state])
    if (!call) return null

    const { rows: [{ before }] } = await run("SELECT coalesce(max(seq), 0) AS before FROM messages WHERE conversation_id = $1", [call.conversation_id])
    const { rows: [row] } = await run(
      `INSERT INTO messages (sender_id, conversation_id, text_content, type, media) VALUES ($1, $2, $3, 'call', '[]'::jsonb) RETURNING *`,
      [call.caller_id, call.conversation_id, JSON.stringify({ call_id: call._id, media: call.media, state, duration: call.duration })])
    await run('UPDATE conversations SET "updatedAt" = now() WHERE _id = $1', [call.conversation_id])
    await run("UPDATE conversation_members SET hidden = false WHERE conversation_id = $1", [call.conversation_id])
    // Only a missed call is unread for the callee; the rest are marked seen, but never over older unread messages.
    if (state !== "missed") {
      await run(
        `UPDATE conversation_members SET last_read_seq = $3, last_delivered_seq = GREATEST(last_delivered_seq, $3)
         WHERE conversation_id = $1 AND user_id = $2 AND last_read_seq >= $4`,
        [call.conversation_id, call.callee_id, row.seq, before])
    }
    return { call, row }
  })
  if (!done) return null
  const { call, row } = done
  clearTimers(call._id)
  for (const id of [call.caller_id, call.callee_id]) toUsers([id], "message-reception", toMessage(row, id))
  toUsers([call.caller_id, call.callee_id], "call:ended", { call_id: call._id, conversation_id: call.conversation_id, state, duration: call.duration })
  return call
}

// Never throws: late timers can fire after the pool is closed.
const settle = (callId, from, state) => finish(callId, from, state).catch(error => log("error", "closing call failed", { error: error.message }))

let swept = false
// Rows left open by a crash or restart (timers are lost) are closed as failed. Best effort, once per process.
function sweepStale() {
  if (swept) return
  swept = true
  query("SELECT _id FROM calls WHERE state IN ('ringing', 'active') AND created_at < now() - interval '1 minute'")
    .then(({ rows }) => Promise.all(rows.map(r => settle(r._id, ["ringing", "active"], "failed"))))
    .catch(error => log("error", "call sweep failed", { error: error.message }))
}

// `on` is the wrapper from Socket.IO.js (rate limit + ack + error mapping). It acks only { ok: true },
// so invite and resume, which return data, use `reply` (same limit, same error mapping, plus the returned fields).
export function registerCalls(socket, userId, on) {
  sweepStale()
  const body = data => (data && typeof data === "object" ? data : {})
  const reply = (event, handler) => socket.on(event, async (...args) => {
    const ack = typeof args.at(-1) === "function" ? args.pop() : () => {}
    try {
      limit(`event:${userId}`, 100, 10_000)
      ack({ ok: true, ...await handler(body(args[0])) })
    } catch (error) {
      const known = error instanceof AppError
      if (!known) log("error", "socket event failed", { event, error: error.message })
      ack({ ok: false, error: known ? error.message : "request failed" })
    }
  })

  reply("call:invite", async ({ conversation_id, media, offer }) => {
    limit(`call-invite:${userId}`, 10, 60_000)
    if (media !== "audio" && media !== "video") throw badInput("media must be audio or video")
    const sdp = description(offer, "offer")
    const conversation = await membership(userId, conversation_id)
    if (conversation.type !== "conversation") throw badInput("calls are only available in direct chats")
    const others = (await memberIds(conversation_id)).filter(id => id !== userId)
    if (others.length !== 1) throw notFound()
    const [calleeId] = others
    await assertNotBlocked(userId, others)

    const { call, caller } = await transaction(async run => {
      // Per-user advisory locks make "is anyone busy" + insert atomic across conversations.
      for (const id of [userId, calleeId].sort()) await run("SELECT pg_advisory_xact_lock(hashtext($1))", [`call:${id}`])
      const { rowCount } = await run(
        "SELECT 1 FROM calls WHERE state IN ('ringing', 'active') AND (caller_id = ANY($1::text[]) OR callee_id = ANY($1::text[])) LIMIT 1",
        [[userId, calleeId]])
      if (rowCount) throw badInput("busy")
      const { rows: [call] } = await run(
        "INSERT INTO calls (conversation_id, caller_id, callee_id, media) VALUES ($1, $2, $3, $4) RETURNING _id",
        [conversation_id, userId, calleeId, media])
      const { rows: [caller] } = await run("SELECT _id, name, image FROM users WHERE _id = $1", [userId])
      return { call, caller }
    })
    later(`ring:${call._id}`, timing.ring, () => settle(call._id, ["ringing"], "missed"))
    toUsers([calleeId], "call:incoming", { call_id: call._id, conversation_id, media, offer: sdp, from: caller })
    return { call_id: call._id }
  })

  on("call:answer", async data => {
    const { call_id, answer } = body(data)
    const sdp = description(answer, "answer")
    const existing = await participantCall(userId, call_id)
    if (existing.callee_id !== userId) throw new AppError("FORBIDDEN", "only the callee can answer")
    // Only the first answer wins, whichever of the callee's tabs sent it.
    const { rows: [call] } = await query(
      "UPDATE calls SET state = 'active', answered_at = now() WHERE _id = $1 AND callee_id = $2 AND state = 'ringing' RETURNING *",
      [call_id, userId])
    if (!call) throw badInput("call is not ringing")
    clearTimers(call._id)
    toUsers([call.caller_id], "call:answered", { call_id, answer: sdp })
    socket.to(`user:${userId}`).emit("call:handled", { call_id })
  })

  on("call:decline", async data => {
    const call = await participantCall(userId, body(data).call_id)
    if (call.callee_id !== userId) throw new AppError("FORBIDDEN", "only the callee can decline")
    await finish(call._id, ["ringing"], "declined")
  })

  on("call:end", async data => {
    const call = await participantCall(userId, body(data).call_id)
    const caller = call.caller_id === userId
    const state = call.state === "active" ? "ended" : caller ? "cancelled" : "declined"
    // Already over (or answered meanwhile) is fine: ending twice is idempotent.
    await finish(call._id, [call.state === "active" ? "active" : "ringing"], state)
  })

  on("call:signal", async data => {
    const { call_id, description: desc, candidate: cand } = body(data)
    if (desc == null && cand == null) throw badInput("a description or a candidate is required")
    const payload = { call_id, ...(desc != null && { description: description(desc) }), ...(cand != null && { candidate: candidate(cand) }) }
    const call = await participantCall(userId, call_id)
    if (!(call.state === "active" || (call.state === "ringing" && call.caller_id === userId))) throw badInput("call is not in progress")
    toUsers([call.caller_id === userId ? call.callee_id : call.caller_id], "call:signal", payload)
  })

  reply("call:resume", async ({ call_id }) => {
    const call = await participantCall(userId, call_id)
    if (call.state !== "ringing" && call.state !== "active") throw badInput("call is over")
    clearTimeout(timers.get(`grace:${call._id}:${userId}`))
    timers.delete(`grace:${call._id}:${userId}`)
    return { state: call.state, media: call.media, peer_id: call.caller_id === userId ? call.callee_id : call.caller_id }
  })

  socket.on("disconnect", async () => {
    // Other tabs or a quick reconnect keep the user reachable; only the last socket starts the grace period.
    if (socket.nsp.adapter.rooms.get(`user:${userId}`)?.size) return
    try {
      const { rows } = await query(
        `SELECT _id FROM calls WHERE (state = 'active' AND (caller_id = $1 OR callee_id = $1)) OR (state = 'ringing' AND caller_id = $1)`,
        [userId])
      for (const { _id } of rows) {
        later(`grace:${_id}:${userId}`, timing.grace, async () => {
          if (!await finish(_id, ["ringing"], "cancelled")) await finish(_id, ["active"], "failed")
        })
      }
    } catch (error) {
      log("error", "call disconnect handling failed", { error: error.message })
    }
  })
}

const clamp = (value, min, max, fallback) => Math.min(Math.max(value ?? fallback, min), max)

export async function listCalls(userId, limitCount) {
  const { rows } = await query(
    `SELECT k._id, k.conversation_id, k.media, k.state, k.created_at,
       CASE WHEN k.caller_id = $1 THEN 'out' ELSE 'in' END AS direction,
       coalesce(floor(extract(epoch FROM k.ended_at - k.answered_at)), 0)::int AS duration,
       json_build_object('_id', u._id, 'name', u.name, 'image', u.image) AS peer
     FROM calls k JOIN users u ON u._id = CASE WHEN k.caller_id = $1 THEN k.callee_id ELSE k.caller_id END
     WHERE k.caller_id = $1 OR k.callee_id = $1
     ORDER BY k.created_at DESC, k._id LIMIT $2`,
    [userId, clamp(limitCount, 1, 100, 30)])
  return rows.map(({ created_at, ...row }) => ({ ...row, createdAt: created_at.toISOString() }))
}
