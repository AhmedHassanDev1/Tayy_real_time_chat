// Synthesises the soundtrack and UI sounds (no samples, nothing downloaded): public/audio/{music,click,whoosh}.wav
import fs from "node:fs"
const SR = 44100, OUT = "E:/web Projects/Messenger/video/public/audio/"
const wav = (name, L, R) => {
  const n = L.length, b = Buffer.alloc(44 + n * 4)
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40)
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]))
  const g = 0.89 / (pk || 1) // normalise to about -1 dBFS
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4) }
  fs.writeFileSync(OUT + name, b)
}
const hz = m => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 * 2 - 1

// ---- music: Am9 - Fmaj7 - Cmaj7 - G6, 84 bpm, two bars per chord
const DUR = 79, N = DUR * SR, L = new Float32Array(N), R = new Float32Array(N)
const beat = 60 / 84, chordLen = beat * 8
const CH = [[45, 57, 60, 64, 71], [41, 53, 57, 60, 64], [48, 55, 59, 64, 67], [43, 55, 59, 62, 64]] // root + voicing
const add = (i, l, r) => { if (i >= 0 && i < N) { L[i] += l; R[i] += r } }
const nChords = Math.ceil(DUR / chordLen) + 1
for (let c = 0; c < nChords; c++) {
  const t0 = c * chordLen, notes = CH[c % 4], lvl = Math.min(1, t0 / 4 + 0.25)
  notes.forEach((m, k) => {
    const f = hz(m) * (k === 0 ? 0.5 : 1), len = chordLen + 2.4, pan = (k - 2) * 0.16
    for (const det of [-0.0035, 0, 0.0035]) {
      const ff = f * (1 + det), ph0 = rnd() * TAU
      for (let i = 0, n = Math.floor(len * SR); i < n; i++) {
        const t = i / SR, a = Math.min(1, t / 1.6) * Math.min(1, (len - t) / 2.2)
        const s = (Math.sin(TAU * ff * t + ph0) + 0.28 * Math.sin(TAU * ff * 2 * t + ph0) + 0.1 * Math.sin(TAU * ff * 3 * t)) * a * (k === 0 ? 0.11 : 0.05) * lvl
        const idx = Math.floor(t0 * SR) + i; add(idx, s * (1 - pan) , s * (1 + pan))
      }
    }
  })
  // plucks: eighth-note pattern from 6 s on
  const pat = [0, 3, 2, 4, 1, 3, 2, 4, 0, 4, 3, 2, 1, 3, 4, 2]
  for (let s8 = 0; s8 < 16; s8++) {
    const t = t0 + s8 * beat / 2; if (t < 6 || t > DUR - 5) continue
    const m = notes[1 + (pat[s8] % 4)] + 12, f = hz(m), pan = Math.sin(s8) * 0.4, vol = (s8 % 4 === 0 ? 0.09 : 0.055) * Math.min(1, (t - 6) / 8)
    for (let i = 0, n = Math.floor(1.1 * SR); i < n; i++) {
      const tt = i / SR, e = Math.exp(-tt * 5.5) * Math.min(1, tt * 400)
      const s = (Math.sin(TAU * f * tt) + 0.35 * Math.sin(TAU * f * 2 * tt) * Math.exp(-tt * 9)) * e * vol
      add(Math.floor(t * SR) + i, s * (1 - pan), s * (1 + pan))
    }
  }
}
// soft pulse on the beat from 14 s
for (let t = 14; t < DUR - 6; t += beat) for (let i = 0, n = Math.floor(0.35 * SR); i < n; i++) {
  const tt = i / SR, s = Math.sin(TAU * (48 + 60 * Math.exp(-tt * 28)) * tt) * Math.exp(-tt * 12) * 0.16 * Math.min(1, (t - 14) / 6)
  add(Math.floor(t * SR) + i, s, s)
}
// ping-pong echo, then master fades
const D = Math.floor(beat * 0.75 * SR)
for (let i = D; i < N; i++) { L[i] += R[i - D] * 0.32; R[i] += L[i - D] * 0.32 }
let lp = 0, lq = 0
for (let i = 0; i < N; i++) {
  const t = i / SR, f = Math.min(1, t / 2.5) * Math.min(1, (DUR - t) / 5)
  lp += (L[i] - lp) * 0.38; lq += (R[i] - lq) * 0.38 // gentle high roll-off
  L[i] = lp * f; R[i] = lq * f
}
wav("music.wav", L, R)

// ---- click: a short, soft tick
{ const n = Math.floor(0.09 * SR), a = new Float32Array(n); let h = 0
  for (let i = 0; i < n; i++) { const t = i / SR, w = rnd(); h = w - h * 0.2; a[i] = (h * 0.35 * Math.exp(-t * 90) + Math.sin(TAU * 1900 * t) * 0.5 * Math.exp(-t * 70) + Math.sin(TAU * 620 * t) * 0.35 * Math.exp(-t * 40)) }
  wav("click.wav", a, a) }
// ---- whoosh: filtered noise swept up, then down
{ const n = Math.floor(0.8 * SR), a = new Float32Array(n), b = new Float32Array(n); let lo = 0, hi = 0
  for (let i = 0; i < n; i++) { const t = i / SR / 0.8, k = 0.02 + 0.30 * Math.sin(Math.PI * t) ** 2, w = rnd(); lo += (w - lo) * k; hi += (lo - hi) * k
    const e = Math.sin(Math.PI * t) ** 1.6; a[i] = (lo - hi) * e * 2.2 * (1 - t * 0.2); b[i] = (lo - hi) * e * 2.2 * (0.8 + t * 0.2) }
  wav("whoosh.wav", a, b) }
console.log("audio ok")
