import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

before(h.start)
after(h.stop)

test("two users exchange a message in real time and with a file", async () => {
  const alice = await h.createUser("Alice"), bob = await h.createUser("Bob")
  const bobSocket = await h.socketFor(bob)
  const sent = await h.send(alice, { Receiver_id: bob._id, text_content: "hi" })
  assert.equal((await h.received(bobSocket, "message-reception")).text_content, "hi")
  const list = await h.gql(bob, "{ conversations { _id name unread_count IsOnline type members { _id } members_count last_message { text_content createdAt media { type } } } }")
  assert.deepEqual(list.errors, undefined)
  assert.equal(list.data.conversations[0].name, "Alice")
  assert.equal(list.data.conversations[0].unread_count, 1)
  const file = await h.sendFiles(alice, { conversation_id: sent.conversation_id }, [{ buffer: h.PNG, filename: "a.png", mimetype: "image/png" }])
  assert.deepEqual(file.errors, undefined)
  assert.equal(file.data.add_message.type, "image")
  assert.equal((await fetch(h.url("/ready"))).status, 200)
})

test("presence is answered without extra work per alias, sockets are capped, and requests are rate limited", async () => {
  h.resetRateLimits()
  const carol = await h.createUser("Carol"), dan = await h.createUser("Dan")
  await h.send(carol, { Receiver_id: dan._id, text_content: "hi" })
  await h.socketFor(dan)
  await h.delay(300)
  const list = await h.gql(carol, "{ conversations { a: IsOnline b: IsOnline } }")
  assert.deepEqual(list.data.conversations[0], { a: true, b: true })

  h.resetRateLimits()
  for (let i = 1; i < 20; i++) await h.socketFor(dan)
  await assert.rejects(h.socketFor(dan), /too many connections/)

  h.resetRateLimits()
  let last
  for (let i = 0; i <= 600; i++) last = await h.gql(carol, "{ me { _id } }")
  assert.match(last.errors[0].message, /too many requests/)
})
