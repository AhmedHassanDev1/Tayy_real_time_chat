import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

const { createApp } = await import("../app.js")

// Restart test needs the running app object, so start is called here instead of via before(h.start) alone.
let first
before(async () => { first = await h.start() })
after(h.stop)

const MESSAGES = "query($c: ID!, $after: ID) { messages(conversation_id: $c, after_id: $after, limit: 100) { _id text_content receipt } }"
const CONVERSATIONS = "{ conversations { _id IsOnline } }"
const CREATE_GROUP = "mutation($m: [ID!]!, $n: String) { create_group(members: $m, name: $n) { _id } }"

const count = (socket, event, match = () => true) => socket.events.filter(e => e.event === event && match(e.args[0])).length
const direct = (from, to, text) => h.send(from, { Receiver_id: to._id, text_content: text })

async function until(check, ms = 3000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await h.delay(25)
  }
  throw new Error("condition not met in time")
}

test("message reaches every tab of the recipient and the sender's other tab", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const sockets = [await h.socketFor(alice), await h.socketFor(alice), await h.socketFor(bob), await h.socketFor(bob)]
  const sent = await direct(alice, bob, "fan out")
  for (const socket of sockets) {
    await h.received(socket, "message-reception", m => m._id === sent._id)
    assert.equal(count(socket, "message-reception", m => m._id === sent._id), 1)
  }
})

test("a retry with the same client_message_id is stored and emitted once", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const bobSocket = await h.socketFor(bob)
  const message = { Receiver_id: bob._id, text_content: "once", client_message_id: "retry-1" }
  const first = await h.send(alice, message)
  const again = await h.send(alice, message)
  assert.equal(again._id, first._id)

  const race = { Receiver_id: bob._id, text_content: "race", client_message_id: "race-1" }
  const [x, y] = await Promise.all([h.send(alice, race), h.send(alice, race)])
  assert.equal(x._id, y._id)

  await h.delay(300)
  assert.equal(count(bobSocket, "message-reception", m => m._id === first._id), 1)
  assert.equal(count(bobSocket, "message-reception", m => m._id === x._id), 1)
  const { rows } = await h.query("SELECT count(*)::int AS n FROM messages WHERE client_id = 'race-1'")
  assert.equal(rows[0].n, 1)
})

test("message-delivered and mark-read ack and produce receipts for the sender", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const aliceSocket = await h.socketFor(alice), bobSocket = await h.socketFor(bob)
  const sent = await direct(alice, bob, "receipt me")

  assert.deepEqual(await h.emit(bobSocket, "message-delivered", { conversation_id: sent.conversation_id, message_id: sent._id }), { ok: true })
  const delivered = await h.received(aliceSocket, "receipts", r => r.kind === "delivered")
  assert.equal(delivered.user_id, bob._id)
  assert.equal(delivered.message_id, sent._id)

  assert.deepEqual(await h.emit(bobSocket, "mark-read", { conversation_id: sent.conversation_id }), { ok: true })
  const read = await h.received(aliceSocket, "receipts", r => r.kind === "read")
  assert.equal(read.message_id, sent._id)

  const list = await h.gql(alice, MESSAGES, { c: sent.conversation_id })
  assert.equal(list.data.messages.find(m => m._id === sent._id).receipt, "read")
})

test("delete-message 'everyone' reaches all members; 'for me' reaches only the caller's tabs", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const aliceSocket = await h.socketFor(alice), bobSocket = await h.socketFor(bob), bobSecondTab = await h.socketFor(bob)
  const everyone = await direct(alice, bob, "unsend me")
  assert.deepEqual(await h.emit(aliceSocket, "delete-message", "everyone", everyone._id), { ok: true })
  assert.equal(await h.received(bobSocket, "Receive-deleted-message", id => id === everyone._id), everyone._id)
  assert.equal(await h.received(aliceSocket, "Receive-deleted-message", id => id === everyone._id), everyone._id)

  const forMe = await direct(alice, bob, "hide me")
  await h.received(bobSocket, "message-reception", m => m._id === forMe._id)
  assert.deepEqual(await h.emit(bobSocket, "delete-message", "for me", forMe._id), { ok: true })
  assert.equal(await h.received(bobSecondTab, "Receive-deleted-message", id => id === forMe._id), forMe._id)
  await h.delay(300)
  assert.equal(count(aliceSocket, "Receive-deleted-message", id => id === forMe._id), 0)
})

test("typing reaches the other member only", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob"), carol = await h.createUser("Carol")
  const aliceSocket = await h.socketFor(alice), bobSocket = await h.socketFor(bob), carolSocket = await h.socketFor(carol)
  const sent = await direct(alice, bob, "typing here")
  assert.deepEqual(await h.emit(aliceSocket, "typing", { conversation_id: sent.conversation_id, isTyping: true }), { ok: true })
  const typing = await h.received(bobSocket, "typing")
  assert.deepEqual(typing, { conversation_id: sent.conversation_id, user_id: alice._id, isTyping: true })
  await h.delay(200)
  assert.equal(count(carolSocket, "typing"), 0)
})

test("presence: online when a partner connects, offline only after the last tab closes, IsOnline agrees", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  await direct(alice, bob, "hello presence")
  const aliceSocket = await h.socketFor(alice)
  const bobTab1 = await h.socketFor(bob)
  await h.received(aliceSocket, "online", id => id === bob._id)
  assert.equal((await h.gql(alice, CONVERSATIONS)).data.conversations[0].IsOnline, true)

  const bobTab2 = await h.socketFor(bob)
  await h.delay(200)
  assert.equal(count(aliceSocket, "online", id => id === bob._id), 1)

  bobTab1.close()
  await h.delay(300)
  assert.equal(count(aliceSocket, "offline", id => id === bob._id), 0)
  assert.equal((await h.gql(alice, CONVERSATIONS)).data.conversations[0].IsOnline, true)

  bobTab2.close()
  await h.received(aliceSocket, "offline", id => id === bob._id)
  assert.equal((await h.gql(alice, CONVERSATIONS)).data.conversations[0].IsOnline, false)
})

test("logout disconnects that session's sockets and no others", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const otherLogin = await h.login(alice.email, alice.password)
  const aliceFirstSession = await h.socketFor(alice)
  const aliceSecondSession = await h.socketFor({ cookie: otherLogin.cookie })
  const bobSocket = await h.socketFor(bob)

  const res = await fetch(h.url("/auth/logout"), { method: "DELETE", headers: { cookie: alice.cookie } })
  assert.equal(res.status, 200)
  await until(() => !aliceFirstSession.connected)
  await h.delay(200)
  assert.equal(aliceSecondSession.connected, true)
  assert.equal(bobSocket.connected, true)
  assert.equal((await h.gql({ cookie: otherLogin.cookie }, "{ me { _id } }")).data.me._id, alice._id)
})

test("a socket is disconnected when its session expires", async () => {
  const user = await h.createUser("Expiring")
  await h.query("UPDATE sessions SET expires_at = now() + interval '1500 milliseconds' WHERE user_id = $1", [user._id])
  const socket = await h.socketFor(user)
  const start = Date.now()
  const dropped = new Promise(resolve => socket.once("disconnect", resolve))
  const timeout = h.delay(6000).then(() => { throw new Error("socket was not disconnected at session expiry") })
  await Promise.race([dropped, timeout])
  assert.ok(Date.now() - start >= 1000, "disconnected well before the session expired")
  assert.equal(socket.connected, false)
})

test("a removed group member stops receiving events immediately", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob"), carol = await h.createUser("Carol")
  const group = (await h.gql(alice, CREATE_GROUP, { m: [bob._id, carol._id], n: "Team" })).data.create_group._id
  const bobSocket = await h.socketFor(bob), carolSocket = await h.socketFor(carol)

  await h.send(alice, { conversation_id: group, text_content: "before removal" })
  await h.received(bobSocket, "message-reception", m => m.text_content === "before removal")

  const removed = await h.gql(alice, "mutation($c: ID!, $u: ID!) { remove_member(conversation_id: $c, user_id: $u) }", { c: group, u: bob._id })
  assert.equal(removed.errors, undefined)
  await h.received(bobSocket, "conversation-updated", p => p.conversation_id === group)

  await h.send(alice, { conversation_id: group, text_content: "after removal" })
  await h.received(carolSocket, "message-reception", m => m.text_content === "after removal")
  await h.delay(200)
  assert.equal(count(bobSocket, "message-reception", m => m.text_content === "after removal"), 0)
  assert.ok((await h.gql(bob, MESSAGES, { c: group })).errors, "removed member can still read the group")
})

test("blocked users get no presence, typing or new direct messages", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob"), carol = await h.createUser("Carol")
  const sent = await direct(alice, bob, "before block")
  await h.gql(bob, CREATE_GROUP, { m: [alice._id, carol._id], n: "Trio" })
  const aliceSocket = await h.socketFor(alice), carolSocket = await h.socketFor(carol)
  assert.equal((await h.gql(alice, "mutation($u: ID!) { block_user(user_id: $u) }", { u: bob._id })).data.block_user, "blocked")

  // control: carol shares a group with bob and is not blocked, so she must still see him come online
  const bobSocket = await h.socketFor(bob)
  await h.received(carolSocket, "online", id => id === bob._id)
  await h.delay(200)
  assert.equal(count(aliceSocket, "online", id => id === bob._id), 0)

  assert.deepEqual(await h.emit(bobSocket, "typing", { conversation_id: sent.conversation_id, isTyping: true }), { ok: true })
  await h.delay(200)
  assert.equal(count(aliceSocket, "typing"), 0)

  const blocked = await h.gql(bob, "mutation($m: add_message!) { add_message(message: $m) { _id } }", { m: { Receiver_id: alice._id, text_content: "sneaky" } })
  assert.equal(blocked.errors?.[0]?.extensions?.code, "FORBIDDEN")
  await h.delay(200)
  assert.equal(count(aliceSocket, "message-reception", m => m.text_content === "sneaky"), 0)

  const list = await h.gql(alice, CONVERSATIONS)
  assert.equal(list.data.conversations.find(c => c._id === sent.conversation_id).IsOnline, false)
})

test("after a reconnect, messages(after_id) returns exactly the missed messages", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const first = await direct(alice, bob, "one")
  const bobTab = await h.socketFor(bob)
  bobTab.close()
  await until(() => !bobTab.connected)

  const two = await direct(alice, bob, "two")
  const three = await direct(alice, bob, "three")
  const bobReconnected = await h.socketFor(bob)

  const missed = await h.gql(bob, MESSAGES, { c: first.conversation_id, after: first._id })
  assert.deepEqual(missed.errors, undefined)
  assert.deepEqual(missed.data.messages.map(m => m._id), [two._id, three._id])

  const four = await direct(alice, bob, "four")
  await h.received(bobReconnected, "message-reception", m => m._id === four._id)
  const nothing = await h.gql(bob, MESSAGES, { c: first.conversation_id, after: four._id })
  assert.deepEqual(nothing.data.messages, [])
})

test("recording is relayed as a typing kind", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const aliceSocket = await h.socketFor(alice), bobSocket = await h.socketFor(bob)
  const sent = await direct(alice, bob, "voice soon")
  await h.emit(aliceSocket, "typing", { conversation_id: sent.conversation_id, isTyping: true, kind: "recording" })
  assert.deepEqual(await h.received(bobSocket, "typing"), { conversation_id: sent.conversation_id, user_id: alice._id, isTyping: true, kind: "recording" })
})

// Must stay last: it replaces the running app on the same port, so the harness's teardown closes the old instance.
test("messages and sessions survive a server restart", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const sent = await direct(alice, bob, "persisted")

  const port = Number(new URL(h.url("/")).port)
  await new Promise(resolve => first.io.close(resolve))
  const next = await createApp()
  await new Promise((resolve, reject) => {
    next.httpServer.once("error", reject)
    next.httpServer.listen(port, "127.0.0.1", resolve)
  })
  try {
    const list = await h.gql(bob, MESSAGES, { c: sent.conversation_id })
    assert.deepEqual(list.errors, undefined)
    assert.ok(list.data.messages.some(m => m._id === sent._id && m.text_content === "persisted"))

    const bobSocket = await h.socketFor(bob)
    await direct(alice, bob, "after restart")
    await h.received(bobSocket, "message-reception", m => m.text_content === "after restart")
  } finally {
    await new Promise(resolve => next.io.close(resolve))
  }
})
