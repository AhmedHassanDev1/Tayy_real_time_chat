// Keeps the demo personas online (real socket connections) and lets scripts drive them over a tiny HTTP control port.
//   GET /typing?who=nadia&conv=nadia&on=1     GET /send?who=nadia&conv=nadia&text=Hello     GET /read?who=nadia&conv=nadia
import http from "node:http"
import fs from "node:fs"
import { createRequire } from "node:module"
const { io } = createRequire("E:/web Projects/Messenger/server/package.json")("socket.io-client")
const st = JSON.parse(fs.readFileSync(new URL("./demo-state.json", import.meta.url)))
const ONLINE = ["nadia", "omar", "yara", "karim", "layla", "ethan"]
const API = "http://localhost:8000", ORIGIN = "http://localhost:3000"
const sock = {}, cookie = {}
for (const k of ONLINE) {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN }, body: JSON.stringify({ email: st.emails[k], password: st.password }) })
  cookie[k] = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ")
  const token = decodeURIComponent(cookie[k].match(/access-token=([^;]+)/)[1])
  sock[k] = io(API, { auth: { token }, transports: ["websocket"], reconnection: true })
  sock[k].on("connect", () => console.log(k, "online"))
}
const emit = (who, ev, data) => new Promise(r => sock[who].emit(ev, data, r))
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), q = Object.fromEntries(u.searchParams), conv = st.convOf[q.conv]
  try {
    if (u.pathname === "/typing") await emit(q.who, "typing", { conversation_id: conv, isTyping: q.on === "1" })
    else if (u.pathname === "/read") await emit(q.who, "mark-read", { conversation_id: conv })
    else if (u.pathname === "/send") {
      const r = await fetch(`${API}/graphql`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: cookie[q.who] },
        body: JSON.stringify({ query: "mutation($m:add_message){add_message(message:$m){_id}}", variables: { m: { conversation_id: conv, text_content: q.text, client_message_id: crypto.randomUUID() } } }) })
      console.log(await r.text())
    }
    res.end("ok")
  } catch (e) { res.statusCode = 500; res.end(String(e)) }
}).listen(8120, "127.0.0.1")
