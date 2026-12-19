// Shared harness. Import this before anything from the app: it fixes the environment first.
const DB = process.env.TEST_DATABASE_URL || "postgres://postgres:test@127.0.0.1:55611/messenger_test"
const REDIS = process.env.TEST_REDIS_URL || "redis://127.0.0.1:55612"
if (!["127.0.0.1", "localhost"].includes(new URL(DB).hostname)) throw new Error("tests only run against a local database")

export const ORIGIN = "http://client.test"
// dotenv never overrides these, so server/.env (real database, real Cloudinary) is not used.
Object.assign(process.env, {
  DATABASE_URL: DB, DATABASE_URL_UNPOOLED: DB, REDIS_URL: REDIS, CLIENT_URL: ORIGIN,
  JWT_SECRET: "test-secret-test-secret-test-secret-1234", NODE_ENV: "test", COOKIE_DOMAIN: "", TRUST_PROXY: "",
  CLOUD_NAME: "testcloud", CLOUD_API_KEY: "test-key", CLOUD_API_SECRET: "test-secret"
})

const { v2: cloudinary } = await import("cloudinary")
export const cloud = { uploaded: [], destroyed: [], fail: false }
cloudinary.uploader.upload = async (path, options) => {
  if (cloud.fail) throw new Error("cloud down")
  const public_id = `messenger/fake-${cloud.uploaded.length + 1}-${Date.now()}`
  cloud.uploaded.push(public_id)
  return { public_id, secure_url: `https://res.cloudinary.com/testcloud/${public_id}`, width: 1, height: 1, format: options.resource_type === "image" ? "png" : "mp4" }
}
cloudinary.uploader.destroy = async public_id => { cloud.destroyed.push(public_id); return { result: "ok" } }

const { migrate } = await import("../db/migrate.js")
await migrate(DB)
const { createApp } = await import("../app.js")
export const { query, redis } = await import("../models/index.js")
export const { resetRateLimits } = await import("../utils/rateLimit.js")
const { io: connect } = await import("socket.io-client")

export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")

let server, base, sockets = []

export async function start() {
  if (!redis.isReady) await new Promise(resolve => redis.once("ready", resolve))
  await query("TRUNCATE users, conversations, messages, sessions, conversation_members, blocks CASCADE")
  await redis.flushDb()
  resetRateLimits()
  server = await createApp()
  await new Promise(resolve => server.httpServer.listen(0, "127.0.0.1", resolve))
  base = `http://127.0.0.1:${server.httpServer.address().port}`
  return { ...server, base }
}

export async function stop() {
  for (const socket of sockets) socket.close()
  sockets = []
  await server.close()
}

export const url = path => base + path

// One account with a live session. Returns { _id, name, email, password, token, cookie }.
let counter = 0
export async function createUser(name = "user") {
  const email = `${name.toLowerCase().replace(/\W/g, "")}${++counter}-${Date.now()}@example.test`
  const password = "password-123"
  resetRateLimits()
  await post("/auth/signup", { name, email, password })
  return { ...await login(email, password), name, email, password }
}

export async function post(path, body, headers = {}) {
  const res = await fetch(url(path), { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
  return { status: res.status, body: await res.json(), setCookie: res.headers.get("set-cookie") }
}

export async function login(email, password) {
  const res = await post("/auth/login", { email, password })
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${res.body.message}`)
  const token = decodeURIComponent(res.setCookie.match(/access-token=([^;]+)/)[1])
  return { _id: res.body._id, token, cookie: `access-token=${token}` }
}

// GraphQL as a user (pass null for anonymous). Returns { status, data, errors }.
export async function gql(user, text, variables) {
  const res = await fetch(url("/graphql"), {
    method: "POST",
    headers: { "content-type": "application/json", ...(user && { cookie: user.cookie }) },
    body: JSON.stringify({ query: text, variables })
  })
  return { status: res.status, ...await res.json() }
}

export const SEND = "mutation($message: add_message!) { add_message(message: $message) { _id conversation_id sender_id text_content Status receipt type media { url type } } }"

// Sends a message and returns it; throws if the server refused.
export async function send(user, message) {
  const res = await gql(user, SEND, { message })
  if (res.errors) throw new Error(res.errors[0].message)
  return res.data.add_message
}

// Multipart add_message with files: [{ buffer, filename, mimetype }]. Returns { status, data, errors }.
export async function sendFiles(user, message, files) {
  const form = new FormData()
  form.set("operations", JSON.stringify({ query: SEND, variables: { message: { ...message, media: files.map(() => null) } } }))
  form.set("map", JSON.stringify(Object.fromEntries(files.map((_, i) => [i, [`variables.message.media.${i}`]]))))
  files.forEach((f, i) => form.set(String(i), new Blob([f.buffer], { type: f.mimetype }), f.filename))
  const res = await fetch(url("/graphql"), { method: "POST", headers: { "apollo-require-preflight": "true", ...(user && { cookie: user.cookie }) }, body: form })
  return { status: res.status, ...await res.json() }
}

// An authenticated socket that records every event in socket.events = [{ event, args }].
export async function socketFor(user, options = {}) {
  const socket = connect(base, { transports: ["websocket"], reconnection: false, forceNew: true, extraHeaders: user ? { cookie: user.cookie } : {}, ...options })
  sockets.push(socket)
  socket.events = []
  socket.onAny((event, ...args) => socket.events.push({ event, args }))
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve)
    socket.once("connect_error", reject)
  })
  return socket
}

export const emit = (socket, event, ...args) => socket.timeout(3000).emitWithAck(event, ...args)

export const delay = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms))

// Resolves with the first matching recorded or future event, or rejects after `ms`.
export async function received(socket, event, match = () => true, ms = 3000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const found = socket.events.find(e => e.event === event && match(...e.args))
    if (found) return found.args[0]
    await delay(20)
  }
  throw new Error(`no "${event}" event within ${ms}ms`)
}

export const none = (socket, event) => !socket.events.some(e => e.event === event)
