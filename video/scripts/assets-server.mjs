// Serves demo photos and a voice note on :3000 with CORS and Range support (audio seeking needs it).
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets")
const types = { ".jpg": "image/jpeg", ".wav": "audio/wav", ".png": "image/png" }
http.createServer((req, res) => {
  const file = path.join(dir, path.basename(new URL(req.url, "http://x").pathname))
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end() }
  const size = fs.statSync(file).size
  const h = { "Access-Control-Allow-Origin": "*", "Content-Type": types[path.extname(file)] || "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "max-age=3600" }
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "")
  if (m) {
    const s = m[1] ? +m[1] : 0, e = m[2] ? +m[2] : size - 1
    res.writeHead(206, { ...h, "Content-Range": `bytes ${s}-${e}/${size}`, "Content-Length": e - s + 1 })
    return fs.createReadStream(file, { start: s, end: e }).pipe(res)
  }
  res.writeHead(200, { ...h, "Content-Length": size })
  fs.createReadStream(file).pipe(res)
}).listen(8110, "127.0.0.1", () => console.log("assets on 8110"))
