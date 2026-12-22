import { test, before, after, afterEach } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

const { timing } = await import("../Services/calls.js")
const defaults = { ...timing }

before(h.start)
after(h.stop)
afterEach(() => Object.assign(timing, defaults))

const OFFER = { type: "offer", sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n" }
const ANSWER = { type: "answer", sdp: "v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\n" }
const CANDIDATE = { candidate: "candidate:1 1 udp 1 10.0.0.1 9 typ host", sdpMid: "0", sdpMLineIndex: 0 }
const CONVERSATIONS = "{ conversations { _id unread_count } }"
const CALLS = "query($l: Int) { calls(limit: $l) { _id conversation_id media state direction duration createdAt peer { _id name } } }"

// Two users with a direct conversation and one socket each.
async function pair() {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const { conversation_id } = await h.send(alice, { Receiver_id: bob._id, text_content: "hi" })
  const b = await h.socketFor(bob)
  await h.emit(b, "mark-read", { conversation_id }) // bob is caught up, so unread counts below are about calls only
  return { alice, bob, conversation_id, a: await h.socketFor(alice), b }
}

const invite = (socket, conversation_id, media = "audio", offer = OFFER) => h.emit(socket, "call:invite", { conversation_id, media, offer })
const callMessages = async conversation_id => (await h.query("SELECT * FROM messages WHERE conversation_id = $1 AND type = 'call'", [conversation_id])).rows
const stateOf = async id => (await h.query("SELECT state FROM calls WHERE _id = $1", [id])).rows[0].state
const unread = async (user, conversation_id) => (await h.gql(user, CONVERSATIONS)).data.conversations.find(c => c._id === conversation_id).unread_count

async function answered() {
  const ctx = await pair()
  const { call_id } = await invite(ctx.a, ctx.conversation_id)
  await h.received(ctx.b, "call:incoming", c => c.call_id === call_id)
  assert.equal((await h.emit(ctx.b, "call:answer", { call_id, answer: ANSWER })).ok, true)
  return { ...ctx, call_id }
}

test("invite -> incoming -> answer -> signal both ways -> end leaves one history message each", async () => {
  const { alice, bob, conversation_id, a, b } = await pair()
  const ack = await invite(a, conversation_id, "video")
  assert.equal(ack.ok, true)
  const { call_id } = ack

  const incoming = await h.received(b, "call:incoming", c => c.call_id === call_id)
  assert.deepEqual(incoming.offer, OFFER)
  assert.equal(incoming.media, "video")
  assert.equal(incoming.conversation_id, conversation_id)
  assert.deepEqual(Object.keys(incoming.from).sort(), ["_id", "image", "name"])
  assert.equal(incoming.from._id, alice._id)

  // the caller may send ICE candidates while ringing, the callee may not signal before answering
  assert.equal((await h.emit(a, "call:signal", { call_id, candidate: CANDIDATE })).ok, true)
  assert.deepEqual((await h.received(b, "call:signal", s => s.call_id === call_id)).candidate, CANDIDATE)
  assert.equal((await h.emit(b, "call:signal", { call_id, candidate: CANDIDATE })).ok, false)

  assert.equal((await h.emit(b, "call:answer", { call_id, answer: ANSWER })).ok, true)
  assert.deepEqual((await h.received(a, "call:answered", c => c.call_id === call_id)).answer, ANSWER)
  assert.equal(await stateOf(call_id), "active")

  a.events.length = b.events.length = 0
  assert.equal((await h.emit(b, "call:signal", { call_id, candidate: CANDIDATE })).ok, true)
  assert.equal((await h.emit(a, "call:signal", { call_id, description: { type: "offer", sdp: "restart" } })).ok, true)
  assert.deepEqual((await h.received(a, "call:signal")).candidate, CANDIDATE)
  assert.deepEqual((await h.received(b, "call:signal")).description, { type: "offer", sdp: "restart" })
  assert.ok(h.none(a, "call:handled") && h.none(b, "call:handled"))

  await h.delay(1100)
  assert.equal((await h.emit(a, "call:end", { call_id })).ok, true)
  for (const socket of [a, b]) {
    const ended = await h.received(socket, "call:ended", c => c.call_id === call_id)
    assert.equal(ended.state, "ended")
    assert.equal(ended.conversation_id, conversation_id)
    assert.ok(ended.duration >= 1)
    const message = await h.received(socket, "message-reception", m => m.type === "call")
    assert.equal(message.sender_id, alice._id)
    assert.deepEqual(JSON.parse(message.text_content), { call_id, media: "video", state: "ended", duration: ended.duration })
  }
  // a second end (either side) is a no-op, not a second history entry
  assert.equal((await h.emit(b, "call:end", { call_id })).ok, true)
  await h.delay(100)
  assert.equal((await callMessages(conversation_id)).length, 1)
  assert.equal(h.none(b, "call:ended"), false)
  assert.equal(b.events.filter(e => e.event === "call:ended").length, 1)

  // a call that was not missed is not unread
  assert.equal(await unread(bob, conversation_id), 0)
  assert.equal(await unread(alice, conversation_id), 0)
  const signalAfter = await h.emit(a, "call:signal", { call_id, candidate: CANDIDATE })
  assert.equal(signalAfter.ok, false)
})

test("decline: only the callee, ends declined for both", async () => {
  const { conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  assert.equal((await h.emit(a, "call:decline", { call_id })).ok, false)
  assert.equal((await h.emit(b, "call:decline", { call_id })).ok, true)
  for (const socket of [a, b]) assert.equal((await h.received(socket, "call:ended")).state, "declined")
  assert.equal((await callMessages(conversation_id)).length, 1)
  // declining again is harmless
  assert.equal((await h.emit(b, "call:decline", { call_id })).ok, true)
  await h.delay(100)
  assert.equal((await callMessages(conversation_id)).length, 1)
})

test("callee ending a ringing call declines it", async () => {
  const { conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  assert.equal((await h.emit(b, "call:end", { call_id })).ok, true)
  assert.equal((await h.received(a, "call:ended")).state, "declined")
})

test("caller cancel: both sides see cancelled, history says cancelled, callee has nothing unread from it", async () => {
  const { bob, conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  assert.equal((await h.emit(a, "call:end", { call_id })).ok, true)
  for (const socket of [a, b]) {
    const ended = await h.received(socket, "call:ended")
    assert.equal(ended.state, "cancelled")
    assert.equal(ended.duration, 0)
  }
  assert.equal(JSON.parse((await callMessages(conversation_id))[0].text_content).state, "cancelled")
  assert.equal(await unread(bob, conversation_id), 0)
})

test("ring timeout: missed for both, one history message, unread for the callee", async () => {
  timing.ring = 250
  const { bob, conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  for (const socket of [a, b]) {
    const ended = await h.received(socket, "call:ended", c => c.call_id === call_id)
    assert.equal(ended.state, "missed")
  }
  await h.received(b, "message-reception", m => m.type === "call")
  assert.equal(await unread(bob, conversation_id), 1)
  assert.equal((await h.emit(b, "call:answer", { call_id, answer: ANSWER })).ok, false)
  assert.equal((await callMessages(conversation_id)).length, 1)
})

test("busy: the callee, or the caller, already in a call", async () => {
  const { alice, bob, conversation_id, a, b } = await pair()
  const carol = await h.createUser("Carol")
  const toBob = (await h.send(carol, { Receiver_id: bob._id, text_content: "hey" })).conversation_id
  const toAlice = (await h.send(carol, { Receiver_id: alice._id, text_content: "hey" })).conversation_id
  const c = await h.socketFor(carol)

  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  assert.deepEqual(await invite(c, toBob), { ok: false, error: "busy" }) // callee ringing
  assert.deepEqual(await invite(c, toAlice), { ok: false, error: "busy" }) // alice is the caller of a ringing call
  await h.emit(b, "call:answer", { call_id, answer: ANSWER })
  assert.deepEqual(await invite(c, toBob), { ok: false, error: "busy" }) // active
  await h.emit(a, "call:end", { call_id })
  await h.received(a, "call:ended", e => e.call_id === call_id)
  assert.equal((await invite(c, toBob)).ok, true) // free again
})

test("blocked pair, non-member, group and unknown conversation cannot call", async () => {
  const { alice, bob, conversation_id, a, b } = await pair()
  const carol = await h.createUser("Carol")
  const c = await h.socketFor(carol)
  assert.deepEqual(await invite(c, conversation_id), { ok: false, error: "conversation not found" })
  assert.deepEqual(await invite(a, "nope"), { ok: false, error: "conversation not found" })

  const group = (await h.gql(alice, "mutation($m: [ID!]!, $n: String) { create_group(members: $m, name: $n) { _id } }", { m: [bob._id, carol._id], n: "Team" })).data.create_group._id
  assert.equal((await invite(a, group)).ok, false)

  await h.gql(bob, "mutation($u: ID!) { block_user(user_id: $u) }", { u: alice._id })
  assert.deepEqual(await invite(a, conversation_id), { ok: false, error: "you cannot contact this user" })
  assert.deepEqual(await invite(b, conversation_id), { ok: false, error: "you cannot contact this user" })
  assert.ok(h.none(b, "call:incoming"))
  assert.equal((await h.query("SELECT count(*)::int AS n FROM calls WHERE conversation_id = $1", [conversation_id])).rows[0].n, 0)
})

test("a third user cannot signal, answer, end or resume someone else's call", async () => {
  const { call_id, a, b } = await answered()
  const carol = await h.createUser("Carol")
  const c = await h.socketFor(carol)
  for (const [event, payload] of [
    ["call:signal", { call_id, candidate: CANDIDATE }],
    ["call:answer", { call_id, answer: ANSWER }],
    ["call:end", { call_id }],
    ["call:decline", { call_id }],
    ["call:resume", { call_id }]
  ]) assert.deepEqual(await h.emit(c, event, payload), { ok: false, error: "call not found" }, event)
  assert.ok(h.none(a, "call:signal") && h.none(b, "call:signal"))
  assert.equal(await stateOf(call_id), "active")
  // the caller cannot answer their own call either
  assert.equal((await h.emit(a, "call:answer", { call_id, answer: ANSWER })).ok, false)
})

test("second tab: both ring, first answer wins, the other tab gets call:handled", async () => {
  const { bob, conversation_id, a, b } = await pair()
  const b2 = await h.socketFor(bob)
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  await h.received(b2, "call:incoming")

  const [first, second] = await Promise.all([
    h.emit(b2, "call:answer", { call_id, answer: ANSWER }),
    h.emit(b, "call:answer", { call_id, answer: ANSWER })
  ])
  assert.equal([first, second].filter(r => r.ok).length, 1)
  const winner = first.ok ? b2 : b, loser = first.ok ? b : b2
  await h.received(loser, "call:handled", c => c.call_id === call_id)
  assert.ok(h.none(winner, "call:handled"))
  assert.equal(a.events.filter(e => e.event === "call:answered").length, 1)
})

test("resume inside the grace period keeps the call; after it the call has failed", async () => {
  timing.grace = 600
  const { alice, bob, conversation_id, a, b, call_id } = await answered()
  a.close()
  await h.delay(150)
  const a2 = await h.socketFor(alice)
  const resumed = await h.emit(a2, "call:resume", { call_id })
  assert.deepEqual(resumed, { ok: true, state: "active", media: "audio", peer_id: bob._id })
  await h.delay(900)
  assert.equal(await stateOf(call_id), "active")
  assert.ok(h.none(b, "call:ended"))

  // the peer drops and does not come back
  timing.grace = 200
  b.close()
  assert.equal((await h.received(a2, "call:ended")).state, "failed")
  assert.equal(await stateOf(call_id), "failed")
  const b2 = await h.socketFor(bob)
  assert.deepEqual(await h.emit(b2, "call:resume", { call_id }), { ok: false, error: "call is over" })
  assert.equal((await callMessages(conversation_id)).length, 1)
})

test("last socket gone without resume ends an active call as failed; another open tab prevents that", async () => {
  timing.grace = 200
  const { bob, conversation_id, a, b, call_id } = await answered()
  const b2 = await h.socketFor(bob)
  b.close()
  await h.delay(500)
  assert.equal(await stateOf(call_id), "active", "another tab is still connected")
  b2.close()
  const ended = await h.received(a, "call:ended", c => c.call_id === call_id)
  assert.equal(ended.state, "failed")
  assert.ok(ended.duration >= 0)
  assert.equal((await callMessages(conversation_id)).length, 1)
})

test("caller dropping while ringing cancels the call after the grace period", async () => {
  timing.grace = 200
  const { conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  a.close()
  assert.equal((await h.received(b, "call:ended", c => c.call_id === call_id)).state, "cancelled")
})

test("callee dropping while ringing does not end the call", async () => {
  timing.grace = 100
  const { conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  b.close()
  await h.delay(400)
  assert.equal(await stateOf(call_id), "ringing")
  await h.emit(a, "call:end", { call_id })
})

test("calls query: direction, peer, media, state, duration, newest first, limit", async () => {
  timing.ring = 200
  const { alice, bob, conversation_id, a, b } = await pair()
  const first = (await invite(a, conversation_id, "video")).call_id // missed by timeout
  await h.received(b, "call:ended", c => c.call_id === first)
  const second = (await invite(b, conversation_id, "audio")).call_id // bob calls alice, answered, 1s
  await h.received(a, "call:incoming", c => c.call_id === second)
  await h.emit(a, "call:answer", { call_id: second, answer: ANSWER })
  await h.delay(1100)
  await h.emit(b, "call:end", { call_id: second })
  await h.received(a, "call:ended", c => c.call_id === second)

  const forAlice = (await h.gql(alice, CALLS)).data.calls
  assert.deepEqual(forAlice.map(c => [c._id, c.direction, c.media, c.state, c.peer._id, c.peer.name]),
    [[second, "in", "audio", "ended", bob._id, "Bob"], [first, "out", "video", "missed", bob._id, "Bob"]])
  assert.ok(forAlice[0].duration >= 1 && forAlice[1].duration === 0)
  assert.equal(forAlice[0].conversation_id, conversation_id)
  assert.ok(new Date(forAlice[0].createdAt) > new Date(forAlice[1].createdAt))
  const forBob = (await h.gql(bob, CALLS, { l: 1 })).data.calls
  assert.deepEqual(forBob.map(c => [c._id, c.direction, c.peer._id]), [[second, "out", alice._id]])
  assert.equal((await h.gql(bob, CALLS, { l: 0 })).data.calls.length, 1, "limit is clamped to at least 1")
})

test("payloads are validated: media, offer shape, candidate size, ids, and the 'signal' needs content", async () => {
  const { conversation_id, a, b } = await pair()
  const bad = [
    { conversation_id, media: "text", offer: OFFER },
    { conversation_id, media: "audio" },
    { conversation_id, media: "audio", offer: { type: "answer", sdp: "x" } },
    { conversation_id, media: "audio", offer: { type: "offer" } },
    { conversation_id, media: "audio", offer: { type: "offer", sdp: "" } },
    { conversation_id, media: "audio", offer: { type: "offer", sdp: 5 } },
    { conversation_id, media: "audio", offer: "offer" },
    { conversation_id: { $ne: null }, media: "audio", offer: OFFER },
    null
  ]
  for (const payload of bad) assert.equal((await h.emit(a, "call:invite", payload)).ok, false, JSON.stringify(payload))
  assert.equal((await h.query("SELECT count(*)::int AS n FROM calls WHERE conversation_id = $1", [conversation_id])).rows[0].n, 0)

  const { call_id } = await invite(a, conversation_id)
  await h.received(b, "call:incoming")
  assert.equal((await h.emit(b, "call:answer", { call_id, answer: { type: "offer", sdp: "x" } })).ok, false)
  assert.equal((await h.emit(b, "call:answer", { call_id })).ok, false)
  assert.equal(await stateOf(call_id), "ringing")
  await h.emit(b, "call:answer", { call_id, answer: ANSWER })

  const tooBig = { candidate: "x".repeat(3000) }
  for (const payload of [
    { call_id }, { call_id, candidate: tooBig }, { call_id, candidate: "text" }, { call_id, candidate: [CANDIDATE] },
    { call_id, description: { type: "rollback", sdp: "x" } }, { call_id, description: { type: "offer", sdp: "x".repeat(40_000) } },
    { call_id: 5, candidate: CANDIDATE }, { candidate: CANDIDATE }, null
  ]) {
    // an oversized packet may also be rejected by the transport (socket closed), which is just as good
    const result = await h.emit(a, "call:signal", payload).catch(() => ({ ok: false }))
    assert.equal(result.ok, false, JSON.stringify(payload)?.slice(0, 60))
    if (!a.connected) break
  }
  assert.ok(h.none(b, "call:signal"))
})

test("only 10 invites a minute per user", async () => {
  const { conversation_id, a, b } = await pair()
  for (let i = 0; i < 10; i++) {
    const ack = await invite(a, conversation_id)
    assert.equal(ack.ok, true, `invite ${i}`)
    await h.emit(a, "call:end", { call_id: ack.call_id })
  }
  assert.deepEqual(await invite(a, conversation_id), { ok: false, error: "too many requests, slow down" })
  assert.equal(b.events.filter(e => e.event === "call:incoming").length, 10)
})

test("a late timer after the call was answered or ended does nothing", async () => {
  timing.ring = 150
  const { conversation_id, a, b } = await pair()
  const { call_id } = await invite(a, conversation_id)
  await h.emit(b, "call:answer", { call_id, answer: ANSWER })
  await h.delay(400)
  assert.equal(await stateOf(call_id), "active")
  await h.emit(a, "call:end", { call_id })
  await h.delay(300)
  assert.equal((await callMessages(conversation_id)).length, 1)
})
