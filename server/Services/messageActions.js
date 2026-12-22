// Edit, forward and search. Contract in schema/index.js.
import { query, transaction } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { toUsers } from "../utils/realtime.js"
import { limit, badInput, isId, membership, memberIds, assertNotBlocked } from "./access.js"
import { MAX_TEXT, MESSAGE_COLS, MESSAGE_FROM, messageRow, ownVisibleMessage, storeMessage, announce, toMessage } from "./chat.js"

const MAX_FORWARD_TARGETS = 5
const notFound = () => new AppError("NOT_FOUND", "message not found")
const likeEscape = s => s.replace(/[\\%_]/g, m => "\\" + m)

// Sender-only, text messages only. Emits "message-updated" (toMessage(row, editorId)) to every member. Returns the message.
export async function editMessage(userId, messageId, text) {
  limit(`write:${userId}`, 60, 60_000)
  text = (text ?? "").trim()
  if (!text || text.length > MAX_TEXT || text.includes("\0")) throw badInput(`message must be 1-${MAX_TEXT} characters`)
  const message = await ownVisibleMessage(userId, messageId)
  if (message.deleted_at) throw notFound()
  if (message.sender_id !== userId) throw new AppError("FORBIDDEN", "only the sender can edit a message")
  if (message.type !== "text" || message.media.length) throw badInput("only text messages can be edited")

  // a blocked pair cannot exchange new text, so an edit is refused like a send (history would show it otherwise)
  const { type } = await membership(userId, message.conversation_id)
  const audience = await memberIds(message.conversation_id)
  if (type === "conversation") await assertNotBlocked(userId, audience.filter(id => id !== userId))

  const { rowCount } = await query(
    'UPDATE messages SET text_content = $2, edited_at = now(), "updatedAt" = now() WHERE _id = $1 AND deleted_at IS NULL',
    [messageId, text])
  if (!rowCount) throw notFound()
  const result = toMessage(await messageRow(query, "m._id = $1", [messageId]), userId)
  toUsers(audience, "message-updated", result)
  return result
}

// Copies a visible message into each target conversation the user belongs to (max 5). Emits "message-reception" per copy. Returns the new messages.
export async function forwardMessages(userId, messageId, conversationIds) {
  if (!Array.isArray(conversationIds) || !conversationIds.every(isId)) throw badInput("invalid conversation list")
  // sorted: concurrent forwards lock the conversations in the same order, so they cannot deadlock
  const targets = [...new Set(conversationIds)].sort()
  if (!targets.length || targets.length > MAX_FORWARD_TARGETS) throw badInput(`choose between 1 and ${MAX_FORWARD_TARGETS} conversations`)
  targets.forEach(() => limit(`send:${userId}`, 30, 10_000))

  const source = await ownVisibleMessage(userId, messageId)
  if (source.deleted_at || source.deletes.includes(userId)) throw notFound()
  if (source.type === "call") throw badInput("calls cannot be forwarded")

  const sent = await transaction(async run => {
    const out = []
    for (const id of targets) {
      await run("SELECT 1 FROM conversations WHERE _id = $1 FOR UPDATE", [id])
      const conversation = await membership(userId, id, run)
      const members = await memberIds(id, run)
      if (conversation.type === "conversation") await assertNotBlocked(userId, members.filter(m => m !== userId), run)
      const stored = await storeMessage(run, userId, id, {
        text: source.text_content, type: source.type, media: source.media, forwarded: true })
      out.push({ members, stored })
    }
    return out
  })
  return sent.map(({ members, stored }) => announce(members, stored, userId))
}

// ILIKE over text of non-deleted messages in the user's conversations, after cleared_seq. Returns toMessage rows, newest first.
export async function searchMessages(userId, value, size) {
  limit(`search:${userId}`, 120, 60_000)
  const term = (value ?? "").trim()
  if (!term || term.length > 50 || term.includes("\0")) return []
  const { rows } = await query(
    `SELECT ${MESSAGE_COLS}
     FROM ${MESSAGE_FROM}
     JOIN conversation_members me ON me.conversation_id = m.conversation_id AND me.user_id = $1
     WHERE m.text_content ILIKE $2 AND m.deleted_at IS NULL AND NOT ($1 = ANY(m.deletes))
       AND m.seq > me.cleared_seq AND m.type IS DISTINCT FROM 'call'
     ORDER BY m.seq DESC LIMIT $3`,
    [userId, `%${likeEscape(term)}%`, Math.min(Math.max(size ?? 30, 1), 100)])
  return rows.map(row => toMessage(row, userId))
}
