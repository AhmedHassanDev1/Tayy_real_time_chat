// Messages, conversations and receipts. The database is the source of truth; events are sent after commit.
import { query, transaction, redis } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { toUsers } from "../utils/realtime.js"
import { uploadAll, destroyAssets, setAssetGuard } from "../utils/uploads.js"
import { limit, badInput, isId, membership, memberIds, blockedEitherWay, assertNotBlocked } from "./access.js"

export const MAX_TEXT = 5000
// shortcut: jsonb containment scan (no index), fine while unsending media is rare; add a GIN index if it shows up in slow queries.
setAssetGuard(async publicId =>
  (await query("SELECT 1 FROM messages WHERE media @> $1::jsonb LIMIT 1", [JSON.stringify([{ public_id: publicId }])])).rowCount > 0)
const messageNotFound = () => new AppError("NOT_FOUND", "message not found")
const clamp = (value, min, max, fallback) => Math.min(Math.max(value ?? fallback, min), max)

// One select for every read of a message: joins the message it replies to and the read/delivered marks of its
// sender's audience (the lowest watermark among the other members: what "everyone" has received / read).
export const MESSAGE_COLS = `m.*, r.sender_id AS r_sender_id, ru.name AS r_sender_name, r.text_content AS r_text, r.type AS r_type,
  r.deleted_at AS r_deleted_at, r.deletes AS r_deletes, mk.others_read, mk.others_delivered`
export const MESSAGE_FROM = `messages m
  LEFT JOIN messages r ON r._id = m.reply_to
  LEFT JOIN users ru ON ru._id = r.sender_id
  CROSS JOIN LATERAL (SELECT min(last_read_seq) AS others_read, min(last_delivered_seq) AS others_delivered
    FROM conversation_members WHERE conversation_id = m.conversation_id AND user_id <> m.sender_id) mk`

export async function messageRow(run, where, params) {
  const { rows: [row] } = await run(`SELECT ${MESSAGE_COLS} FROM ${MESSAGE_FROM} WHERE ${where}`, params)
  return row
}

const cleared = n => `(SELECT cleared_seq FROM conversation_members WHERE conversation_id = m.conversation_id AND user_id = $${n})`

function toReply(row, viewerId) {
  // raw `RETURNING *` rows carry no joined reply columns
  if (!row.reply_to || !row.r_deletes) return null
  const gone = !!row.r_deleted_at || row.r_deletes.includes(viewerId)
  return {
    __typename: "Reply",
    _id: row.reply_to,
    sender_id: row.r_sender_id,
    sender_name: row.r_sender_name,
    text_content: gone ? null : row.r_text,
    kind: gone ? "deleted" : ["image", "audio", "video", "call"].includes(row.r_type) ? row.r_type : "text"
  }
}

// The only shape of a message that leaves the server.
export function toMessage(row, viewerId) {
  const deleted = !!row.deleted_at || row.deletes.includes(viewerId)
  const seq = Number(row.seq)
  let receipt = null
  if (row.sender_id === viewerId) {
    receipt = seq <= Number(row.others_read ?? 0) ? "read" : seq <= Number(row.others_delivered ?? 0) ? "delivered" : "sent"
  }
  return {
    __typename: "Message",
    _id: row._id,
    sender_id: row.sender_id,
    conversation_id: row.conversation_id,
    text_content: deleted ? null : row.text_content,
    type: row.type,
    media: deleted ? [] : row.media.map(({ url, type, format }) => ({ __typename: "Media", url, type, format })),
    createdAt: new Date(row.createdAt).toISOString(),
    Status: deleted ? "deleted" : "send",
    receipt,
    edited: row.edited_at != null,
    forwarded: !!row.forwarded,
    reply_to: toReply(row, viewerId)
  }
}

async function directConversation(run, userId, receiverId) {
  const members = [userId, receiverId].sort()
  const { rows: [conversation] } = await run(
    `INSERT INTO conversations (type, direct_key) VALUES ('conversation', $1)
     ON CONFLICT (direct_key) DO UPDATE SET direct_key = EXCLUDED.direct_key RETURNING _id`,
    [members.join(":")])
  await run(
    "INSERT INTO conversation_members (conversation_id, user_id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [conversation._id, members])
  return conversation._id
}

const sentBefore = (userId, clientId, run = query) => messageRow(run, "m.sender_id = $1 AND m.client_id = $2", [userId, clientId])

// Inserts one message (caller holds the conversation lock), bumps the chat and brings it back for members who
// deleted it. Returns null when client_id was already stored.
export async function storeMessage(run, userId, conversationId, { text, type, media, clientId = null, replyToId = null, forwarded = false }) {
  const { rows: [inserted] } = await run(
    `INSERT INTO messages (sender_id, conversation_id, text_content, type, media, client_id, reply_to, forwarded)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
     ON CONFLICT (sender_id, client_id) WHERE client_id IS NOT NULL DO NOTHING RETURNING _id`,
    [userId, conversationId, text || null, type, JSON.stringify(media), clientId, replyToId, forwarded])
  if (!inserted) return null
  await run('UPDATE conversations SET "updatedAt" = now() WHERE _id = $1', [conversationId])
  const { rows: revived } = await run(
    "UPDATE conversation_members SET hidden = false WHERE conversation_id = $1 AND hidden RETURNING user_id", [conversationId])
  return { row: await messageRow(run, "m._id = $1", [inserted._id]), revived: revived.map(r => r.user_id) }
}

// Announces a stored message after commit.
export function announce(members, { row, revived }, senderId) {
  const message = toMessage(row, senderId)
  toUsers(members, "message-reception", message)
  if (revived.length) toUsers(revived, "conversation-updated", { conversation_id: row.conversation_id })
  return message
}

export async function sendMessage(userId, { conversationId, receiverId, text, media, clientId, replyToId }) {
  limit(`send:${userId}`, 30, 10_000)
  text = (text ?? "").trim()
  const files = (media ?? []).filter(Boolean)
  if (text.includes("\0")) throw badInput("message contains invalid characters")
  if (text.length > MAX_TEXT) throw badInput(`message is longer than ${MAX_TEXT} characters`)
  if (!text && !files.length) throw badInput("message is empty")
  if (clientId != null && !isId(clientId)) throw badInput("invalid client_message_id")
  if (replyToId != null && !isId(replyToId)) throw badInput("reply target not found")

  // A retry of an already stored message returns it instead of storing a second copy.
  const previous = clientId && await sentBefore(userId, clientId)
  if (previous) return toMessage(previous, userId)

  // Authorize before spending an upload.
  if (conversationId) {
    const conversation = await membership(userId, conversationId)
    if (conversation.type === "conversation") {
      await assertNotBlocked(userId, (await memberIds(conversationId)).filter(id => id !== userId))
    }
  } else {
    if (!isId(receiverId) || receiverId === userId) throw badInput("a conversation or another user is required")
    const { rowCount } = await query("SELECT 1 FROM users WHERE _id = $1", [receiverId])
    if (!rowCount) throw new AppError("NOT_FOUND", "user not found")
    await assertNotBlocked(userId, [receiverId])
    const { rowCount: exists } = await query("SELECT 1 FROM conversations WHERE direct_key = $1", [[userId, receiverId].sort().join(":")])
    if (!exists) limit(`new-conversation:${userId}`, 30, 3_600_000)
  }

  if (files.length) limit(`upload:${userId}`, 20, 60_000)
  const uploaded = files.length ? await uploadAll(files) : []

  let result
  try {
    result = await transaction(async run => {
      const id = conversationId || await directConversation(run, userId, receiverId)
      // Serialises writers per conversation (keeps seq in commit order) and re-checks access.
      await run("SELECT 1 FROM conversations WHERE _id = $1 FOR UPDATE", [id])
      const conversation = await membership(userId, id, run)
      const members = await memberIds(id, run)
      if (conversation.type === "conversation") await assertNotBlocked(userId, members.filter(m => m !== userId), run)

      if (replyToId != null) {
        // the replied-to message must be a live, visible one of this same conversation
        const { rowCount } = await run(
          `SELECT 1 FROM messages x JOIN conversation_members cm ON cm.conversation_id = x.conversation_id AND cm.user_id = $3
           WHERE x._id = $1 AND x.conversation_id = $2 AND x.deleted_at IS NULL AND x.seq > cm.cleared_seq`,
          [replyToId, id, userId])
        if (!rowCount) throw badInput("reply target not found")
      }
      const stored = await storeMessage(run, userId, id, {
        text, type: text ? "text" : uploaded[0].type, media: uploaded, clientId: clientId ?? null, replyToId: replyToId ?? null })
      if (!stored) return { duplicate: await sentBefore(userId, clientId, run) }
      return { stored, members }
    })
  } catch (error) {
    await destroyAssets(uploaded)
    throw error
  }

  if (result.duplicate) {
    await destroyAssets(uploaded)
    return toMessage(result.duplicate, userId)
  }
  return announce(result.members, result.stored, userId)
}

async function advanceWatermark(userId, conversation, seq, kind) {
  const column = kind === "read" ? "last_read_seq" : "last_delivered_seq"
  const { rowCount } = await query(
    `UPDATE conversation_members
     SET last_delivered_seq = GREATEST(last_delivered_seq, $3)
         ${kind === "read" ? ", last_read_seq = GREATEST(last_read_seq, $3)" : ""}
     WHERE conversation_id = $1 AND user_id = $2 AND ${column} < $3`,
    [conversation._id, userId, seq])
  if (!rowCount) return

  let audience = await memberIds(conversation._id)
  if (conversation.type === "conversation" && await blockedEitherWay(userId, audience)) audience = [userId]
  const { rows: [message] } = await query("SELECT _id FROM messages WHERE conversation_id = $1 AND seq = $2", [conversation._id, seq])
  toUsers(audience, "receipts", { conversation_id: conversation._id, user_id: userId, kind, message_id: message?._id ?? null })
}

// kind: "delivered" needs the id of a message the client really received; "read" defaults to the latest.
export async function markReceipt(userId, conversationId, messageId, kind) {
  const conversation = await membership(userId, conversationId)
  if (messageId == null && kind === "delivered") throw badInput("message_id is required")
  if (messageId != null && !isId(messageId)) throw messageNotFound()
  const { rows: [{ seq }] } = await query(
    "SELECT max(seq) AS seq FROM messages WHERE conversation_id = $1 AND ($2::text IS NULL OR _id = $2)",
    [conversationId, messageId ?? null])
  if (seq == null && messageId != null) throw messageNotFound()
  if (seq != null) await advanceWatermark(userId, conversation, seq, kind)
  if (kind === "read") {
    // reading clears a manual "mark as unread", even when nothing newer arrived
    const { rowCount } = await query(
      "UPDATE conversation_members SET marked_unread = false WHERE conversation_id = $1 AND user_id = $2 AND marked_unread", [conversationId, userId])
    if (rowCount) toUsers([userId], "conversation-updated", { conversation_id: conversationId })
  }
}

export async function listMessages(userId, conversationId, { limit: size, offset, afterId } = {}) {
  if (!conversationId) return []
  const conversation = await membership(userId, conversationId)
  size = clamp(size, 1, 100, 50)

  let rows
  if (afterId) {
    // recovery after a reconnect: everything newer than the last message the client has
    ({ rows } = await query(
      `SELECT ${MESSAGE_COLS} FROM ${MESSAGE_FROM} WHERE m.conversation_id = $1
       AND m.seq > (SELECT seq FROM messages WHERE _id = $2 AND conversation_id = $1) AND m.seq > ${cleared(4)}
       ORDER BY m.seq LIMIT $3`,
      [conversationId, afterId, size, userId]))
  } else {
    // newest page first, returned oldest to newest; offset walks back in history
    ({ rows } = await query(
      `SELECT * FROM (SELECT ${MESSAGE_COLS} FROM ${MESSAGE_FROM} WHERE m.conversation_id = $1 AND m.seq > ${cleared(4)}
         ORDER BY m.seq DESC OFFSET $2 LIMIT $3) page
       ORDER BY seq`,
      [conversationId, clamp(offset, 0, 1_000_000, 0), size, userId]))
  }
  if (rows.length) await advanceWatermark(userId, conversation, rows.at(-1).seq, "delivered")
  return rows.map(row => toMessage(row, userId))
}

export async function listConversations(userId, { limit: size, offset, id, archived } = {}) {
  const { rows } = await query(
    `SELECT c._id, c.type, c.name, mine.role AS my_role,
       (mine.pinned_at IS NOT NULL) AS pinned, mine.archived, mine.muted, mine.marked_unread,
       (SELECT count(*)::int FROM messages x
          WHERE x.conversation_id = c._id AND x.seq > greatest(mine.last_read_seq, mine.cleared_seq) AND x.sender_id <> $1
            AND x.deleted_at IS NULL AND NOT ($1 = ANY(x.deletes))
            AND CASE WHEN x.type = 'call' THEN x.text_content::jsonb ->> 'state' = 'missed' ELSE true END) AS unread_count,
       (SELECT coalesce(json_agg(json_build_object('_id', u._id, 'name', u.name, 'image', u.image) ORDER BY m.joined_at, u._id), '[]')
          FROM conversation_members m JOIN users u ON u._id = m.user_id
          WHERE m.conversation_id = c._id AND m.user_id <> $1) AS others,
       (SELECT row_to_json(l) FROM (SELECT ${MESSAGE_COLS} FROM ${MESSAGE_FROM}
          WHERE m.conversation_id = c._id AND m.seq > mine.cleared_seq ORDER BY m.seq DESC LIMIT 1) l) AS last_row,
       EXISTS (SELECT 1 FROM conversation_members m JOIN blocks b
                 ON (b.blocker_id = $1 AND b.blocked_id = m.user_id) OR (b.blocked_id = $1 AND b.blocker_id = m.user_id)
               WHERE m.conversation_id = c._id) AS blocked
     FROM conversation_members mine
     JOIN conversations c ON c._id = mine.conversation_id
     WHERE mine.user_id = $1 AND NOT mine.hidden AND ($4::text IS NULL OR c._id = $4)
       AND ($4::text IS NOT NULL OR mine.archived = $5::boolean)
     ORDER BY mine.pinned_at DESC NULLS LAST, c."updatedAt" DESC, c._id OFFSET $2 LIMIT $3`,
    [userId, clamp(offset, 0, 1_000_000, 0), clamp(size, 1, 100, 25), id ?? null, archived ?? false])

  // presence is read once here, so asking for it repeatedly in one request costs nothing
  const online = await onlineIds(rows.filter(r => r.type === "conversation" && !r.blocked && r.others[0]).map(r => r.others[0]._id))

  return rows.map(({ others, last_row, blocked, ...row }) => {
    const direct = row.type === "conversation"
    const other = direct ? others[0] : null
    return {
      ...row,
      name: direct ? other?.name ?? "Unknown" : row.name || others.map(u => u.name).join(", ") || "Group",
      image: other?.image ?? null,
      IsOnline: direct ? !blocked && online.has(other?._id) : null,
      members: direct ? null : others,
      members_count: others.length + 1,
      last_message: last_row && toMessage(last_row, userId)
    }
  })
}

export async function getConversation(userId, conversationId) {
  await membership(userId, conversationId)
  const [conversation] = await listConversations(userId, { id: conversationId })
  return conversation
}

async function onlineIds(userIds) {
  if (!userIds.length) return new Set()
  try {
    // users who turned presence off never show as online
    const { rows } = await query("SELECT _id FROM users WHERE _id = ANY($1::text[]) AND show_presence", [userIds])
    const visible = rows.map(r => r._id)
    if (!visible.length) return new Set()
    const counts = await redis.hmGet("onlineUsers", visible)
    return new Set(visible.filter((_, i) => Number(counts[i]) > 0))
  } catch {
    return new Set()
  }
}

// A message of a conversation the user belongs to, after anything they cleared.
export async function ownVisibleMessage(userId, messageId) {
  if (isId(messageId)) {
    const { rows: [row] } = await query(
      `SELECT m.* FROM messages m
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = $2
       WHERE m._id = $1 AND m.seq > cm.cleared_seq`,
      [messageId, userId])
    if (row) return row
  }
  throw messageNotFound()
}

export async function deleteForEveryone(userId, messageId) {
  limit(`write:${userId}`, 60, 60_000)
  const message = await ownVisibleMessage(userId, messageId)
  if (message.sender_id !== userId) throw new AppError("FORBIDDEN", "only the sender can unsend a message")
  await query("UPDATE messages SET deleted_at = now(), text_content = NULL, media = '[]' WHERE _id = $1", [messageId])
  await destroyAssets(message.media)
  toUsers(await memberIds(message.conversation_id), "Receive-deleted-message", messageId)
}

export async function hideMessage(userId, messageId) {
  limit(`write:${userId}`, 60, 60_000)
  await ownVisibleMessage(userId, messageId)
  await query("UPDATE messages SET deletes = array_append(deletes, $2) WHERE _id = $1 AND NOT ($2 = ANY(deletes))", [messageId, userId])
  toUsers([userId], "Receive-deleted-message", messageId)
}

export async function typing(userId, conversationId, isTyping, kind) {
  await membership(userId, conversationId)
  const { rows } = await query(
    `SELECT m.user_id FROM conversation_members m
     WHERE m.conversation_id = $1 AND m.user_id <> $2 AND NOT EXISTS (
       SELECT 1 FROM blocks b WHERE (b.blocker_id = $2 AND b.blocked_id = m.user_id)
                                 OR (b.blocked_id = $2 AND b.blocker_id = m.user_id))`,
    [conversationId, userId])
  toUsers(rows.map(r => r.user_id), "typing", { conversation_id: conversationId, user_id: userId, isTyping: !!isTyping, ...(kind === "recording" && { kind }) })
}

// Who may learn that this user went online or offline.
export async function presenceAudience(userId) {
  const { rows } = await query(
    `SELECT DISTINCT o.user_id FROM conversation_members me
     JOIN conversation_members o ON o.conversation_id = me.conversation_id AND o.user_id <> me.user_id
     WHERE me.user_id = $1 AND EXISTS (SELECT 1 FROM users WHERE _id = $1 AND show_presence) AND NOT EXISTS (
       SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = o.user_id)
                                 OR (b.blocked_id = $1 AND b.blocker_id = o.user_id))`,
    [userId])
  return rows.map(r => r.user_id)
}
