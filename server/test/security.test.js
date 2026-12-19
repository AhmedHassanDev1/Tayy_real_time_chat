import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import JWT from "jsonwebtoken"
import { randomUUID } from "node:crypto"
import * as h from "./helpers.js"

const EVIL = "http://evil.example"
const SEND = "mutation($message: add_message!) { add_message(message: $message) { _id } }"
const PNG = h.PNG

// A and B share a direct conversation and a group; C is an outsider with no shared conversation.
let A, B, C, AB, G, m1, aSock, bSock, cSock

before(async () => {
  await h.start()
  A = await h.createUser("Ann")
  B = await h.createUser("Ben")
  C = await h.createUser("Cara")
  m1 = await h.send(A, { Receiver_id: B._id, text_content: "A-B secret" })
  AB = m1.conversation_id
  G = (await h.gql(A, "mutation($m: [ID!]!, $n: String) { create_group(members: $m, name: $n) { _id } }", { m: [B._id], n: "AB group" })).data.create_group._id
  aSock = await h.socketFor(A)
  bSock = await h.socketFor(B)
  cSock = await h.socketFor(C)
})
after(h.stop)

async function snapshot() {
  const [messages, members, conversations, users] = await Promise.all([
    h.query("SELECT _id, text_content, deleted_at, deletes, hiddens, media::text AS media, seq FROM messages ORDER BY _id"),
    h.query("SELECT conversation_id, user_id, role, last_read_seq, last_delivered_seq FROM conversation_members ORDER BY 1, 2"),
    h.query("SELECT _id, name, type FROM conversations ORDER BY _id"),
    h.query("SELECT count(*)::int AS n FROM users")
  ])
  return JSON.stringify([messages.rows, members.rows, conversations.rows, users.rows[0].n])
}

const mark = socket => socket.events.length
const eventsSince = (socket, from) => socket.events.slice(from).map(e => e.event)
const SETTLE = 150

// Each attack: C tries an action on A-B (or the A-B group); the DB must not change and A and B must hear nothing.
const graphqlAttacks = [
  ["read the A-B conversation", "query($c: ID!) { conversation(conversation_id: $c) { _id name } }", () => ({ c: AB })],
  ["list the A-B messages", "query($c: ID!) { messages(conversation_id: $c) { _id text_content } }", () => ({ c: AB })],
  ["page A-B messages after a foreign message id", "query($c: ID!, $a: ID) { messages(conversation_id: $c, after_id: $a) { _id text_content } }", () => ({ c: AB, a: m1._id })],
  ["send into the A-B conversation", SEND, () => ({ message: { conversation_id: AB, text_content: "intruder" } })],
  ["mark the A-B conversation read", "mutation($c: ID!) { mark_read(conversation_id: $c) }", () => ({ c: AB })],
  ["delete A's message", "mutation($m: ID!) { delete_message(message_id: $m) }", () => ({ m: m1._id })],
  ["hide A's message", "mutation($m: ID!) { hide_message(message_id: $m) }", () => ({ m: m1._id })],
  ["add itself to the A-B group", "mutation($c: ID!, $m: [ID!]!) { add_members(conversation_id: $c, members: $m) { _id } }", () => ({ c: G, m: [C._id] })],
  ["remove B from the A-B group", "mutation($c: ID!, $u: ID!) { remove_member(conversation_id: $c, user_id: $u) }", () => ({ c: G, u: B._id })],
  ["rename the A-B group", "mutation($c: ID!) { rename_group(conversation_id: $c, name: \"pwned\") { _id } }", () => ({ c: G })],
  ["make B an admin of the A-B group", "mutation($c: ID!, $u: ID!) { set_admin(conversation_id: $c, user_id: $u, admin: true) }", () => ({ c: G, u: B._id })],
  ["leave the A-B group on their behalf", "mutation($c: ID!) { leave_group(conversation_id: $c) }", () => ({ c: G })],
  ["delete the A-B group", "mutation($c: ID!) { delete_group(conversation_id: $c) }", () => ({ c: G })],
  ["delete the A-B direct conversation", "mutation($c: ID!) { delete_group(conversation_id: $c) }", () => ({ c: AB })]
]

for (const [name, text, variables] of graphqlAttacks) {
  test(`C cannot ${name} (HTTP)`, async () => {
    const before = await snapshot()
    const [a, b, c] = [mark(aSock), mark(bSock), mark(cSock)]
    const res = await h.gql(C, text, variables(text))
    assert.ok(res.errors?.length, "request was accepted")
    assert.notEqual(res.errors[0].extensions?.code, "INTERNAL_SERVER_ERROR")
    assert.ok(Object.values(res.data ?? {}).every(v => v == null), "data was returned")
    await h.delay(SETTLE)
    assert.equal(await snapshot(), before, "database changed")
    assert.deepEqual(eventsSince(aSock, a), [], "A heard an event")
    assert.deepEqual(eventsSince(bSock, b), [], "B heard an event")
    assert.deepEqual(eventsSince(cSock, c), [], "C heard an event")
  })
}

test("C cannot send a file into the A-B conversation (HTTP multipart)", async () => {
  const before = await snapshot()
  const uploads = h.cloud.uploaded.length
  const res = await h.sendFiles(C, { conversation_id: AB }, [{ buffer: PNG, filename: "a.png", mimetype: "image/png" }])
  assert.ok(res.errors?.length)
  assert.equal(await snapshot(), before)
  assert.equal(h.cloud.uploaded.length, uploads, "file was uploaded for a non-member")
})

test("C does not see the A-B conversation or the group in its own list", async () => {
  const list = await h.gql(C, "{ conversations { _id } }")
  assert.deepEqual(list.errors, undefined)
  assert.equal(list.data.conversations.some(c => c._id === AB || c._id === G), false)
})

// Arguments are functions because the A-B ids only exist after the before hook runs.
const socketAttacks = [
  ["type into the A-B conversation", "typing", () => [{ conversation_id: AB, isTyping: true }]],
  ["mark the A-B conversation read", "mark-read", () => [{ conversation_id: AB }]],
  ["acknowledge delivery of A's message", "message-delivered", () => [{ conversation_id: AB, message_id: m1._id }]],
  ["unsend A's message for everyone", "delete-message", () => ["everyone", m1._id]],
  ["hide A's message for me", "delete-message", () => ["for me", m1._id]]
]

for (const [name, event, args] of socketAttacks) {
  test(`C cannot ${name} (socket)`, async () => {
    const before = await snapshot()
    const [a, b, c] = [mark(aSock), mark(bSock), mark(cSock)]
    const ack = await h.emit(cSock, event, ...args())
    assert.equal(ack.ok, false, "event was accepted")
    await h.delay(SETTLE)
    assert.equal(await snapshot(), before, "database changed")
    assert.deepEqual(eventsSince(aSock, a), [], "A heard an event")
    assert.deepEqual(eventsSince(bSock, b), [], "B heard an event")
    assert.deepEqual(eventsSince(cSock, c), [], "C heard an event")
  })
}

test("a forged send-message from C reaches nobody and stores nothing", async () => {
  const before = await snapshot()
  const [a, b, c] = [mark(aSock), mark(bSock), mark(cSock)]
  cSock.emit("send-message", { conversation_id: AB, text_content: "forged", sender_id: A._id, Receiver_id: B._id, client_message_id: "forged-1" })
  await h.delay(300)
  assert.equal(await snapshot(), before)
  assert.deepEqual(eventsSince(aSock, a), [])
  assert.deepEqual(eventsSince(bSock, b), [])
  assert.deepEqual(eventsSince(cSock, c), [])
})

test("C cannot see A's email through search", async () => {
  const byEmail = await h.gql(C, "query($v: String) { search(value: $v) { _id name } }", { v: A.email })
  assert.deepEqual(byEmail.errors, undefined)
  assert.deepEqual(byEmail.data.search, [])

  const byName = await h.gql(C, "query($v: String) { search(value: $v) { _id name image type conversation_id } }", { v: "Ann" })
  assert.deepEqual(byName.errors, undefined)
  assert.ok(byName.data.search.some(r => r._id === A._id), "name search should still find A")
  assert.equal(JSON.stringify(byName).includes(A.email), false)
  for (const r of byName.data.search) assert.ok(!("email" in r))

  const asked = await h.gql(C, '{ search(value: "Ann") { email } }')
  assert.equal(asked.errors?.[0]?.extensions?.code, "GRAPHQL_VALIDATION_FAILED")
})

test("a socket without a token is refused", async () => {
  await assert.rejects(h.socketFor(null), /authentication required/)
})

test("sockets with forged, unsigned, expired or unknown-session tokens are refused", async () => {
  const sid = (await h.query("SELECT id FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1", [A._id])).rows[0].id
  const now = Math.floor(Date.now() / 1000)
  const b64 = value => Buffer.from(JSON.stringify(value)).toString("base64url")
  const forged = JWT.sign({ _id: A._id, sid }, "an-attacker-secret-an-attacker-secret", { algorithm: "HS256" })
  const unsigned = `${b64({ alg: "none", typ: "JWT" })}.${b64({ _id: A._id, sid, iat: now, exp: now + 3600 })}.`
  const expired = JWT.sign({ _id: A._id, sid, exp: now - 60 }, process.env.JWT_SECRET)
  const unknownSession = JWT.sign({ _id: A._id, sid: randomUUID() }, process.env.JWT_SECRET, { algorithm: "HS256" })

  for (const token of [forged, unsigned, expired, unknownSession]) {
    await assert.rejects(h.socketFor({ cookie: `access-token=${token}` }))
    const res = await h.gql({ cookie: `access-token=${token}` }, "{ me { _id } }")
    assert.equal(res.errors?.[0]?.extensions?.code, "UNAUTHENTICATED")
  }
})

test("a revoked session's token is refused by sockets and GraphQL", async () => {
  const D = await h.createUser("Revoked")
  await h.socketFor(D)
  const out = await fetch(h.url("/auth/logout"), { method: "DELETE", headers: { cookie: D.cookie } })
  assert.equal(out.status, 200)
  await assert.rejects(h.socketFor(D))
  assert.equal((await h.gql(D, "{ me { _id } }")).errors?.[0]?.extensions?.code, "UNAUTHENTICATED")
})

test("a ?user_id=<A> query on C's socket still acts as C", async () => {
  const spoof = await h.socketFor(C, { query: { user_id: A._id } })
  const from = mark(aSock)
  await h.send(B, { Receiver_id: C._id, text_content: "for C only" })
  await h.received(spoof, "message-reception", m => m.text_content === "for C only")
  await h.delay(SETTLE)
  assert.equal(aSock.events.slice(from).some(e => e.args[0]?.text_content === "for C only"), false)
  assert.deepEqual(await h.emit(spoof, "typing", { conversation_id: AB, isTyping: true }), { ok: false, error: "conversation not found" })
})

test("a foreign Origin is refused on POST /auth/login and POST /graphql, and on the socket handshake", async () => {
  const login = await fetch(h.url("/auth/login"), {
    method: "POST", headers: { "content-type": "application/json", origin: EVIL },
    body: JSON.stringify({ email: A.email, password: A.password })
  })
  assert.equal(login.status, 403)
  assert.equal(login.headers.get("set-cookie"), null)

  const graphql = await fetch(h.url("/graphql"), {
    method: "POST", headers: { "content-type": "application/json", origin: EVIL, cookie: A.cookie },
    body: JSON.stringify({ query: "mutation { delete_group(conversation_id: \"x\") }" })
  })
  assert.equal(graphql.status, 403)

  // control: the same login from the real client origin is allowed
  const ok = await fetch(h.url("/auth/login"), {
    method: "POST", headers: { "content-type": "application/json", origin: h.ORIGIN },
    body: JSON.stringify({ email: A.email, password: A.password })
  })
  assert.equal(ok.status, 200)

  await assert.rejects(h.socketFor(A, { extraHeaders: { cookie: A.cookie, origin: EVIL } }))
})

test("GraphQL without a session returns UNAUTHENTICATED", async () => {
  const res = await h.gql(null, "{ conversations { _id } }")
  assert.equal(res.errors?.[0]?.extensions?.code, "UNAUTHENTICATED")
  assert.equal(res.data ?? null, null)
})

test("multipart upload without a session is refused before any upload", async () => {
  const uploads = h.cloud.uploaded.length
  const res = await h.sendFiles(null, { conversation_id: AB }, [{ buffer: PNG, filename: "a.png", mimetype: "image/png" }])
  assert.equal(res.status, 401)
  assert.equal(h.cloud.uploaded.length, uploads)
})

test("login brute force is rate limited with 429", async () => {
  const victim = await h.createUser("Victim")
  h.resetRateLimits()
  const statuses = []
  for (let i = 0; i < 12; i++) statuses.push((await h.post("/auth/login", { email: victim.email, password: "wrong-password" })).status)
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401))
  assert.deepEqual(statuses.slice(10), [429, 429])
  assert.equal((await h.post("/auth/login", { email: victim.email, password: victim.password })).status, 429)
})

test("more than 10 aliased root fields in one request is rejected", async () => {
  const fields = n => Array.from({ length: n }, (_, i) => `a${i}: me { _id }`).join(" ")
  const tooMany = await h.gql(C, `{ ${fields(11)} }`)
  assert.ok(tooMany.errors?.some(e => /too many operations/.test(e.message)))
  assert.equal(tooMany.data, undefined)

  const allowed = await h.gql(C, `{ ${fields(10)} }`)
  assert.deepEqual(allowed.errors, undefined)
})

test("error responses contain no stack traces, SQL, or file paths", async () => {
  const LEAK = /\bat\s+\S+\s+\(|\.m?js:\d+|[A-Za-z]:\\|\/(?:home|usr|var|app|Users|srv)\/|node_modules|stacktrace|\bSELECT\s|\bINSERT\s|\bUPDATE\s|\bFROM\s+(?:messages|users|sessions)\b|\bpg_|relation "|duplicate key/i
  const text = async promise => {
    const out = await promise
    return out instanceof Response ? await out.text() : JSON.stringify(out)
  }
  const probes = [
    () => fetch(h.url("/auth/login"), { method: "POST", headers: { "content-type": "application/json" }, body: "{\"email\":" }),
    () => fetch(h.url("/graphql"), { method: "POST", headers: { "content-type": "application/json", cookie: C.cookie }, body: "{not json" }),
    () => h.post("/auth/signup", { name: 123, email: "bad", password: "x" }),
    () => h.post("/auth/signup", { name: "Dup", email: C.email, password: "password-123" }),
    () => h.gql(C, "{ me "),
    () => h.gql(C, "{ nope }"),
    () => h.gql(C, "query($c: ID!) { messages(conversation_id: $c) { _id } }", { c: { x: 1 } }),
    () => fetch(h.url("/no/such/route")),
    () => fetch(h.url("/auth/me"), { headers: { cookie: "access-token=garbage" } })
  ]
  for (const probe of probes) {
    const body = await text(probe())
    assert.equal(LEAK.test(body), false, `leaky error body: ${body.slice(0, 200)}`)
  }
})

test("search treats % and _ in the term literally", async () => {
  await h.createUser("Pct%Ann")
  await h.createUser("Under_Ben")
  await h.createUser("UnderXBen")
  h.resetRateLimits()
  const names = async value => (await h.gql(C, "query($v: String) { search(value: $v) { name } }", { v: value })).data.search.map(r => r.name).sort()
  assert.deepEqual(await names("%"), ["Pct%Ann"])
  assert.deepEqual(await names("_"), ["Under_Ben"])
  assert.deepEqual(await names("Under_Ben"), ["Under_Ben"])
  assert.deepEqual(await names("%%"), [])
})

test("SQL-like input in ids and search is harmless", async () => {
  const before = await snapshot()
  const payloads = ["' OR '1'='1", "1; DROP TABLE users; --", "a\u0000b", "00000000-0000-0000-0000-000000000000' OR 1=1 --", "\\' UNION SELECT 1 --"]
  for (const p of payloads) {
    assert.ok((await h.gql(C, "query($c: ID!) { conversation(conversation_id: $c) { _id } }", { c: p })).errors)
    assert.ok((await h.gql(C, "query($c: ID!) { messages(conversation_id: $c) { _id } }", { c: p })).errors)
    assert.ok((await h.gql(C, "mutation($c: ID!) { mark_read(conversation_id: $c) }", { c: p })).errors)
    assert.ok((await h.gql(C, "mutation($u: ID!) { block_user(user_id: $u) }", { u: p })).errors)
    const found = await h.gql(C, "query($v: String) { search(value: $v) { _id } }", { v: p })
    assert.deepEqual(found.errors, undefined)
    assert.deepEqual(found.data.search, [])
  }
  assert.equal(await snapshot(), before)
  const { rows } = await h.query("SELECT to_regclass('public.users') IS NOT NULL AS ok")
  assert.equal(rows[0].ok, true)
})

test("malformed socket payloads do not crash the server", async () => {
  const sock = await h.socketFor(C)
  const weird = [
    [], [null], [undefined], [42], [-1e308], [true], [[1, 2, 3]], ["x".repeat(4000)],
    [JSON.parse('{"__proto__":{"polluted":"yes"},"conversation_id":"x"}')],
    [{ conversation_id: { $ne: null }, isTyping: "1" }]
  ]
  for (const event of ["typing", "mark-read", "message-delivered", "delete-message"]) {
    for (const args of weird) {
      const ack = await h.emit(sock, event, ...args)
      assert.equal(typeof ack?.ok, "boolean")
    }
  }
  assert.equal({}.polluted, undefined, "prototype was polluted")

  const oversized = await h.socketFor(C)
  oversized.emit("typing", { conversation_id: "x", pad: "y".repeat(200_000) })
  await h.delay(300)

  assert.equal((await fetch(h.url("/health"))).status, 200)
  const again = await h.socketFor(C)
  assert.equal(again.connected, true)
})
