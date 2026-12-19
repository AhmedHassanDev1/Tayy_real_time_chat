// Group membership. Every change locks the conversation row, so checks cannot go stale mid-change.
import { query, transaction } from "../models/index.js"
import { AppError } from "../utils/errors.js"
import { toUsers } from "../utils/realtime.js"
import { destroyAssets } from "../utils/uploads.js"
import { limit, badInput, isId, membership, memberIds, assertNotBlocked } from "./access.js"
import { getConversation } from "./chat.js"

const MAX_MEMBERS = 100

function cleanName(name, required) {
  const value = (name ?? "").trim()
  if (value.includes("\0") || value.length > 100 || (required && !value)) throw badInput("group name must be 1-100 characters")
  return value || null
}

async function invitees(userId, ids) {
  if (!Array.isArray(ids) || !ids.every(isId)) throw badInput("invalid member list")
  const unique = [...new Set(ids)].filter(id => id !== userId)
  if (!unique.length || unique.length >= MAX_MEMBERS) throw badInput(`choose between 1 and ${MAX_MEMBERS - 1} other users`)
  const { rowCount } = await query("SELECT 1 FROM users WHERE _id = ANY($1::text[])", [unique])
  if (rowCount !== unique.length) throw new AppError("NOT_FOUND", "user not found")
  await assertNotBlocked(userId, unique)
  return unique
}

const updated = (userIds, conversationId) => toUsers(userIds, "conversation-updated", { conversation_id: conversationId })

export async function createGroup(userId, memberList, name) {
  limit(`new-conversation:${userId}`, 30, 3_600_000)
  const others = await invitees(userId, memberList)
  const title = cleanName(name)
  const id = await transaction(async run => {
    const { rows: [conversation] } = await run("INSERT INTO conversations (type, name) VALUES ('group', $1) RETURNING _id", [title])
    await run(
      `INSERT INTO conversation_members (conversation_id, user_id, role)
       SELECT $1, u, CASE WHEN u = $2 THEN 'admin' ELSE 'member' END FROM unnest($3::text[]) AS u`,
      [conversation._id, userId, [userId, ...others]])
    return conversation._id
  })
  updated([userId, ...others], id)
  return getConversation(userId, id)
}

async function changeGroup(userId, conversationId, { admin }, change) {
  limit(`write:${userId}`, 60, 60_000)
  const audience = await transaction(async run => {
    await membership(userId, conversationId, run)
    await run("SELECT 1 FROM conversations WHERE _id = $1 FOR UPDATE", [conversationId])
    const conversation = await membership(userId, conversationId, run)
    if (conversation.type !== "group") throw badInput("not a group conversation")
    if (admin && conversation.role !== "admin") throw new AppError("FORBIDDEN", "only a group admin can do that")
    const before = await memberIds(conversationId, run)
    await change(run)
    return [...new Set([...before, ...await memberIds(conversationId, run)])]
  })
  updated(audience, conversationId)
}

export async function addMembers(userId, conversationId, memberList) {
  const ids = await invitees(userId, memberList)
  await changeGroup(userId, conversationId, { admin: true }, async run => {
    // new members start with earlier history already "read"
    await run(
      `INSERT INTO conversation_members (conversation_id, user_id, last_read_seq, last_delivered_seq)
       SELECT $1, u, s.seq, s.seq FROM unnest($2::text[]) AS u,
         (SELECT coalesce(max(seq), 0) AS seq FROM messages WHERE conversation_id = $1) s
       ON CONFLICT DO NOTHING`,
      [conversationId, ids])
    if ((await memberIds(conversationId, run)).length > MAX_MEMBERS) throw badInput(`a group holds at most ${MAX_MEMBERS} members`)
  })
  return getConversation(userId, conversationId)
}

async function memberRole(run, conversationId, userId) {
  const { rows: [row] } = await run("SELECT role FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [conversationId, userId])
  if (!row) throw new AppError("NOT_FOUND", "member not found")
  return row.role
}

export async function removeMember(userId, conversationId, targetId) {
  if (targetId === userId) throw badInput("use leave_group to leave")
  await changeGroup(userId, conversationId, { admin: true }, async run => {
    await memberRole(run, conversationId, targetId)
    await run("DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [conversationId, targetId])
  })
}

export async function setAdmin(userId, conversationId, targetId, admin) {
  await changeGroup(userId, conversationId, { admin: true }, async run => {
    await memberRole(run, conversationId, targetId)
    await run("UPDATE conversation_members SET role = $3 WHERE conversation_id = $1 AND user_id = $2",
      [conversationId, targetId, admin ? "admin" : "member"])
    const { rowCount } = await run("SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND role = 'admin'", [conversationId])
    if (!rowCount) throw badInput("a group needs at least one admin")
  })
}

export async function renameGroup(userId, conversationId, name) {
  const title = cleanName(name, true)
  await changeGroup(userId, conversationId, { admin: true }, run =>
    run("UPDATE conversations SET name = $2 WHERE _id = $1", [conversationId, title]))
  return getConversation(userId, conversationId)
}

async function deleteConversation(run, conversationId) {
  const { rows } = await run("SELECT media FROM messages WHERE conversation_id = $1 AND media <> '[]'::jsonb", [conversationId])
  await run("DELETE FROM conversations WHERE _id = $1", [conversationId])
  return rows.flatMap(r => r.media)
}

export async function leaveGroup(userId, conversationId) {
  let orphaned = []
  await changeGroup(userId, conversationId, { admin: false }, async run => {
    await run("DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [conversationId, userId])
    const { rows } = await run("SELECT user_id, role FROM conversation_members WHERE conversation_id = $1 ORDER BY joined_at, user_id", [conversationId])
    if (!rows.length) orphaned = await deleteConversation(run, conversationId)
    else if (!rows.some(r => r.role === "admin")) {
      await run("UPDATE conversation_members SET role = 'admin' WHERE conversation_id = $1 AND user_id = $2", [conversationId, rows[0].user_id])
    }
  })
  await destroyAssets(orphaned)
}

export async function deleteGroup(userId, conversationId) {
  let orphaned = []
  await changeGroup(userId, conversationId, { admin: true }, async run => {
    orphaned = await deleteConversation(run, conversationId)
  })
  await destroyAssets(orphaned)
}
