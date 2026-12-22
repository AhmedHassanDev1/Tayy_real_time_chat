// Authorization of the functional-completion features: an outsider (and a blocked user) gets nothing.
import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

before(h.start)
after(h.stop)

const fail = async (user, text, variables) => {
  const res = await h.gql(user, text, variables)
  assert.ok(res.errors?.length, "expected an error: " + JSON.stringify(res.data))
  return res.errors[0].message
}
const ok = async (user, text, variables) => {
  const res = await h.gql(user, text, variables)
  assert.equal(res.errors, undefined, JSON.stringify(res.errors))
  return res.data
}
async function setup() {
  const [a, b, eve] = [await h.createUser("Alice"), await h.createUser("Bob"), await h.createUser("Eve")]
  const first = await h.send(a, { Receiver_id: b._id, text_content: "secret plan" })
  return { a, b, eve, conv: first.conversation_id, msg: first._id }
}

test("an outsider cannot touch another pair's conversation or message through any new operation", async () => {
  const { eve, conv, msg } = await setup()
  const attempts = [
    ["mutation($c:ID!){ pin_conversation(conversation_id:$c,pinned:true) }", { c: conv }],
    ["mutation($c:ID!){ archive_conversation(conversation_id:$c,archived:true) }", { c: conv }],
    ["mutation($c:ID!){ mute_conversation(conversation_id:$c,muted:true) }", { c: conv }],
    ["mutation($c:ID!){ mark_unread(conversation_id:$c,unread:true) }", { c: conv }],
    ["mutation($c:ID!){ delete_conversation(conversation_id:$c) }", { c: conv }],
    ["mutation($m:ID!){ edit_message(message_id:$m,text_content:\"x\"){ _id } }", { m: msg }],
    ["mutation($m:ID!,$c:[ID!]!){ forward_message(message_id:$m,conversation_ids:$c){ _id } }", { m: msg, c: [conv] }],
    ["query($c:ID){ messages(conversation_id:$c){ _id } }", { c: conv }]
  ]
  for (const [text, vars] of attempts) assert.match(await fail(eve, text, vars), /not found/i, text)
  assert.deepEqual((await ok(eve, `{ search_messages(value:"secret"){ _id } }`)).search_messages, [])
})

test("a reply cannot point at a message from a conversation the sender cannot see", async () => {
  const { a, eve, msg } = await setup()
  const own = await h.send(eve, { Receiver_id: a._id, text_content: "hi" })
  assert.match(await fail(eve, h.SEND, { message: { conversation_id: own.conversation_id, text_content: "peek", reply_to_id: msg } }), /./)
})

test("blocked users cannot call, forward to, or be called by each other", async () => {
  const { a, b, conv, msg } = await setup()
  await ok(a, "mutation($u:ID!){ block_user(user_id:$u) }", { u: b._id })
  const sa = await h.socketFor(a), sb = await h.socketFor(b)
  const offer = { type: "offer", sdp: "v=0\r\n" }
  for (const [socket] of [[sa], [sb]]) {
    const ack = await h.emit(socket, "call:invite", { conversation_id: conv, media: "audio", offer })
    assert.equal(ack.ok, false); assert.match(ack.error, /cannot contact/)
  }
  assert.match(await fail(b, "mutation($m:ID!,$c:[ID!]!){ forward_message(message_id:$m,conversation_ids:$c){ _id } }", { m: msg, c: [conv] }), /cannot contact/)
})

test("sockets: no session, no call events; a third user cannot signal into someone else's call", async () => {
  const { a, b, eve, conv } = await setup()
  await assert.rejects(h.socketFor(null))
  const sa = await h.socketFor(a), sb = await h.socketFor(b), se = await h.socketFor(eve)
  const offer = { type: "offer", sdp: "v=0\r\n" }
  const { call_id } = await h.emit(sa, "call:invite", { conversation_id: conv, media: "video", offer })
  for (const [event, payload] of [["call:signal", { candidate: { candidate: "x" } }], ["call:end", {}], ["call:decline", {}], ["call:answer", { answer: { type: "answer", sdp: "v=0" } }], ["call:resume", {}]]) {
    const ack = await h.emit(se, event, { call_id, ...payload })
    assert.equal(ack.ok, false, event); assert.match(ack.error, /call not found/, event)
  }
  assert.ok(h.none(se, "call:signal") && h.none(se, "call:ended"))
  await h.emit(sb, "call:decline", { call_id })
})

test("calls cannot be started in a group, and call history is private", async () => {
  const { a, b, eve } = await setup()
  const g = (await ok(a, "mutation($m:[ID!]!){ create_group(members:$m,name:\"G\"){ _id } }", { m: [b._id, eve._id] })).create_group
  const sa = await h.socketFor(a)
  const ack = await h.emit(sa, "call:invite", { conversation_id: g._id, media: "audio", offer: { type: "offer", sdp: "v=0\r\n" } })
  assert.equal(ack.ok, false)
  assert.deepEqual((await ok(eve, "{ calls { _id } }")).calls, [])
})

test("privacy: hiding presence stops online events and IsOnline for every viewer", async () => {
  const { a, b } = await setup()
  await ok(b, "mutation{ set_privacy(show_presence:false) }")
  const sb = await h.socketFor(b)
  await h.delay(300)
  const list = (await ok(a, "{ conversations { IsOnline } }")).conversations
  assert.equal(list[0].IsOnline, false)
  assert.equal((await ok(b, "{ me { show_presence } }")).me.show_presence, false)
  sb.close()
})

test("a blocked pair cannot edit messages across the block, and the stored text does not change", async () => {
  const { a, b, msg } = await setup()
  await ok(b, "mutation($u:ID!){ block_user(user_id:$u) }", { u: a._id })
  assert.match(await fail(a, "mutation($m:ID!){ edit_message(message_id:$m,text_content:\"new text\"){ _id } }", { m: msg }), /cannot contact/)
  const stored = (await h.query("SELECT text_content, edited_at FROM messages WHERE _id = $1", [msg])).rows[0]
  assert.equal(stored.text_content, "secret plan"); assert.equal(stored.edited_at, null)
})
