// Fills the throwaway demo database through the real API (plus a few SQL touch-ups for timestamps and media).
// Run after env.sh and the server are up:  node seed.mjs
import { createRequire } from "node:module"
const req = createRequire("E:/web Projects/Messenger/server/package.json")
const pg = req("pg"), bcrypt = req("bcrypt")
const API = "http://localhost:8000", ASSETS = "http://localhost:8110"
const PASSWORD = "Demo-pass-2026"
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect()
const sleep = ms => new Promise(r => setTimeout(r, ms))

const PEOPLE = {
  me: ["Noor Saleh", "noor@demo.tayy.dev"], nadia: ["Nadia Haddad", "nadia@demo.tayy.dev"], omar: ["Omar Al-Mansouri", "omar@demo.tayy.dev"],
  sara: ["Sara Whitfield", "sara@demo.tayy.dev"], yara: ["Yara Khoury", "yara@demo.tayy.dev"], karim: ["كريم السيد", "karim@demo.tayy.dev"],
  layla: ["ليلى عبد الرحمن", "layla@demo.tayy.dev"], ethan: ["Ethan Brooks", "ethan@demo.tayy.dev"], mei: ["Mei Tanaka", "mei@demo.tayy.dev"], daniel: ["Daniel Okafor", "daniel@demo.tayy.dev"]
}
await db.query("TRUNCATE users CASCADE")
const hash = await bcrypt.hash(PASSWORD, 12), ids = {}
for (const [k, [name, email]] of Object.entries(PEOPLE)) {
  const { rows: [u] } = await db.query("INSERT INTO users (name, email, password) VALUES ($1,$2,$3) RETURNING _id", [name, email, hash]); ids[k] = u._id
}
const cookies = {}
for (const [k, [, email]] of Object.entries(PEOPLE)) {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ email, password: PASSWORD }) })
  if (!r.ok) throw new Error(`login ${k}: ${r.status} ${await r.text()}`)
  cookies[k] = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ")
}
const gql = async (who, query, variables) => {
  const r = await fetch(`${API}/graphql`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Cookie: cookies[who] }, body: JSON.stringify({ query, variables }) })
  const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors)); return j.data
}
const SEND = `mutation($m: add_message){ add_message(message:$m){ _id conversation_id } }`
const convOf = {}                                // "me:nadia" -> conversation id
const photos = ids => ids.map(i => ({ public_id: "demo-" + i, url: `${ASSETS}/p${i}.jpg`, type: "image", format: "jpg", width: 1280, height: 960 }))
const clip = [{ public_id: "demo-clip", url: `${ASSETS}/clip.mp4`, type: "video", format: "mp4" }]
const voice = [{ public_id: "demo-voice", url: `${ASSETS}/voice.wav`, type: "audio", format: "wav" }]

// ---- script: [conversation key, sender, content, minutes ago, extras] ------------------------------------
const AGO = m => m  // readability
const S = []
const say = (c, who, content, ago, x = {}) => S.push({ c, who, content, ago, ...x })
// Nadia
say("nadia", "nadia", "Did you see the new brief from the client?", 1650)
say("nadia", "me", "Just read it. The timeline is tight but doable.", 1640)
say("nadia", "nadia", "Agreed. Can we do a walkthrough tomorrow morning?", 1630)
say("nadia", "me", "Sure, 9:30 works for me.", 1625)
say("nadia", "nadia", "Are we still on for the walkthrough?", 95)
say("nadia", "me", "Yes! Sending the build link in a minute.", 92, { edited: "Yes! Sending the build link in a minute", reply: 95 })
say("nadia", "nadia", clip, 60, { caption: "Quick walkthrough of the new flow" })
say("nadia", "nadia", "Perfect. Running 10 minutes late, start without me.", 3, { unread: true })
// Flat 4B
say("flat", "yara", "Weekend hike. You should have come!", 140)
say("flat", "karim", voice, 130)
say("flat", "me", photos([1018, 1039, 1015, 1036]), 122)
say("flat", "me", "Dinner is on me tonight.", 121)
say("flat", "omar", "Say less. What time?", 118)
say("flat", "me", "8, the place near the pier.", 117)
say("flat", "yara", photos([292, 488]), 22, { unread: true })
say("flat", "yara", "Does anyone know the router password?", 18, { unread: true })
// Layla (Arabic)
say("layla", "layla", "صباح الخير! خلصتي التصاميم؟", 300)
say("layla", "me", "تقريبًا، باقي لمسات أخيرة على الغلاف.", 292)
say("layla", "layla", "حلو أوي. ابعتيلي النسخة النهائية لما تخلصي.", 285)
say("layla", "me", "هبعتها بعد الظهر إن شاء الله.", 280)
say("layla", "layla", "شفتي الصور؟ عايزة رأيك قبل ما أنزّلها", 12, { unread: true })
// Omar
say("omar", "omar", "Got a minute later today?", 180)
say("omar", "me", "Sure, ping me whenever.", 175)
say("omar", "omar", voice, 45, { unread: true })
// Sara
say("sara", "sara", "Invoice #204 is attached to the email.", 420)
say("sara", "me", "Got it, paying it today.", 415)
// Ethan (pinned)
say("ethan", "ethan", "Pushed the fix for the reconnect bug. Can you review?", 310)
say("ethan", "me", "On it. Give me ten minutes.", 305)
say("ethan", "ethan", "No rush. Thanks!", 300)
// Mei (yesterday)
say("mei", "mei", photos([1050, 1051, 1057]), 1500)
say("mei", "me", "These are gorgeous. Where is this?", 1490)
say("mei", "mei", "Amalfi coast, last week.", 1480)
// Design crit (group)
say("crit", "ethan", "Moodboard v2 is in the shared folder.", 1400)
say("crit", "sara", "Love the type direction. Can we try a warmer neutral?", 1390)
say("crit", "me", "I'll mock up two palettes tonight.", 1385)
say("crit", "ethan", clip, 1395, { caption: "Screen recording of the prototype" })
say("crit", "mei", photos([1060]), 1380)
// Daniel (archived)
say("daniel", "daniel", "Thanks again for the intro last month.", 4400)
say("daniel", "me", "Anytime. Happy to help.", 4390)

const GROUPS = { flat: ["Flat 4B", ["yara", "karim", "omar"]], crit: ["Design crit", ["mei", "ethan", "sara"]] }
const DIRECT = { nadia: "nadia", layla: "layla", omar: "omar", sara: "sara", ethan: "ethan", mei: "mei", daniel: "daniel" }
for (const [k, [name, members]] of Object.entries(GROUPS)) {
  const d = await gql("me", `mutation($m:[ID!]!,$n:String){ create_group(members:$m,name:$n){ _id } }`, { m: members.map(x => ids[x]), n: name })
  convOf[k] = d.create_group._id
}

// Chronological order across all conversations keeps seq in step with the clock.
const sent = []
for (const s of S.sort((a, b) => b.ago - a.ago)) {
  const rich = typeof s.content !== "string"
  const m = { text_content: rich ? "." : s.content, client_message_id: crypto.randomUUID() }
  if (convOf[s.c]) m.conversation_id = convOf[s.c]; else m.Receiver_id = s.who === "me" ? ids[DIRECT[s.c]] : ids.me
  if (s.reply) m.reply_to_id = sent.find(x => x.c === s.c && x.ago === s.reply)?.id
  const d = await gql(s.who, SEND, { m })
  convOf[s.c] ??= d.add_message.conversation_id
  const id = d.add_message._id
  if (rich) await db.query("UPDATE messages SET text_content = $4, type = $2, media = $3::jsonb WHERE _id = $1", [id, s.content[0].type, JSON.stringify(s.content), s.caption ?? null])
  if (s.edited) await gql(s.who, `mutation($i:ID!,$t:String!){ edit_message(message_id:$i,text_content:$t){ _id } }`, { i: id, t: s.edited })
  await db.query(`UPDATE messages SET "createdAt" = now() - $2 * interval '1 minute', "updatedAt" = now() - $2 * interval '1 minute' WHERE _id = $1`, [id, s.ago])
  sent.push({ ...s, id }); await sleep(120)
}

// ---- read state --------------------------------------------------------------------------------------------
for (const [key, conv] of Object.entries(convOf)) {
  const msgs = (await db.query("SELECT _id, sender_id, seq FROM messages WHERE conversation_id = $1 ORDER BY seq", [conv])).rows
  const unreadIds = new Set(sent.filter(s => s.c === key && s.unread).map(s => s.id))
  const firstUnread = msgs.find(m => unreadIds.has(m._id))
  const meRead = firstUnread ? Number(firstUnread.seq) - 1 : Number(msgs.at(-1).seq)
  await db.query("UPDATE conversation_members SET last_read_seq = $3, last_delivered_seq = $4 WHERE conversation_id = $1 AND user_id = $2", [conv, ids.me, meRead, Number(msgs.at(-1).seq)])
  const lastMine = msgs.filter(m => m.sender_id === ids.me).at(-1)
  await db.query("UPDATE conversation_members SET last_read_seq = $3, last_delivered_seq = $3 WHERE conversation_id = $1 AND user_id <> $2", [conv, ids.me, lastMine ? Number(lastMine.seq) : 0])
  await db.query(`UPDATE conversations SET "updatedAt" = (SELECT max("createdAt") FROM messages WHERE conversation_id = $1) WHERE _id = $1`, [conv])
}
await gql("me", `mutation($c:ID!){ pin_conversation(conversation_id:$c,pinned:true) }`, { c: convOf.ethan })
await gql("me", `mutation($c:ID!){ archive_conversation(conversation_id:$c,archived:true) }`, { c: convOf.daniel })
await gql("me", `mutation($c:ID!){ mute_conversation(conversation_id:$c,muted:true) }`, { c: convOf.crit })
await db.query(`UPDATE users SET "Last_seen" = now() - interval '3 hours' WHERE _id = ANY($1)`, [[ids.sara, ids.mei, ids.daniel]])
import fs from "node:fs"
fs.writeFileSync(new URL("./demo-state.json", import.meta.url), JSON.stringify({ ids, convOf, password: PASSWORD, emails: Object.fromEntries(Object.entries(PEOPLE).map(([k, v]) => [k, v[1]])) }, null, 1))
console.log("seeded", Object.keys(convOf).length, "conversations,", sent.length, "messages")
await db.end()
