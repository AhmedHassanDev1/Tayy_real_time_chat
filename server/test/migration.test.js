// Independent of helpers.js: builds the legacy schema in its own database and runs the real migrate().
import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const here = dirname(fileURLToPath(import.meta.url))
const ADMIN_URL = process.env.TEST_DATABASE_URL || "postgres://postgres:test@127.0.0.1:55611/messenger_test"
const adminTarget = new URL(ADMIN_URL)
if (!["127.0.0.1", "localhost"].includes(adminTarget.hostname)) throw new Error("migration test only runs against a local database")

const DB_NAME = "messenger_migration_test"
const migrationTarget = new URL(ADMIN_URL)
migrationTarget.pathname = `/${DB_NAME}`
const MIGRATION_URL = migrationTarget.toString()

// migrate.js reads DATABASE_URL_UNPOOLED when it loads, so it must point at the fresh database first.
Object.assign(process.env, { DATABASE_URL_UNPOOLED: MIGRATION_URL, DATABASE_URL: MIGRATION_URL })

let admin, client, migrate
const rows = async sql => (await client.query(sql)).rows

before(async () => {
  admin = new pg.Client({ connectionString: ADMIN_URL })
  await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME}`)
  await admin.query(`CREATE DATABASE ${DB_NAME}`)

  client = new pg.Client({ connectionString: MIGRATION_URL })
  await client.connect()
  // the old schema alone: no seq, client_id, deleted_at, direct_key, conversation_members, sessions or blocks
  await client.query(await fs.readFile(join(here, "../db/schema.sql"), "utf8"))
  await seedLegacy()
  ;({ migrate } = await import("../db/migrate.js"))
})

after(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME}`)
    await admin.end()
  }
})

async function seedLegacy() {
  await client.query(`
    INSERT INTO users (_id, name, email, "createdAt") VALUES
      ('legacy-alice', 'Alice', 'alice@legacy.test', '2024-12-01'),
      ('legacy-bob', 'Bob', 'bob@legacy.test', '2024-12-01'),
      ('legacy-carol', 'Carol', 'carol@legacy.test', '2024-12-01');

    INSERT INTO conversations (_id, type, name, members, "createdAt") VALUES
      ('legacy-direct-old', 'conversation', NULL, ARRAY['legacy-alice','legacy-bob'], '2025-01-01'),
      ('legacy-direct-new', 'conversation', NULL, ARRAY['legacy-bob','legacy-alice'], '2025-02-01'),
      ('legacy-group', 'group', 'Old group', ARRAY['legacy-alice','legacy-bob','legacy-carol','legacy-ghost'], '2025-03-01');

    -- inserted out of createdAt order on purpose; ids sort differently from their times
    INSERT INTO messages (_id, sender_id, conversation_id, text_content, type, "createdAt") VALUES
      ('bb-group', 'legacy-carol', 'legacy-group', 'group hello', 'text', '2025-03-02'),
      ('mm-third', 'legacy-alice', 'legacy-direct-new', 'sender deleted this', 'text', '2025-02-05'),
      ('aa-second', 'legacy-bob', 'legacy-direct-old', 'second', 'text', '2025-01-03'),
      ('zz-first', 'legacy-alice', 'legacy-direct-old', 'first', 'text', '2025-01-02');
    UPDATE messages SET deletes = ARRAY['legacy-alice'] WHERE _id = 'mm-third';
  `)
}

test("the first run applies the pending migrations in order and returns their names", async () => {
  const applied = await migrate(MIGRATION_URL)
  assert.deepEqual(applied, ["002_backend_closure.sql", "003_functional_completion.sql"])
})

test("conversation_members is backfilled from members[] and skips users that do not exist", async () => {
  const members = await rows("SELECT conversation_id, user_id, last_read_seq, last_delivered_seq FROM conversation_members ORDER BY conversation_id, user_id")
  const byConversation = {}
  for (const r of members) (byConversation[r.conversation_id] ??= []).push(r)
  assert.deepEqual(byConversation["legacy-group"].map(r => r.user_id), ["legacy-alice", "legacy-bob", "legacy-carol"])
  assert.deepEqual(byConversation["legacy-direct-old"].map(r => r.user_id), ["legacy-alice", "legacy-bob"])
  assert.deepEqual(byConversation["legacy-direct-new"].map(r => r.user_id), ["legacy-alice", "legacy-bob"])
  assert.equal(members.some(r => r.user_id === "legacy-ghost"), false)

  // existing history counts as already delivered and read
  const oldest = (await rows("SELECT max(seq) AS s FROM messages WHERE conversation_id = 'legacy-direct-old'"))[0].s
  const bobInOld = members.find(r => r.conversation_id === "legacy-direct-old" && r.user_id === "legacy-bob")
  assert.equal(Number(bobInOld.last_read_seq), Number(oldest))
  assert.equal(Number(bobInOld.last_delivered_seq), Number(oldest))
})

test("only the oldest of two duplicate direct conversations gets the direct_key", async () => {
  const convs = await rows("SELECT _id, direct_key FROM conversations ORDER BY _id")
  const key = "legacy-alice:legacy-bob"
  assert.equal(convs.find(c => c._id === "legacy-direct-old").direct_key, key)
  assert.equal(convs.find(c => c._id === "legacy-direct-new").direct_key, null)
  assert.equal(convs.find(c => c._id === "legacy-group").direct_key, null)
  assert.equal(convs.filter(c => c.direct_key === key).length, 1)
})

test("message seq follows createdAt order, not id order", async () => {
  const order = (await rows("SELECT _id FROM messages ORDER BY seq")).map(r => r._id)
  assert.deepEqual(order, ["zz-first", "aa-second", "mm-third", "bb-group"])
})

test("a message sent by the deleted sender is marked deleted, others are not", async () => {
  const messages = await rows("SELECT _id, deleted_at, deletes, text_content FROM messages")
  const byId = Object.fromEntries(messages.map(m => [m._id, m]))
  assert.notEqual(byId["mm-third"].deleted_at, null)
  assert.deepEqual(byId["mm-third"].deletes, ["legacy-alice"])
  for (const id of ["zz-first", "aa-second", "bb-group"]) assert.equal(byId[id].deleted_at, null)
})

test("no rows are lost and legacy columns keep their data", async () => {
  assert.equal((await rows("SELECT count(*)::int AS n FROM users"))[0].n, 3)
  assert.equal((await rows("SELECT count(*)::int AS n FROM conversations"))[0].n, 3)
  assert.equal((await rows("SELECT count(*)::int AS n FROM messages"))[0].n, 4)
  const texts = (await rows("SELECT text_content FROM messages")).map(r => r.text_content)
  assert.deepEqual(texts.sort(), ["first", "group hello", "second", "sender deleted this"])
  const legacy = (await rows("SELECT members FROM conversations WHERE _id = 'legacy-group'"))[0].members
  assert.deepEqual(legacy, ["legacy-alice", "legacy-bob", "legacy-carol", "legacy-ghost"])
})

test("running migrate again applies nothing", async () => {
  assert.deepEqual(await migrate(MIGRATION_URL), [])
  assert.equal((await rows("SELECT count(*)::int AS n FROM schema_migrations"))[0].n, 2)
})

test("after migration new messages continue the sequence and the direct key is unique", async () => {
  const before = (await rows("SELECT max(seq) AS s FROM messages"))[0].s
  const inserted = (await client.query(
    "INSERT INTO messages (sender_id, conversation_id, text_content, type) VALUES ('legacy-bob', 'legacy-group', 'after', 'text') RETURNING seq"
  )).rows[0].seq
  assert.ok(Number(inserted) > Number(before))
  assert.equal(Number(inserted), Number(before) + 1)

  await assert.rejects(
    client.query("INSERT INTO conversations (type, direct_key) VALUES ('conversation', 'legacy-alice:legacy-bob')"),
    err => err.code === "23505")
})
