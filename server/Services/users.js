// Discovery, profile and blocking. Email addresses are never exposed to other users.
import { query } from "../models/index.js"
import { CLOUD_NAME } from "../exports.js"
import { AppError } from "../utils/errors.js"
import { limit, badInput, isId } from "./access.js"

// escape LIKE wildcards so user input is matched literally
const likeEscape = s => s.replace(/[\\%_]/g, m => "\\" + m)

const notBlocked = `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = u._id)
                                                  OR (b.blocked_id = $1 AND b.blocker_id = u._id))`

export async function searchUsers(userId, value) {
  limit(`search:${userId}`, 120, 60_000)
  const term = (value ?? "").trim()
  if (!term || term.length > 50 || term.includes("\0")) return []
  const { rows } = await query(
    `SELECT u._id, u.name, u.image, c._id AS conversation_id,
            CASE WHEN c._id IS NULL THEN 'user' ELSE 'conversation' END AS type
     FROM users u
     LEFT JOIN conversations c ON c.direct_key =
       CASE WHEN u._id COLLATE "C" < $1 THEN u._id || ':' || $1 ELSE $1 || ':' || u._id END
     WHERE u._id <> $1 AND u.name ILIKE $2 AND ${notBlocked}
     ORDER BY u.name LIMIT 30`,
    [userId, `%${likeEscape(term)}%`])
  return rows
}

export async function getMe(userId) {
  const { rows: [user] } = await query("SELECT _id, name, image, show_presence FROM users WHERE _id = $1", [userId])
  return user
}

export async function updateProfile(userId, { name, image }) {
  limit(`write:${userId}`, 60, 60_000)
  if (name != null) {
    name = name.trim()
    if (!name || name.length > 50 || name.includes("\0")) throw badInput("name must be 1-50 characters")
  }
  // only images from our own Cloudinary account, so a profile cannot point viewers at a tracking URL
  if (image != null && (image.length > 500 || !image.startsWith(`https://res.cloudinary.com/${CLOUD_NAME}/`))) {
    throw badInput("image must be an uploaded image URL")
  }
  await query(
    'UPDATE users SET name = coalesce($2, name), image = coalesce($3, image), "updatedAt" = now() WHERE _id = $1',
    [userId, name ?? null, image ?? null])
}

export async function blockUser(userId, targetId) {
  limit(`write:${userId}`, 60, 60_000)
  if (!isId(targetId) || targetId === userId) throw badInput("choose another user")
  const { rowCount } = await query("SELECT 1 FROM users WHERE _id = $1", [targetId])
  if (!rowCount) throw new AppError("NOT_FOUND", "user not found")
  await query("INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, targetId])
}

export async function unblockUser(userId, targetId) {
  limit(`write:${userId}`, 60, 60_000)
  if (!isId(targetId)) throw badInput("choose another user")
  await query("DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2", [userId, targetId])
}

export async function blockedUsers(userId) {
  const { rows } = await query(
    "SELECT u._id, u.name, u.image FROM blocks b JOIN users u ON u._id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY u.name",
    [userId])
  return rows
}
