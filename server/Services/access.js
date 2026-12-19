// Authorization checks shared by every chat operation. Identity always comes from the session.
import { query } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { rateLimit } from "../utils/rateLimit.js"

export function limit(key, max, windowMs) {
  if (!rateLimit(key, max, windowMs)) throw new AppError("RATE_LIMITED", "too many requests, slow down")
}

export const badInput = message => new AppError("BAD_USER_INPUT", message)
export const isId = value => typeof value === "string" && value.length > 0 && value.length <= 64 && !value.includes("\0")

// Same error for "does not exist" and "not yours", so ids cannot be probed.
export async function membership(userId, conversationId, run = query) {
  if (isId(conversationId)) {
    const { rows: [row] } = await run(
      `SELECT c._id, c.type, c.name, m.role FROM conversations c
       JOIN conversation_members m ON m.conversation_id = c._id AND m.user_id = $2
       WHERE c._id = $1`,
      [conversationId, userId])
    if (row) return row
  }
  throw new AppError("NOT_FOUND", "conversation not found")
}

export async function memberIds(conversationId, run = query) {
  const { rows } = await run("SELECT user_id FROM conversation_members WHERE conversation_id = $1", [conversationId])
  return rows.map(r => r.user_id)
}

export async function blockedEitherWay(userId, otherIds, run = query) {
  const { rowCount } = await run(
    `SELECT 1 FROM blocks
     WHERE (blocker_id = $1 AND blocked_id = ANY($2::text[]))
        OR (blocked_id = $1 AND blocker_id = ANY($2::text[])) LIMIT 1`,
    [userId, otherIds])
  return rowCount > 0
}

export async function assertNotBlocked(userId, otherIds, run = query) {
  if (await blockedEitherWay(userId, otherIds, run)) throw new AppError("FORBIDDEN", "you cannot contact this user")
}
