import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

before(h.start)
after(h.stop)

const data = async (user, text, variables) => {
  const res = await h.gql(user, text, variables)
  assert.equal(res.errors, undefined, JSON.stringify(res.errors))
  return res.data
}
const fails = async (user, text, variables, code) => {
  const res = await h.gql(user, text, variables)
  assert.ok(res.errors?.length, "expected a GraphQL error")
  if (code) assert.equal(res.errors[0].extensions.code, code)
  return res.errors[0]
}

const MSG = "_id text_content type edited forwarded Status receipt reply_to { _id sender_id sender_name text_content kind } media { url }"
const SEND = `mutation($m: add_message!) { add_message(message: $m) { ${MSG} conversation_id } }`
const EDIT = `mutation($id: ID!, $t: String!) { edit_message(message_id: $id, text_content: $t) { ${MSG} } }`
const FORWARD = `mutation($id: ID!, $c: [ID!]!) { forward_message(message_id: $id, conversation_ids: $c) { ${MSG} conversation_id } }`
const MESSAGES = `query($c: ID!) { messages(conversation_id: $c, limit: 100) { ${MSG} } }`
const LIST = "query($a: Boolean) { conversations(archived: $a) { _id pinned archived muted marked_unread unread_count IsOnline last_message { _id text_content } } }"
const SEARCH = "query($v: String!) { search_messages(value: $v) { _id text_content conversation_id } }"

const say = async (from, to, text, extra = {}) => (await data(from, SEND, { m: { Receiver_id: to._id, text_content: text, ...extra } })).add_message
const chat = async (a, b) => (await say(a, b, `hi ${Date.now()}`)).conversation_id
const row = async (a, b) => (await data(a, LIST)).conversations.find(c => c._id === b)
const state = (user, id) => h.query("SELECT * FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [id, user._id]).then(r => r.rows[0])

test("a reply carries its source; a reply across conversations is refused; deleting the source turns it into 'deleted'", async () => {
  const [a, b, c] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy")]
  const first = await say(a, b, "original")
  const reply = await say(b, a, "answer", { conversation_id: first.conversation_id, reply_to_id: first._id })
  assert.deepEqual(reply.reply_to, { _id: first._id, sender_id: a._id, sender_name: "Ann", text_content: "original", kind: "text" })
  const listed = (await data(a, MESSAGES, { c: first.conversation_id })).messages.find(m => m._id === reply._id)
  assert.equal(listed.reply_to.text_content, "original")

  const other = await say(a, c, "elsewhere")
  const bad = await fails(b, SEND, { m: { conversation_id: first.conversation_id, text_content: "x", reply_to_id: other._id } }, "BAD_USER_INPUT")
  assert.match(bad.message, /reply target/)

  await data(a, "mutation($id: ID!) { delete_message(message_id: $id) }", { id: first._id })
  const after = (await data(b, MESSAGES, { c: first.conversation_id })).messages.find(m => m._id === reply._id)
  assert.deepEqual([after.reply_to.kind, after.reply_to.text_content], ["deleted", null])
})

test("edit: sender only, text only, validated, and the other side is told", async () => {
  const [a, b, c] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy")]
  const bSocket = await h.socketFor(b)
  const sent = await say(a, b, "typo")
  const edited = (await data(a, EDIT, { id: sent._id, t: "  fixed  " })).edit_message
  assert.equal(edited.text_content, "fixed")
  assert.equal(edited.edited, true)
  const event = await h.received(bSocket, "message-updated", m => m._id === sent._id)
  assert.equal(event.text_content, "fixed")
  assert.equal(event.edited, true)
  assert.equal((await data(b, MESSAGES, { c: sent.conversation_id })).messages[0].edited, true)

  await fails(b, EDIT, { id: sent._id, t: "mine now" }, "FORBIDDEN")
  await fails(c, EDIT, { id: sent._id, t: "nosy" }, "NOT_FOUND")
  await fails(a, EDIT, { id: "missing", t: "x" }, "NOT_FOUND")
  await fails(a, EDIT, { id: sent._id, t: "   " }, "BAD_USER_INPUT")
  await fails(a, EDIT, { id: sent._id, t: "x".repeat(5001) }, "BAD_USER_INPUT")
  await fails(a, EDIT, { id: sent._id, t: "a\0b" }, "BAD_USER_INPUT")
  assert.equal((await h.query("SELECT text_content FROM messages WHERE _id = $1", [sent._id])).rows[0].text_content, "fixed")

  const media = await h.sendFiles(a, { Receiver_id: b._id }, [{ buffer: h.PNG, filename: "a.png", mimetype: "image/png" }])
  await fails(a, EDIT, { id: media.data.add_message._id, t: "caption" }, "BAD_USER_INPUT")

  await data(a, "mutation($id: ID!) { delete_message(message_id: $id) }", { id: sent._id })
  await fails(a, EDIT, { id: sent._id, t: "back" }, "NOT_FOUND")
})

test("forward copies text into up to 5 member conversations and refuses the rest", async () => {
  const [a, b, c, d] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy"), await h.createUser("Di")]
  const cSocket = await h.socketFor(c)
  const source = await say(a, b, "pass it on")
  const toC = await chat(a, c)
  const toD = await chat(a, d)
  const bToD = await chat(b, d)

  const copies = (await data(a, FORWARD, { id: source._id, c: [toC, toD, toC] })).forward_message
  assert.equal(copies.length, 2)
  for (const copy of copies) {
    assert.equal(copy.forwarded, true)
    assert.equal(copy.text_content, "pass it on")
    assert.notEqual(copy._id, source._id)
  }
  await h.received(cSocket, "message-reception", m => m.forwarded && m.conversation_id === toC)
  assert.equal((await data(a, MESSAGES, { c: source.conversation_id })).messages.find(m => m._id === source._id).forwarded, false)

  await fails(a, FORWARD, { id: source._id, c: [bToD] }, "NOT_FOUND")             // not a member of that chat
  await fails(a, FORWARD, { id: source._id, c: [] }, "BAD_USER_INPUT")
  await fails(a, FORWARD, { id: source._id, c: ["1", "2", "3", "4", "5", "6"] }, "BAD_USER_INPUT")
  await fails(c, FORWARD, { id: source._id, c: [toC] }, "NOT_FOUND")             // c cannot see the source
  const call = (await h.query(
    "INSERT INTO messages (sender_id, conversation_id, text_content, type) VALUES ($1, $2, '{}', 'call') RETURNING _id", [a._id, toC])).rows[0]
  await fails(a, FORWARD, { id: call._id, c: [toD] }, "BAD_USER_INPUT")

  await h.query("INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)", [a._id, d._id])
  await fails(a, FORWARD, { id: source._id, c: [toD] }, "FORBIDDEN")
})

test("a forwarded attachment survives deleting the original and goes with the last copy", async () => {
  const [a, b, c] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy")]
  const target = await chat(a, c)
  const sent = await h.sendFiles(a, { Receiver_id: b._id }, [{ buffer: h.PNG, filename: "a.png", mimetype: "image/png" }])
  const original = sent.data.add_message
  const [copy] = (await data(a, FORWARD, { id: original._id, c: [target] })).forward_message
  assert.equal(copy.media[0].url, original.media[0].url)
  const publicId = (await h.query("SELECT media->0->>'public_id' AS id FROM messages WHERE _id = $1", [original._id])).rows[0].id

  await data(a, "mutation($id: ID!) { delete_message(message_id: $id) }", { id: original._id })
  assert.ok(!h.cloud.destroyed.includes(publicId), "asset destroyed while a copy still uses it")
  assert.equal((await data(c, MESSAGES, { c: target })).messages.at(-1).media.length, 1)

  await data(a, "mutation($id: ID!) { delete_message(message_id: $id) }", { id: copy._id })
  assert.ok(h.cloud.destroyed.includes(publicId), "asset kept after its last message was deleted")
})

test("group deletion keeps an asset that was forwarded elsewhere", async () => {
  const [a, b, c] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy")]
  const group = (await data(a, "mutation($m:[ID!]!){ create_group(members:$m,name:\"G\"){ _id } }", { m: [b._id] })).create_group._id
  const direct = await chat(a, c)
  const sent = (await h.sendFiles(a, { conversation_id: group }, [{ buffer: h.PNG, filename: "a.png", mimetype: "image/png" }])).data.add_message
  await data(a, FORWARD, { id: sent._id, c: [direct] })
  const publicId = (await h.query("SELECT media->0->>'public_id' AS id FROM messages WHERE _id = $1", [sent._id])).rows[0].id
  await data(a, "mutation($c: ID!){ delete_group(conversation_id: $c) }", { c: group })
  assert.ok(!h.cloud.destroyed.includes(publicId))
})

test("search: own readable chats only, newest first, no deleted or cleared messages, wildcards are literal", async () => {
  const [a, b, c] = [await h.createUser("Ann"), await h.createUser("Ben"), await h.createUser("Cy")]
  const one = await say(a, b, "needle one")
  const two = await say(b, a, "Another NEEDLE two")
  await say(b, c, "needle in someone else's chat")
  const gone = await say(a, b, "needle deleted")
  await data(a, "mutation($id: ID!) { delete_message(message_id: $id) }", { id: gone._id })
  const hidden = await say(b, a, "needle hidden")
  await data(a, "mutation($id: ID!) { hide_message(message_id: $id) }", { id: hidden._id })
  await say(a, b, "100% sure")

  const found = (await data(a, SEARCH, { v: "needle" })).search_messages
  assert.deepEqual(found.map(m => m._id), [two._id, one._id])
  assert.deepEqual((await data(a, SEARCH, { v: "%" })).search_messages.map(m => m.text_content), ["100% sure"])
  assert.deepEqual((await data(a, SEARCH, { v: "   " })).search_messages, [])
  assert.deepEqual((await data(a, SEARCH, { v: "x".repeat(51) })).search_messages, [])
  assert.equal((await data(c, SEARCH, { v: "needle" })).search_messages.length, 1)

  await data(a, "mutation($c: ID!){ delete_conversation(conversation_id: $c) }", { c: one.conversation_id })
  assert.deepEqual((await data(a, SEARCH, { v: "needle" })).search_messages, [])
  assert.equal((await data(b, SEARCH, { v: "needle" })).search_messages.length, 4) // b still sees the chat with a, a hidden-for-a message, and the chat with c
})

test("pin (limit 5), archive, mute and mark-unread are per member and change the list", async () => {
  const me = await h.createUser("Me")
  const ids = []
  for (let i = 0; i < 6; i++) ids.push(await chat(me, await h.createUser(`Peer${i}`)))
  const PIN = "mutation($c: ID!, $p: Boolean!){ pin_conversation(conversation_id: $c, pinned: $p) }"
  for (const id of ids.slice(0, 5)) await data(me, PIN, { c: id, p: true })
  const limit = await fails(me, PIN, { c: ids[5], p: true }, "BAD_USER_INPUT")
  assert.match(limit.message, /pin limit/)
  await data(me, PIN, { c: ids[0], p: true })                                       // re-pinning is not a new pin
  let list = (await data(me, LIST)).conversations
  assert.deepEqual(list.slice(0, 5).map(c => c.pinned), [true, true, true, true, true])
  assert.equal(list[5].pinned, false)
  await data(me, PIN, { c: ids[0], p: false })
  await data(me, PIN, { c: ids[5], p: true })
  assert.equal((await row(me, ids[5])).pinned, true)

  await data(me, "mutation($c: ID!){ archive_conversation(conversation_id: $c, archived: true) }", { c: ids[1] })
  assert.equal(await row(me, ids[1]), undefined)
  const archived = (await data(me, LIST, { a: true })).conversations
  assert.deepEqual(archived.map(c => c._id), [ids[1]])
  assert.equal(archived[0].archived, true)
  await data(me, "mutation($c: ID!){ mute_conversation(conversation_id: $c, muted: true) }", { c: ids[2] })
  assert.equal((await row(me, ids[2])).muted, true)

  // the other member's view is untouched
  const peerId = (await h.query("SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id <> $2", [ids[2], me._id])).rows[0].user_id
  const peer = (await h.query("SELECT muted, pinned_at, archived FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [ids[2], peerId])).rows[0]
  assert.deepEqual([peer.muted, peer.pinned_at, peer.archived], [false, null, false])

  await fails(me, PIN, { c: "nope", p: true }, "NOT_FOUND")
})

test("mark_unread flags the chat and mark_read clears it, even with nothing new", async () => {
  const [a, b] = [await h.createUser("Ann"), await h.createUser("Ben")]
  const id = await chat(a, b)
  const aSocket = await h.socketFor(a)
  await data(a, "mutation($c: ID!){ mark_read(conversation_id: $c) }", { c: id })
  await data(a, "mutation($c: ID!){ mark_unread(conversation_id: $c, unread: true) }", { c: id })
  assert.equal((await row(a, id)).marked_unread, true)
  await h.received(aSocket, "conversation-updated", e => e.conversation_id === id)
  aSocket.events.length = 0
  await data(a, "mutation($c: ID!){ mark_read(conversation_id: $c) }", { c: id })
  assert.equal((await row(a, id)).marked_unread, false)
  await h.received(aSocket, "conversation-updated", e => e.conversation_id === id)
  aSocket.events.length = 0
  await data(a, "mutation($c: ID!){ mark_read(conversation_id: $c) }", { c: id })
  await h.delay(200)
  assert.ok(h.none(aSocket, "conversation-updated"), "no event when nothing changed")
})

test("delete chat clears it for one member only; a new message brings it back with only the new history", async () => {
  const [a, b] = [await h.createUser("Ann"), await h.createUser("Ben")]
  const first = await say(b, a, "old news")
  const id = first.conversation_id
  await say(a, b, "older still")
  assert.equal((await row(a, id)).unread_count, 1)

  await data(a, "mutation($c: ID!){ pin_conversation(conversation_id: $c, pinned: true) }", { c: id })
  await data(a, "mutation($c: ID!){ delete_conversation(conversation_id: $c) }", { c: id })
  assert.equal(await row(a, id), undefined)
  const mine = await state(a, id)
  assert.deepEqual([mine.hidden, mine.pinned_at, mine.archived], [true, null, false])
  assert.equal((await data(b, MESSAGES, { c: id })).messages.length, 2)               // the other side keeps everything
  assert.equal((await row(b, id)).last_message.text_content, "older still")
  assert.equal((await data(a, MESSAGES, { c: id })).messages.length, 0)
  await fails(a, EDIT, { id: first._id, t: "x" }, "NOT_FOUND")                          // cleared messages are out of reach

  const fresh = await say(b, a, "welcome back")
  const revived = await row(a, id)
  assert.equal(revived.last_message._id, fresh._id)
  assert.equal(revived.unread_count, 1)
  assert.deepEqual((await data(a, MESSAGES, { c: id })).messages.map(m => m.text_content), ["welcome back"])
  assert.deepEqual((await data(a, MESSAGES, { c: id })).messages.length, 1)
  assert.equal((await data(a, "query($c:ID!,$a:ID){ messages(conversation_id:$c, after_id:$a){ _id } }", { c: id, a: first._id })).messages.length, 1)
})

test("an archived chat stays archived when a new message arrives", async () => {
  const [a, b] = [await h.createUser("Ann"), await h.createUser("Ben")]
  const id = await chat(a, b)
  await data(a, "mutation($c: ID!){ archive_conversation(conversation_id: $c, archived: true) }", { c: id })
  await say(b, a, "ping")
  assert.equal(await row(a, id), undefined)
  assert.equal((await state(a, id)).archived, true)
})

test("presence privacy hides online status and events, and shows in me", async () => {
  const [a, b] = [await h.createUser("Ann"), await h.createUser("Ben")]
  const id = await chat(a, b)
  const aSocket = await h.socketFor(a)
  assert.equal((await data(a, "{ me { show_presence } }")).me.show_presence, true)
  const bSocket = await h.socketFor(b)
  await h.received(aSocket, "online", uid => uid === b._id)
  assert.equal((await row(a, id)).IsOnline, true)

  await data(b, "mutation { set_privacy(show_presence: false) }")
  assert.equal((await data(b, "{ me { show_presence } }")).me.show_presence, false)
  await h.received(aSocket, "offline", uid => uid === b._id)
  assert.equal((await row(a, id)).IsOnline, false)

  aSocket.events.length = 0
  const second = await h.socketFor(b)
  second.close()
  await h.delay(300)
  assert.ok(h.none(aSocket, "online") && h.none(aSocket, "offline"), "events leaked while presence is off")

  await data(b, "mutation { set_privacy(show_presence: true) }")
  await h.received(aSocket, "online", uid => uid === b._id)
  assert.equal((await row(a, id)).IsOnline, true)
  bSocket.close()
})
