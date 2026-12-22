// contact.mjs <clip> [everySeconds] [cols]: tiles frames of a recorded clip into one PNG for quick review.
import { execFileSync } from "node:child_process"; import fs from "node:fs"
import { decode, encode } from "./png.mjs"
const [clip, every = "2", cols = "4"] = process.argv.slice(2), S = "C:/Users/El-mostakbal.DESKTOP-PM74NIT/AppData/Local/Temp/claude/s/987023094441/scratchpad/cs"
fs.rmSync(S, { recursive: true, force: true }); fs.mkdirSync(S, { recursive: true })
const isMobile = clip.startsWith("m-"), TW = isMobile ? 200 : 480
execFileSync("E:/web Projects/Messenger/video/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe", ["-y", "-loglevel", "error", "-i", `E:/web Projects/Messenger/video/public/clips/${clip}.mp4`, "-vf", `scale=${TW}:-2`, "-r", String(1 / +every), `${S}/f%03d.png`])
const files = fs.readdirSync(S).filter(f => f.startsWith("f")).sort(), imgs = files.map(f => decode(`${S}/${f}`))
const w = imgs[0].W, h = imgs[0].H, C = +cols, R = Math.ceil(imgs.length / C), out = new Uint8Array(w * C * h * R * 3).fill(30)
imgs.forEach((im, i) => { const ox = (i % C) * w, oy = Math.floor(i / C) * h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * im.bpp, d = ((oy + y) * w * C + ox + x) * 3; out[d] = im.data[s]; out[d + 1] = im.data[s + 1]; out[d + 2] = im.data[s + 2] } })
encode(`${S}/sheet-${clip}.png`, w * C, h * R, out); console.log(`${S}/sheet-${clip}.png`, imgs.length, "frames")
