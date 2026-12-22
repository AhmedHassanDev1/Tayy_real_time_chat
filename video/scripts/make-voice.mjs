// Synthesises a soft, speech-like 11 s placeholder voice note (no real recording is used).
import fs from "node:fs"
const sr = 22050, dur = 11, n = sr * dur, buf = Buffer.alloc(44 + n * 2)
buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40)
for (let i = 0; i < n; i++) {
  const t = i / sr
  const syl = Math.max(0, Math.sin(2 * Math.PI * 3.2 * t) * Math.sin(2 * Math.PI * 0.45 * t + 1)) ** 0.7
  const f = 140 + 30 * Math.sin(2 * Math.PI * 0.8 * t)
  const v = (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * 2 * f * t) + 0.25 * Math.sin(2 * Math.PI * 3 * f * t)) * syl * 0.25
  buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2)
}
fs.writeFileSync(new URL("./assets/voice.wav", import.meta.url), buf)
