// Messages, conversations and receipts. The database is the source of truth; events are sent after commit.
import { query, transaction, redis } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { toUsers } from "../utils/realtime.js"
import { uploadAll, destroyAssets } from "../utils/uploads.js"
import { limit, badInput, isId, membership, memberIds, blockedEitherWay, assertNotBlocked } from "./access.js"

const MAX_TEXT = 5000
const messageNotFound = () => new AppError("NOT_FOUND", "message not found")
const clamp = (value, min, max, fallback) => Math.min(Math.max(value ?? fallback, min), max)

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
    receipt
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

async function sentBefore(userId, clientId, run = query) {
  const { rows: [row] } = await run("SELECT * FROM messages WHERE sender_id = $1 AND client_id = $2", [userId, clientId])
  return row
}

export async function sendMessage(userId, { conversationId, receiverId, text, media, clientId }) {
  limit(`send:${userId}`, 30, 10_000)
  text = (text ?? "").trim()
  const files = (media ?? []).filter(Boolean)
  if (text.includes("\0")) throw badInput("message contains invalid characters")
  if (text.length > MAX_TEXT) throw badInput(`message is longer than ${MAX_TEXT} characters`)
  if (!text && !files.length) throw badInput("message is empty")
  if (clientId != null && !isId(clientId)) throw badInput("invalid client_message_id")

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

      const { rows: [row] } = await run(
        `INSERT INTO messages (sender_id, conversation_id, text_content, type, media, client_id)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         ON CONFLICT (sender_id, client_id) WHERE client_id IS NOT NULL DO NOTHING RETURNING *`,
        [userId, id, text || null, text ? "text" : uploaded[0].type, JSON.stringify(uploaded), clientId ?? null])
      if (!row) return { duplicate: await sentBefore(userId, clientId, run) }
      await run('UPDATE conversations SET "updatedAt" = now() WHERE _id = $1', [id])
      return { row, members }
    })
  } catch (error) {
    await destroyAssets(uploaded)
    throw error
  }

  if (result.duplicate) {
    await destroyAssets(uploaded)
    return toMessage(result.duplicate, userId)
  }
  const message = toMessage(result.row, userId)
  toUsers(result.members, "message-reception", message)
  return message
}

// Lowest watermark among the other members: what "everyone" has received / read.
async function othersMarks(userId, conversationId) {
  const { rows: [marks] } = await query(
    `SELECT min(last_read_seq) AS others_read, min(last_delivered_seq) AS others_delivered
     FROM conversation_members WHERE conversation_id = $1 AND user_id <> $2`,
    [conversationId, userId])
  return marks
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
  if (seq == null) {
    if (messageId != null) throw messageNotFound()
    return
  }
  await advanceWatermark(userId, conversation, seq, kind)
}

export async function listMessages(userId, conversationId, { limit: size, offset, afterId } = {}) {
  if (!conversationId) return []
  const conversation = await membership(userId, conversationId)
  size = clamp(size, 1, 100, 50)

  let rows
  if (afterId) {
    // recovery after a reconnect: everything newer than the last message the client has
    ({ rows } = await query(
      `SELECT * FROM messages WHERE conversation_id = $1
       AND seq > (SELECT seq FROM messages WHERE _id = $2 AND conversation_id = $1)
       ORDER BY seq LIMIT $3`,
      [conversationId, afterId, size]))
  } else {
    // newest page first, returned oldest to newest; offset walks back in history
    ({ rows } = await query(
      `SELECT * FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY seq DESC OFFSET $2 LIMIT $3) page
       ORDER BY seq`,
      [conversationId, clamp(offset, 0, 1_000_000, 0), size]))
  }
  if (rows.length) await advanceWatermark(userId, conversation, rows.at(-1).seq, "delivered")
  const marks = await othersMarks(userId, conversationId)
  return rows.map(row => toMessage({ ...row, ...marks }, userId))
}

export async function listConversations(userId, { limit: size, offset, id } = {}) {
  const { rows } = await query(
    `SELECT c._id, c.type, c.name, mine.role AS my_role,
       (SELECT count(*)::int FROM messages x
          WHERE x.conversation_id = c._id AND x.seq > mine.last_read_seq AND x.sender_id <> $1
            AND x.deleted_at IS NULL AND NOT ($1 = ANY(x.deletes))) AS unread_count,
       (SELECT coalesce(json_agg(json_build_object('_id', u._id, 'name', u.name, 'image', u.image) ORDER BY m.joined_at, u._id), '[]')
          FROM conversation_members m JOIN users u ON u._id = m.user_id
          WHERE m.conversation_id = c._id AND m.user_id <> $1) AS others,
       (SELECT row_to_json(l) FROM (SELECT * FROM messages WHERE conversation_id = c._id ORDER BY seq DESC LIMIT 1) l) AS last_row,
       marks.others_read, marks.others_delivered,
       EXISTS (SELECT 1 FROM conversation_members m JOIN blocks b
                 ON (b.blocker_id = $1 AND b.blocked_id = m.user_id) OR (b.blocked_id = $1 AND b.blocker_id = m.user_id)
               WHERE m.conversation_id = c._id) AS blocked
     FROM conversation_members mine
     JOIN conversations c ON c._id = mine.conversation_id
     CROSS JOIN LATERAL (
       SELECT min(last_read_seq) AS others_read, min(last_delivered_seq) AS others_delivered
       FROM conversation_members WHERE conversation_id = c._id AND user_id <> $1) marks
     WHERE mine.user_id = $1 AND ($4::text IS NULL OR c._id = $4)
     ORDER BY c."updatedAt" DESC, c._id OFFSET $2 LIMIT $3`,
    [userId, clamp(offset, 0, 1_000_000, 0), clamp(size, 1, 100, 25), id ?? null])

  // presence is read once here, so asking for it repeatedly in one request costs nothing
  const online = await onlineIds(rows.filter(r => r.type === "conversation" && !r.blocked && r.others[0]).map(r => r.others[0]._id))

  return rows.map(({ others, last_row, others_read, others_delivered, blocked, ...row }) => {
    const direct = row.type === "conversation"
    const other = direct ? others[0] : null
    return {
      ...row,
      name: direct ? other?.name ?? "Unknown" : row.name || others.map(u => u.name).join(", ") || "Group",
      image: other?.image ?? null,
      IsOnline: direct ? !blocked && online.has(other?._id) : null,
      members: direct ? null : others,
      members_count: others.length + 1,
      last_message: last_row && toMessage({ ...last_row, others_read, others_delivered }, userId)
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
    const counts = await redis.hmGet("onlineUsers", userIds)
    return new Set(userIds.filter((_, i) => Number(counts[i]) > 0))
  } catch {
    return new Set()
  }
}

async function ownVisibleMessage(userId, messageId) {
  if (isId(messageId)) {
    const { rows: [row] } = await query(
      `SELECT m.* FROM messages m
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = $2
       WHERE m._id = $1`,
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

export async function typing(userId, conversationId, isTyping) {
  await membership(userId, conversationId)
  const { rows } = await query(
    `SELECT m.user_id FROM conversation_members m
     WHERE m.conversation_id = $1 AND m.user_id <> $2 AND NOT EXISTS (
       SELECT 1 FROM blocks b WHERE (b.blocker_id = $2 AND b.blocked_id = m.user_id)
                                 OR (b.blocked_id = $2 AND b.blocker_id = m.user_id))`,
    [conversationId, userId])
  toUsers(rows.map(r => r.user_id), "typing", { conversation_id: conversationId, user_id: userId, isTyping: !!isTyping })
}

// Who may learn that this user went online or offline.
export async function presenceAudience(userId) {
  const { rows } = await query(
    `SELECT DISTINCT o.user_id FROM conversation_members me
     JOIN conversation_members o ON o.conversation_id = me.conversation_id AND o.user_id <> me.user_id
     WHERE me.user_id = $1 AND NOT EXISTS (
       SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = o.user_id)
                                 OR (b.blocked_id = $1 AND b.blocker_id = o.user_id))`,
    [userId])
  return rows.map(r => r.user_id)
}
