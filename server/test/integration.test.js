import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import * as h from "./helpers.js"

before(h.start)
after(h.stop)

const { query } = h
const one = async (sql, params) => (await query(sql, params)).rows[0]
const gqlData = async (user, text, variables) => {
  const res = await h.gql(user, text, variables)
  assert.equal(res.errors, undefined, JSON.stringify(res.errors))
  return res.data
}
const gqlError = async (user, text, variables) => {
  const res = await h.gql(user, text, variables)
  assert.ok(res.errors?.length, "expected a GraphQL error")
  return res.errors[0]
}
// Sends sequentially, resetting the per-user send limit (30 per 10 s) every 20 messages.
async function sendMany(user, count, build) {
  const out = []
  for (let i = 0; i < count; i++) {
    if (i % 20 === 19) h.resetRateLimits()
    out.push(await h.send(user, build(i)))
  }
  return out
}

const MESSAGES = "query($c:ID!,$l:Int,$o:Int,$a:ID){ messages(conversation_id:$c,limit:$l,offset:$o,after_id:$a){ _id text_content receipt Status createdAt } }"
const history = async (user, conversation_id, vars = {}) => (await gqlData(user, MESSAGES, { c: conversation_id, ...vars })).messages
const CONVERSATIONS = "{ conversations { _id name type unread_count members_count my_role last_message { _id text_content receipt } } }"
const CREATE_GROUP = "mutation($m:[ID!]!,$n:String){ create_group(members:$m,name:$n){ _id name type members_count my_role } }"
const DELETE_MESSAGE = "mutation($id:ID!){ delete_message(message_id:$id) }"
const roleOf = async (conversation_id, user) => (await one("SELECT role FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [conversation_id, user._id]))?.role ?? null
const group = async (admin, members, name = "Team") => (await gqlData(admin, CREATE_GROUP, { m: members.map(u => u._id), n: name })).create_group
const cloudPng = () => ({ buffer: h.PNG, filename: "a.png", mimetype: "image/png" })

// ---------------------------------------------------------------- account lifecycle

test("signup stores a lowercase email and a hashed password", async () => {
  h.resetRateLimits()
  const email = `Mixed.${Date.now()}@Example.test`
  const res = await h.post("/auth/signup", { name: "  Dana  ", email, password: "password-123" })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { name: "Dana", email: email.toLowerCase(), image: null })
  const row = await one("SELECT name, password FROM users WHERE email = $1", [email.toLowerCase()])
  assert.equal(row.name, "Dana")
  assert.notEqual(row.password, "password-123")
  assert.match(row.password, /^\$2[aby]\$/)
})

test("a duplicate email is refused in any letter case", async () => {
  h.resetRateLimits()
  const email = `dup${Date.now()}@example.test`
  assert.equal((await h.post("/auth/signup", { name: "A", email, password: "password-123" })).status, 200)
  h.resetRateLimits()
  const again = await h.post("/auth/signup", { name: "B", email: email.toUpperCase(), password: "password-123" })
  assert.equal(again.status, 400)
  assert.equal(again.body.message, "email is already exist")
  assert.equal((await one("SELECT count(*)::int AS n FROM users WHERE lower(email) = $1", [email])).n, 1)
})

test("login sets a cookie, /auth/me reads it, logout revokes it", async () => {
  const user = await h.createUser("Lia")
  h.resetRateLimits()
  const login = await h.post("/auth/login", { email: user.email.toUpperCase(), password: user.password })
  assert.equal(login.status, 200)
  assert.equal(login.body._id, user._id)
  assert.match(login.setCookie, /HttpOnly/i)

  const cookie = `access-token=${decodeURIComponent(login.setCookie.match(/access-token=([^;]+)/)[1])}`
  const me = await fetch(h.url("/auth/me"), { headers: { cookie } })
  assert.equal(me.status, 200)
  const meBody = await me.json()
  assert.equal(meBody.email, user.email)
  assert.equal(meBody.password, undefined)

  const sessionsBefore = (await one("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [user._id])).n
  const out = await fetch(h.url("/auth/logout"), { method: "DELETE", headers: { cookie } })
  assert.equal(out.status, 200)
  assert.equal((await fetch(h.url("/auth/me"), { headers: { cookie } })).status, 401)
  assert.equal((await one("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [user._id])).n, sessionsBefore - 1)
  assert.equal((await h.gql({ cookie }, "{ me { _id } }")).errors[0].extensions.code, "UNAUTHENTICATED")
})

test("a wrong password is refused with the generic message", async () => {
  const user = await h.createUser("Wrong")
  h.resetRateLimits()
  const res = await h.post("/auth/login", { email: user.email, password: "not-the-password" })
  assert.equal(res.status, 401)
  assert.equal(res.body.message, "invalid email or password")
  assert.equal(res.setCookie, null)
})

test("edite_user changes the name in the database and rejects foreign image urls", async () => {
  const user = await h.createUser("Old Name")
  const renamed = await gqlData(user, 'mutation($n:String){ edite_user(name:$n) }', { n: "  New Name  " })
  assert.equal(renamed.edite_user, "updated")
  assert.equal((await one("SELECT name FROM users WHERE _id = $1", [user._id])).name, "New Name")
  assert.equal((await gqlData(user, "{ me { name } }")).me.name, "New Name")

  const setImage = "mutation($i:String){ edite_user(image:$i) }"
  const evil = await gqlError(user, setImage, { i: "https://evil.example/t.png" })
  assert.equal(evil.message, "image must be an uploaded image URL")
  const otherAccount = await gqlError(user, setImage, { i: "https://res.cloudinary.com/otheraccount/x.png" })
  assert.equal(otherAccount.message, "image must be an uploaded image URL")
  assert.equal((await one("SELECT image FROM users WHERE _id = $1", [user._id])).image, null)

  const ours = "https://res.cloudinary.com/testcloud/messenger/ok.png"
  assert.equal((await gqlData(user, setImage, { i: ours })).edite_user, "updated")
  assert.equal((await one("SELECT image FROM users WHERE _id = $1", [user._id])).image, ours)
})

// ---------------------------------------------------------------- direct conversations

test("the first direct message creates one conversation, reused from either side", async () => {
  const a = await h.createUser("Ann"), b = await h.createUser("Ben")
  const first = await h.send(a, { Receiver_id: b._id, text_content: "hello" })
  const second = await h.send(b, { Receiver_id: a._id, text_content: "back" })
  const third = await h.send(a, { Receiver_id: b._id, text_content: "again" })
  assert.equal(second.conversation_id, first.conversation_id)
  assert.equal(third.conversation_id, first.conversation_id)

  const conv = await one("SELECT type, direct_key FROM conversations WHERE _id = $1", [first.conversation_id])
  assert.equal(conv.type, "conversation")
  assert.equal(conv.direct_key, [a._id, b._id].sort().join(":"))
  const members = (await query("SELECT user_id FROM conversation_members WHERE conversation_id = $1", [first.conversation_id])).rows
  assert.deepEqual(members.map(r => r.user_id).sort(), [a._id, b._id].sort())
  const stored = (await query("SELECT text_content FROM messages WHERE conversation_id = $1 ORDER BY seq", [first.conversation_id])).rows
  assert.deepEqual(stored.map(r => r.text_content), ["hello", "back", "again"])
})

test("ten concurrent first messages from both sides create exactly one conversation", async () => {
  const a = await h.createUser("Racer"), b = await h.createUser("Rival")
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => {
    const [sender, receiver] = i % 2 ? [b, a] : [a, b]
    return h.gql(sender, h.SEND, { message: { Receiver_id: receiver._id, text_content: `race ${i}` } })
  }))
  assert.deepEqual(results.flatMap(r => r.errors ?? []), [])
  const ids = new Set(results.map(r => r.data.add_message.conversation_id))
  assert.equal(ids.size, 1)
  const key = [a._id, b._id].sort().join(":")
  assert.equal((await one("SELECT count(*)::int AS n FROM conversations WHERE direct_key = $1", [key])).n, 1)
  assert.equal((await one("SELECT count(*)::int AS n FROM conversations WHERE direct_key IS NOT NULL AND _id = $1", [[...ids][0]])).n, 1)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1", [[...ids][0]])).n, 10)
})

test("a user cannot message themselves or a user that does not exist", async () => {
  const a = await h.createUser("Solo")
  const self = await gqlError(a, h.SEND, { message: { Receiver_id: a._id, text_content: "me" } })
  assert.equal(self.extensions.code, "BAD_USER_INPUT")
  const ghost = await gqlError(a, h.SEND, { message: { Receiver_id: randomUUID(), text_content: "hi" } })
  assert.equal(ghost.extensions.code, "NOT_FOUND")
  assert.equal(ghost.message, "user not found")
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)
  assert.equal((await one("SELECT count(*)::int AS n FROM conversations WHERE direct_key LIKE $1", [`%${a._id}%`])).n, 0)
})

test("a blocked user cannot be messaged in either direction", async () => {
  const a = await h.createUser("Blocker"), b = await h.createUser("Blocked")
  assert.equal((await gqlData(a, "mutation($u:ID!){ block_user(user_id:$u) }", { u: b._id })).block_user, "blocked")
  const res = await gqlError(b, h.SEND, { message: { Receiver_id: a._id, text_content: "hello" } })
  assert.equal(res.extensions.code, "FORBIDDEN")
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [b._id])).n, 0)
})

// ---------------------------------------------------------------- idempotency

test("the same client_message_id is stored once, sequentially and under five concurrent retries", async () => {
  const a = await h.createUser("Idem"), b = await h.createUser("Target")
  const clientId = randomUUID()
  const first = await h.send(a, { Receiver_id: b._id, text_content: "once", client_message_id: clientId })
  const second = await h.send(a, { Receiver_id: b._id, text_content: "once", client_message_id: clientId })
  assert.equal(second._id, first._id)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1 AND client_id = $2", [a._id, clientId])).n, 1)

  const retryId = randomUUID()
  const retries = await Promise.all(Array.from({ length: 5 }, () => h.send(a, { Receiver_id: b._id, text_content: "retry", client_message_id: retryId })))
  assert.equal(new Set(retries.map(m => m._id)).size, 1)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1 AND client_id = $2", [a._id, retryId])).n, 1)
  assert.equal((await one("SELECT text_content FROM messages WHERE _id = $1", [retries[0]._id])).text_content, "retry")
})

// ---------------------------------------------------------------- validation

test("empty, whitespace-only, too long and NUL-containing messages are refused and not stored", async () => {
  const a = await h.createUser("Val"), b = await h.createUser("Vee")
  const refused = [
    ["", "message is empty"],
    ["   \n\t  ", "message is empty"],
    ["x".repeat(5001), "message is longer than 5000 characters"],
    ["bad\u0000byte", "message contains invalid characters"]
  ]
  for (const [text_content, message] of refused) {
    const err = await gqlError(a, h.SEND, { message: { Receiver_id: b._id, text_content } })
    assert.equal(err.message, message)
    assert.equal(err.extensions.code, "BAD_USER_INPUT")
  }
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)

  // the boundary is allowed
  const exact = await h.send(a, { Receiver_id: b._id, text_content: "x".repeat(5000) })
  assert.equal((await one("SELECT length(text_content) AS n FROM messages WHERE _id = $1", [exact._id])).n, 5000)
})

// ---------------------------------------------------------------- history

test("history pages: newest first ascending, offset walks back, after_id returns only newer, limit capped", async () => {
  const a = await h.createUser("Hist"), b = await h.createUser("Reader")
  const sent = await sendMany(a, 45, i => ({ Receiver_id: b._id, text_content: `m${i + 1}` }))
  const cid = sent[0].conversation_id

  const newest = await history(b, cid, { l: 30 })
  assert.equal(newest.length, 30)
  assert.deepEqual(newest.map(m => m.text_content), Array.from({ length: 30 }, (_, i) => `m${i + 16}`))
  assert.equal(newest.at(-1).text_content, "m45")
  const times = newest.map(m => Date.parse(m.createdAt))
  assert.deepEqual(times, [...times].sort((x, y) => x - y))

  const older = await history(b, cid, { l: 30, o: 30 })
  assert.deepEqual(older.map(m => m.text_content), Array.from({ length: 15 }, (_, i) => `m${i + 1}`))

  const newer = await history(b, cid, { a: sent[39]._id })
  assert.deepEqual(newer.map(m => m.text_content), ["m41", "m42", "m43", "m44", "m45"])

  const harmless = await history(b, cid, { l: 3, o: -5 })
  assert.deepEqual(harmless.map(m => m.text_content), ["m43", "m44", "m45"])

  // more than 100 messages: a request for 1000 gets at most 100, still the newest
  await query(
    "INSERT INTO messages (sender_id, conversation_id, text_content, type) SELECT $1, $2, 'bulk-' || g, 'text' FROM generate_series(1, 60) g",
    [a._id, cid])
  const capped = await history(b, cid, { l: 1000 })
  assert.equal(capped.length, 100)
  assert.equal(capped.at(-1).text_content, "bulk-60")
})

// ---------------------------------------------------------------- conversations list and receipts

test("conversations are ordered by activity, show previews and unread counts; mark_read clears them", async () => {
  const a = await h.createUser("Ada"), b = await h.createUser("Bo"), c = await h.createUser("Cy")
  const ab = (await h.send(b, { Receiver_id: a._id, text_content: "from bo" })).conversation_id
  await h.send(c, { Receiver_id: a._id, text_content: "from cy" })

  let list = (await gqlData(a, CONVERSATIONS)).conversations
  assert.equal(list[0].name, "Cy")
  assert.equal(list[0].last_message.text_content, "from cy")
  assert.equal(list[1].name, "Bo")
  assert.equal(list[1].unread_count, 1)

  await h.send(a, { Receiver_id: b._id, text_content: "reply" })
  list = (await gqlData(a, CONVERSATIONS)).conversations
  assert.equal(list[0].name, "Bo")
  assert.equal(list[0].last_message.text_content, "reply")

  await h.send(b, { Receiver_id: a._id, text_content: "second from bo" })
  const aSees = (await gqlData(a, CONVERSATIONS)).conversations.find(x => x._id === ab)
  assert.equal(aSees.unread_count, 2)

  const bBefore = (await gqlData(b, CONVERSATIONS)).conversations.find(x => x._id === ab)
  assert.equal(bBefore.unread_count, 1)
  assert.equal((await gqlData(b, "mutation($c:ID!){ mark_read(conversation_id:$c) }", { c: ab })).mark_read, "read")
  const bAfter = (await gqlData(b, CONVERSATIONS)).conversations.find(x => x._id === ab)
  assert.equal(bAfter.unread_count, 0)
  assert.equal((await one("SELECT last_read_seq > 0 AS ok FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [ab, b._id])).ok, true)
})

test("a receipt goes sent, delivered, read, and watermarks never go backwards", async () => {
  const a = await h.createUser("Sender"), b = await h.createUser("Recipient")
  const m1 = await h.send(a, { Receiver_id: b._id, text_content: "one" })
  const m2 = await h.send(a, { Receiver_id: b._id, text_content: "two" })
  const cid = m1.conversation_id
  const receiptOf = async id => (await history(a, cid)).find(m => m._id === id).receipt

  assert.equal(await receiptOf(m1._id), "sent")
  assert.equal(await receiptOf(m2._id), "sent")

  await history(b, cid)
  assert.equal(await receiptOf(m1._id), "delivered")
  assert.equal(await receiptOf(m2._id), "delivered")

  await gqlData(b, "mutation($c:ID!,$m:ID){ mark_read(conversation_id:$c,message_id:$m) }", { c: cid, m: m1._id })
  assert.equal(await receiptOf(m1._id), "read")
  assert.equal(await receiptOf(m2._id), "delivered")

  await gqlData(b, "mutation($c:ID!){ mark_read(conversation_id:$c) }", { c: cid })
  assert.equal(await receiptOf(m2._id), "read")

  // an older read must not move the watermark back
  await gqlData(b, "mutation($c:ID!,$m:ID){ mark_read(conversation_id:$c,message_id:$m) }", { c: cid, m: m1._id })
  assert.equal(await receiptOf(m2._id), "read")
  const seq2 = (await one("SELECT seq FROM messages WHERE _id = $1", [m2._id])).seq
  const mark = await one("SELECT last_read_seq, last_delivered_seq FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [cid, b._id])
  assert.equal(Number(mark.last_read_seq), Number(seq2))
  assert.equal(Number(mark.last_delivered_seq), Number(seq2))
})

// ---------------------------------------------------------------- deletion

test("delete_message is sender-only and wipes the text for everyone in the database", async () => {
  const a = await h.createUser("Unsender"), b = await h.createUser("Witness")
  const m = await h.send(a, { Receiver_id: b._id, text_content: "secret" })

  const denied = await gqlError(b, DELETE_MESSAGE, { id: m._id })
  assert.equal(denied.extensions.code, "FORBIDDEN")
  assert.equal((await one("SELECT text_content FROM messages WHERE _id = $1", [m._id])).text_content, "secret")

  assert.equal((await gqlData(a, DELETE_MESSAGE, { id: m._id })).delete_message, "deleted")
  const row = await one("SELECT text_content, media, deleted_at FROM messages WHERE _id = $1", [m._id])
  assert.equal(row.text_content, null)
  assert.deepEqual(row.media, [])
  assert.notEqual(row.deleted_at, null)

  const seen = (await history(b, m.conversation_id)).find(x => x._id === m._id)
  assert.equal(seen.text_content, null)
  assert.equal(seen.Status, "deleted")
})

test("hide_message hides the message only for the caller", async () => {
  const a = await h.createUser("Hider"), b = await h.createUser("Hidden")
  const m = await h.send(a, { Receiver_id: b._id, text_content: "visible to alice" })
  assert.equal((await gqlData(b, "mutation($id:ID!){ hide_message(message_id:$id) }", { id: m._id })).hide_message, "hidden")

  assert.equal((await history(b, m.conversation_id)).find(x => x._id === m._id).text_content, null)
  assert.equal((await history(a, m.conversation_id)).find(x => x._id === m._id).text_content, "visible to alice")

  const row = await one("SELECT deleted_at, deletes FROM messages WHERE _id = $1", [m._id])
  assert.equal(row.deleted_at, null)
  assert.deepEqual(row.deletes, [b._id])
})

// ---------------------------------------------------------------- groups

test("create_group makes the creator admin and reports members", async () => {
  const a = await h.createUser("Gina"), b = await h.createUser("Gil"), c = await h.createUser("Gus")
  const g = await group(a, [b, c], "Project")
  assert.equal(g.name, "Project")
  assert.equal(g.type, "group")
  assert.equal(g.members_count, 3)
  assert.equal(g.my_role, "admin")
  assert.equal(await roleOf(g._id, a), "admin")
  assert.equal(await roleOf(g._id, b), "member")
  assert.equal(await roleOf(g._id, c), "member")
  const asMember = (await gqlData(b, "{ conversation(conversation_id:\"" + g._id + "\"){ my_role members_count } }")).conversation
  assert.equal(asMember.my_role, "member")
  assert.equal(asMember.members_count, 3)
})

test("add_members gives newcomers the history already read, and new messages unread", async () => {
  const a = await h.createUser("Host"), b = await h.createUser("Early"), c = await h.createUser("Late")
  const g = await group(a, [b], "Club")
  await groupSendMany(a, g._id, 3, "old")

  const after = (await gqlData(a, "mutation($c:ID!,$m:[ID!]!){ add_members(conversation_id:$c,members:$m){ members_count } }", { c: g._id, m: [c._id] })).add_members
  assert.equal(after.members_count, 3)

  const visible = await history(c, g._id)
  assert.deepEqual(visible.map(m => m.text_content), ["old1", "old2", "old3"])
  const newcomer = (await gqlData(c, CONVERSATIONS)).conversations.find(x => x._id === g._id)
  assert.equal(newcomer.unread_count, 0)

  await h.send(a, { conversation_id: g._id, text_content: "new" })
  assert.equal((await gqlData(c, CONVERSATIONS)).conversations.find(x => x._id === g._id).unread_count, 1)
})

async function groupSendMany(user, conversation_id, count, prefix) {
  for (let i = 1; i <= count; i++) await h.send(user, { conversation_id, text_content: `${prefix}${i}` })
}

test("a removed member can neither read nor send", async () => {
  const a = await h.createUser("Remover"), b = await h.createUser("Stays"), c = await h.createUser("Removed")
  const g = await group(a, [b, c], "Crew")
  await h.send(a, { conversation_id: g._id, text_content: "before" })

  assert.equal((await gqlData(a, "mutation($c:ID!,$u:ID!){ remove_member(conversation_id:$c,user_id:$u) }", { c: g._id, u: c._id })).remove_member, "removed")
  assert.equal(await roleOf(g._id, c), null)

  assert.equal((await gqlError(c, MESSAGES, { c: g._id })).extensions.code, "NOT_FOUND")
  assert.equal((await gqlError(c, h.SEND, { message: { conversation_id: g._id, text_content: "sneak" } })).extensions.code, "NOT_FOUND")
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [c._id])).n, 0)
  assert.equal((await gqlData(c, CONVERSATIONS)).conversations.some(x => x._id === g._id), false)
  assert.equal((await history(b, g._id)).at(-1).text_content, "before")
})

test("non-admins cannot add, remove, rename, promote or delete; nothing changes", async () => {
  const a = await h.createUser("Boss"), b = await h.createUser("Clerk"), c = await h.createUser("Peer"), d = await h.createUser("Outsider")
  const g = await group(a, [b, c], "Locked")
  const denied = async (text, vars) => (await gqlError(b, text, vars)).extensions.code
  assert.equal(await denied("mutation($c:ID!,$m:[ID!]!){ add_members(conversation_id:$c,members:$m){ _id } }", { c: g._id, m: [d._id] }), "FORBIDDEN")
  assert.equal(await denied("mutation($c:ID!,$u:ID!){ remove_member(conversation_id:$c,user_id:$u) }", { c: g._id, u: c._id }), "FORBIDDEN")
  assert.equal(await denied("mutation($c:ID!,$n:String!){ rename_group(conversation_id:$c,name:$n){ _id } }", { c: g._id, n: "Hijacked" }), "FORBIDDEN")
  assert.equal(await denied("mutation($c:ID!,$u:ID!,$a:Boolean!){ set_admin(conversation_id:$c,user_id:$u,admin:$a) }", { c: g._id, u: b._id, a: true }), "FORBIDDEN")
  assert.equal(await denied("mutation($c:ID!){ delete_group(conversation_id:$c) }", { c: g._id }), "FORBIDDEN")

  const row = await one("SELECT name FROM conversations WHERE _id = $1", [g._id])
  assert.equal(row.name, "Locked")
  assert.equal(await roleOf(g._id, b), "member")
  assert.equal(await roleOf(g._id, d), null)
  assert.equal((await one("SELECT count(*)::int AS n FROM conversation_members WHERE conversation_id = $1", [g._id])).n, 3)
})

test("set_admin promotes and demotes, and the last admin cannot be demoted", async () => {
  const a = await h.createUser("First"), b = await h.createUser("Second")
  const g = await group(a, [b], "Admins")
  const SET = "mutation($c:ID!,$u:ID!,$a:Boolean!){ set_admin(conversation_id:$c,user_id:$u,admin:$a) }"

  assert.equal((await gqlData(a, SET, { c: g._id, u: b._id, a: true })).set_admin, "updated")
  assert.equal(await roleOf(g._id, b), "admin")
  assert.equal((await gqlData(b, SET, { c: g._id, u: a._id, a: false })).set_admin, "updated")
  assert.equal(await roleOf(g._id, a), "member")

  const last = await gqlError(b, SET, { c: g._id, u: b._id, a: false })
  assert.equal(last.message, "a group needs at least one admin")
  assert.equal(last.extensions.code, "BAD_USER_INPUT")
  assert.equal(await roleOf(g._id, b), "admin")
})

test("leave_group promotes the earliest remaining member when the last admin leaves", async () => {
  const a = await h.createUser("Leaving"), b = await h.createUser("Earliest"), c = await h.createUser("Later")
  const g = await group(a, [b], "Handover")
  await gqlData(a, "mutation($c:ID!,$m:[ID!]!){ add_members(conversation_id:$c,members:$m){ _id } }", { c: g._id, m: [c._id] })

  assert.equal((await gqlData(a, "mutation($c:ID!){ leave_group(conversation_id:$c) }", { c: g._id })).leave_group, "left")
  assert.equal(await roleOf(g._id, a), null)
  assert.equal(await roleOf(g._id, b), "admin")
  assert.equal(await roleOf(g._id, c), "member")
})

test("the last member to leave deletes the conversation and its messages", async () => {
  const a = await h.createUser("Closer"), b = await h.createUser("Closing")
  const g = await group(a, [b], "Ephemeral")
  await h.send(a, { conversation_id: g._id, text_content: "gone soon" })
  await gqlData(a, "mutation($c:ID!){ leave_group(conversation_id:$c) }", { c: g._id })
  await gqlData(b, "mutation($c:ID!){ leave_group(conversation_id:$c) }", { c: g._id })

  assert.equal((await one("SELECT count(*)::int AS n FROM conversations WHERE _id = $1", [g._id])).n, 0)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1", [g._id])).n, 0)
})

test("delete_group removes the conversation for every member", async () => {
  const a = await h.createUser("Owner"), b = await h.createUser("Member")
  const g = await group(a, [b], "Doomed")
  await h.send(b, { conversation_id: g._id, text_content: "last words" })
  assert.equal((await gqlData(a, "mutation($c:ID!){ delete_group(conversation_id:$c) }", { c: g._id })).delete_group, "deleted")

  assert.equal((await one("SELECT count(*)::int AS n FROM conversations WHERE _id = $1", [g._id])).n, 0)
  assert.equal((await gqlData(b, CONVERSATIONS)).conversations.some(x => x._id === g._id), false)
  assert.equal((await gqlError(b, MESSAGES, { c: g._id })).extensions.code, "NOT_FOUND")
})

// ---------------------------------------------------------------- attachments

test("a png upload is stored with its media and the cloud asset", async () => {
  const a = await h.createUser("Picture"), b = await h.createUser("Viewer")
  const before = h.cloud.uploaded.length
  const res = await h.sendFiles(a, { Receiver_id: b._id }, [cloudPng()])
  assert.equal(res.errors, undefined, JSON.stringify(res.errors))
  const msg = res.data.add_message
  assert.equal(msg.type, "image")
  assert.equal(msg.media.length, 1)
  assert.match(msg.media[0].url, /^https:\/\/res\.cloudinary\.com\/testcloud\//)
  assert.equal(h.cloud.uploaded.length, before + 1)

  const row = await one("SELECT type, media FROM messages WHERE _id = $1", [msg._id])
  assert.equal(row.type, "image")
  assert.equal(row.media[0].public_id, h.cloud.uploaded.at(-1))
  assert.equal(row.media[0].type, "image")
})

// Rejected uploads may fail as a GraphQL error, an HTTP error, or a dropped connection; all count.
async function attempt(user, message, files) {
  try {
    const res = await h.sendFiles(user, message, files)
    return { rejected: res.status >= 400 || (res.errors?.length ?? 0) > 0, res }
  } catch {
    return { rejected: true }
  }
}

test("html disguised as image/png is refused and nothing is stored", async () => {
  const a = await h.createUser("Faker"), b = await h.createUser("Target2")
  const before = h.cloud.uploaded.length
  const fake = { buffer: Buffer.from("<html><script>alert(1)</script></html>"), filename: "x.png", mimetype: "image/png" }
  const { rejected, res } = await attempt(a, { Receiver_id: b._id }, [fake])
  assert.equal(rejected, true)
  assert.equal(res.errors?.[0]?.message, "unsupported file type")
  assert.equal(h.cloud.uploaded.length, before)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)
})

test("a file over 10 MB is refused and nothing is stored", async () => {
  const a = await h.createUser("Heavy"), b = await h.createUser("Light")
  const before = h.cloud.uploaded.length
  const big = { buffer: Buffer.concat([h.PNG, Buffer.alloc(10 * 1024 * 1024)]), filename: "big.png", mimetype: "image/png" }
  const { rejected } = await attempt(a, { Receiver_id: b._id }, [big])
  assert.equal(rejected, true)
  assert.equal(h.cloud.uploaded.length, before)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)
})

test("eleven files in one message are refused and nothing is stored", async () => {
  const a = await h.createUser("Crowd"), b = await h.createUser("Quiet")
  const before = h.cloud.uploaded.length
  const { rejected } = await attempt(a, { Receiver_id: b._id }, Array.from({ length: 11 }, () => cloudPng()))
  assert.equal(rejected, true)
  assert.equal(h.cloud.uploaded.length, before)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)
})

test("deleting an attachment message destroys its cloud asset", async () => {
  const a = await h.createUser("Cleaner"), b = await h.createUser("Keeper")
  const res = await h.sendFiles(a, { Receiver_id: b._id }, [cloudPng()])
  const publicId = h.cloud.uploaded.at(-1)
  assert.equal(res.errors, undefined)
  assert.equal(h.cloud.destroyed.includes(publicId), false)

  assert.equal((await gqlData(a, DELETE_MESSAGE, { id: res.data.add_message._id })).delete_message, "deleted")
  assert.equal(h.cloud.destroyed.includes(publicId), true)
  assert.deepEqual((await one("SELECT media FROM messages WHERE _id = $1", [res.data.add_message._id])).media, [])
})

test("a cloud failure stores nothing", async () => {
  const a = await h.createUser("Unlucky"), b = await h.createUser("Waiting")
  const before = h.cloud.uploaded.length
  h.cloud.fail = true
  let res
  try {
    res = await h.sendFiles(a, { Receiver_id: b._id }, [cloudPng()])
  } finally {
    h.cloud.fail = false
  }
  assert.equal(res.errors?.[0]?.message, "upload failed")
  assert.equal(h.cloud.uploaded.length, before)
  assert.equal((await one("SELECT count(*)::int AS n FROM messages WHERE sender_id = $1", [a._id])).n, 0)
})

// ---------------------------------------------------------------- database constraints

test("the database itself rejects duplicate direct keys, duplicate client ids, self blocks and phantom members", async () => {
  const a = await h.createUser("Constraint"), b = await h.createUser("Partner")
  const key = [a._id, b._id].sort().join(":")
  const conv = await one("INSERT INTO conversations (type, direct_key) VALUES ('conversation', $1) RETURNING _id", [key])

  await assert.rejects(query("INSERT INTO conversations (type, direct_key) VALUES ('conversation', $1)", [key]), err => err.code === "23505")

  await query("INSERT INTO messages (sender_id, conversation_id, text_content, type, client_id) VALUES ($1, $2, 'x', 'text', 'dup-1')", [a._id, conv._id])
  await assert.rejects(
    query("INSERT INTO messages (sender_id, conversation_id, text_content, type, client_id) VALUES ($1, $2, 'y', 'text', 'dup-1')", [a._id, conv._id]),
    err => err.code === "23505")

  await assert.rejects(query("INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $1)", [a._id]), err => err.code === "23514")

  await assert.rejects(
    query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)", [conv._id, `missing-${randomUUID()}`]),
    err => err.code === "23503")
})
