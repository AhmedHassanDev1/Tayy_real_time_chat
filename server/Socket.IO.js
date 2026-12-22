import { Server } from "socket.io"
import { CLIENT_URL } from "./exports.js"
import { redis, query } from "./models/index.js"
import { authenticate, tokenFromRequest } from "./utils/session.js"
import { setIo, toUsers } from "./utils/realtime.js"
import { rateLimit } from "./utils/rateLimit.js"
import { AppError } from "./utils/errors.js"
import { log } from "./utils/log.js"
import { limit, badInput } from "./Services/access.js"
import { registerCalls } from "./Services/calls.js"
import { markReceipt, deleteForEveryone, hideMessage, typing, presenceAudience } from "./Services/chat.js"

// Presence is a connection count per user, so one closed tab does not mark the user offline.
async function presence(userId, delta) {
  const count = await redis.hIncrBy("onlineUsers", userId, delta)
  if (delta > 0 && count === 1) toUsers(await presenceAudience(userId), "online", userId)
  if (delta < 0 && count <= 0) {
    await redis.hDel("onlineUsers", userId)
    await query('UPDATE users SET "Last_seen" = now() WHERE _id = $1', [userId])
    toUsers(await presenceAudience(userId), "offline", userId)
  }
}

const MAX_SOCKETS_PER_USER = 20

// Disconnect handlers write to Redis and Postgres; shutdown waits for them.
const pending = new Set()
export const presenceSettled = () => Promise.allSettled(pending)

export function attachSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: CLIENT_URL, credentials: true },
    // 64 KB: a video offer with all codecs is ~15 KB of SDP; every other event is a few hundred bytes
    maxHttpBufferSize: 64 * 1024,
    // CORS alone does not stop a cross-site websocket upgrade
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === CLIENT_URL)
  })
  setIo(io)

  io.use(async (socket, next) => {
    try {
      const session = await authenticate(socket.handshake.auth?.token ?? tokenFromRequest(socket.request))
      if (!session) return next(new Error("authentication required"))
      const open = io.sockets.adapter.rooms.get(`user:${session.user_id}`)?.size ?? 0
      if (open >= MAX_SOCKETS_PER_USER || !rateLimit(`socket:${session.user_id}`, 60, 60_000)) return next(new Error("too many connections"))
      socket.data = session
      next()
    } catch (error) {
      log("error", "socket authentication failed", { error: error.message })
      next(new Error("unavailable"))
    }
  })

  io.on("connection", socket => {
    const { user_id: userId, sid, expiresAt } = socket.data
    socket.join([`user:${userId}`, `session:${sid}`])
    const expiry = setTimeout(() => socket.disconnect(true), Math.min(expiresAt - Date.now(), 2 ** 31 - 1))

    const on = (event, handler) => socket.on(event, async (...args) => {
      const ack = typeof args.at(-1) === "function" ? args.pop() : () => {}
      try {
        limit(`event:${userId}`, 100, 10_000)
        await handler(...args)
        ack({ ok: true })
      } catch (error) {
        const known = error instanceof AppError
        if (!known) log("error", "socket event failed", { event, error: error.message })
        ack({ ok: false, error: known ? error.message : "request failed" })
      }
    })

    on("delete-message", (type, messageId) => {
      if (type === "everyone") return deleteForEveryone(userId, messageId)
      if (type === "for me") return hideMessage(userId, messageId)
      throw badInput("unknown deletion type")
    })
    on("message-delivered", data => markReceipt(userId, data?.conversation_id, data?.message_id, "delivered"))
    on("mark-read", data => markReceipt(userId, data?.conversation_id, data?.message_id, "read"))
    registerCalls(socket, userId, on)
    on("typing", data => typing(userId, data?.conversation_id, data?.isTyping, data?.kind))

    const track = delta => {
      const work = presence(userId, delta)
        .catch(error => log("error", "presence failed", { error: error.message }))
        .finally(() => pending.delete(work))
      pending.add(work)
    }
    socket.on("disconnect", () => {
      clearTimeout(expiry)
      track(-1)
    })
    track(1)
  })

  return io
}
