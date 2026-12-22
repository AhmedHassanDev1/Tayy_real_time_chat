// Screen recorder for the demo browser: CDP screencast frames resampled to a constant 60 fps, plus a timed cursor track.
import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
const ROOT = "E:/web Projects/Messenger/video"
const FFMPEG = ROOT + "/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe"

export async function startRecording(page, name) {
  const cdp = await page.context().newCDPSession(page)
  const frames = [], track = [], clicks = []
  let t0 = null, closed = false
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    if (!closed) frames.push({ t: metadata.timestamp, data })
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {})
  })
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 })
  const start = Date.now()
  const now = () => (Date.now() - start) / 1000
  let pos = { x: 960, y: 700 }
  const rec = {
    now, pos: () => pos,
    // eased mouse glide at ~60 Hz; every position is logged so the video can draw the cursor
    async go(x, y, ms = 650) {
      const from = { ...pos }, steps = Math.max(2, Math.round(ms / 16))
      for (let i = 1; i <= steps; i++) {
        const k = i / steps, e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
        pos = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e }
        await page.mouse.move(pos.x, pos.y); track.push({ t: now(), x: pos.x, y: pos.y })
        await page.waitForTimeout(14)
      }
    },
    async at(target, dx = 0, dy = 0) { const L = typeof target === "string" ? page.locator(target).first() : target; const b = await L.boundingBox(); if (!b) throw new Error("no box: " + L); return { x: b.x + b.width / 2 + dx, y: b.y + b.height / 2 + dy } },
    async click(target, o = {}) {
      const p = await rec.at(target, o.dx, o.dy); await rec.go(p.x, p.y, o.ms ?? 650); await page.waitForTimeout(o.pause ?? 140)
      clicks.push({ t: now(), x: pos.x, y: pos.y }); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up()
    },
    async hover(target, o = {}) { const p = await rec.at(target, o.dx, o.dy); await rec.go(p.x, p.y, o.ms ?? 650) },
    async type(target, text, delay = 55) { await rec.click(target); await page.keyboard.type(text, { delay }) },
    async stop() {
      closed = true; await cdp.send("Page.stopScreencast").catch(() => {})
      return finish(name, frames, track, clicks, start / 1000)
    }
  }
  return rec
}

function finish(name, frames, track, clicks, startSec) {
  const dir = path.join(ROOT, "scripts/frames", name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  const f0 = frames[0].t, last = frames.at(-1).t, dur = Math.max(last - f0, .5), n = Math.floor(dur * 60)
  // the track/clicks use wall-clock seconds from startRecording; shift them onto the video timeline
  const offset = f0 - startSec
  let j = 0, wrote = new Map()
  for (let k = 0; k < n; k++) {
    const tk = f0 + k / 60
    while (j + 1 < frames.length && frames[j + 1].t <= tk) j++
    if (!wrote.has(j)) { const f = path.join(dir, `u${j}.jpg`); fs.writeFileSync(f, Buffer.from(frames[j].data, "base64")); wrote.set(j, f) }
    fs.copyFileSync(wrote.get(j), path.join(dir, `f${String(k).padStart(5, "0")}.jpg`))
  }
  const out = path.join(ROOT, "public/clips", name + ".mp4"); fs.mkdirSync(path.dirname(out), { recursive: true })
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", "60", "-i", path.join(dir, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-pix_fmt", "yuv420p", "-r", "60", "-movflags", "+faststart", out], { stdio: "inherit" })
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f))
  fs.rmdirSync(dir)
  const shift = a => a.map(p => ({ ...p, t: +(p.t - offset).toFixed(3) })).filter(p => p.t >= 0)
  const meta = { name, startEpoch: +f0.toFixed(3), frames: n, fps: 60, seconds: +(n / 60).toFixed(2), rawFrames: frames.length, track: shift(track), clicks: shift(clicks) }
  fs.writeFileSync(path.join(ROOT, "src/data", name + ".json"), JSON.stringify(meta))
  console.log(name, "->", meta.seconds + "s,", frames.length, "raw frames (", (frames.length / dur).toFixed(1), "fps captured )")
  return meta
}
