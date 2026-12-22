// Per-member conversation state and privacy.
// Every change emits "conversation-updated" {conversation_id} to the acting user only.
import { query, transaction, redis } from "../models/index.js"
import { toUsers } from "../utils/realtime.js"
import { limit, badInput, membership } from "./access.js"
import { presenceAudience } from "./chat.js"

const MAX_PINNED = 5

async function change(userId, conversationId, set, params = []) {
  limit(`write:${userId}`, 60, 60_000)
  await membership(userId, conversationId)
  await query(`UPDATE conversation_members SET ${set} WHERE conversation_id = $1 AND user_id = $2`, [conversationId, userId, ...params])
  toUsers([userId], "conversation-updated", { conversation_id: conversationId })
}

export async function setPinned(userId, conversationId, pinned) {
  if (!pinned) return change(userId, conversationId, "pinned_at = NULL")
  limit(`write:${userId}`, 60, 60_000)
  await membership(userId, conversationId)
  await transaction(async run => {
    // the user row is the lock: two concurrent pins cannot both slip under the limit
    await run("SELECT 1 FROM users WHERE _id = $1 FOR UPDATE", [userId])
    const { rows: [{ n }] } = await run(
      "SELECT count(*)::int AS n FROM conversation_members WHERE user_id = $1 AND pinned_at IS NOT NULL AND conversation_id <> $2",
      [userId, conversationId])
    if (n >= MAX_PINNED) throw badInput(`pin limit reached: at most ${MAX_PINNED} pinned chats`)
    await run("UPDATE conversation_members SET pinned_at = coalesce(pinned_at, now()) WHERE conversation_id = $1 AND user_id = $2", [conversationId, userId])
  })
  toUsers([userId], "conversation-updated", { conversation_id: conversationId })
}

export const setArchived = (userId, conversationId, archived) => change(userId, conversationId, "archived = $3", [!!archived])
export const setMuted = (userId, conversationId, muted) => change(userId, conversationId, "muted = $3", [!!muted])
export const setMarkedUnread = (userId, conversationId, unread) => change(userId, conversationId, "marked_unread = $3", [!!unread])

// "Delete chat" for this member only: history is cleared for them, a new message brings the chat back.
export const deleteConversationForMe = (userId, conversationId) => change(userId, conversationId,
  `cleared_seq = m.mx,
   hidden = true, pinned_at = NULL, archived = false, marked_unread = false
   FROM (SELECT coalesce(max(seq), 0) AS mx FROM messages WHERE conversation_id = $1) m`)

// Persists users.show_presence. When false: no "online"/"offline" events about this user, and IsOnline is false for everyone else.
export async function setPresencePrivacy(userId, show) {
  limit(`write:${userId}`, 60, 60_000)
  show = !!show
  // switching off: the audience must be read before the flag hides it
  const before = show ? [] : await presenceAudience(userId)
  await query('UPDATE users SET show_presence = $2, "updatedAt" = now() WHERE _id = $1', [userId, show])
  const online = await redis.hGet("onlineUsers", userId).then(n => Number(n) > 0, () => false)
  // those who currently see this user online learn the change now instead of at the next reload
  if (online) toUsers(show ? await presenceAudience(userId) : before, show ? "online" : "offline", userId)
}
