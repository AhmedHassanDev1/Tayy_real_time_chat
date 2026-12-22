import React from "react"
import { C } from "../lib/brand"

// Port of client/src/components/RopeLoader.jsx (the app's loader): an endless wave track that folds into the logo.
// `ms` is time inside the loader's 7 s cycle, so the video shows the same motion as the product.
const bez = (p1x, p1y, p2x, p2y) => t => {
  if (t <= 0) return 0
  if (t >= 1) return 1
  let x = t
  for (let i = 0; i < 6; i++) {
    const cx = 3 * p1x * x * (1 - x) ** 2 + 3 * p2x * x * x * (1 - x) + x ** 3 - t
    const dx = 3 * p1x * (1 - x) * (1 - 3 * x) + 3 * p2x * (2 * x - 3 * x * x) + 3 * x * x
    if (Math.abs(dx) < 1e-6) break
    x = Math.max(0, Math.min(1, x - cx / dx))
  }
  return 3 * p1y * x * (1 - x) ** 2 + 3 * p2y * x * x * (1 - x) + x ** 3
}
export const ease = bez(0.65, 0, 0.35, 1)
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a, b, t) => a + (b - a) * t
const LOGO = {
  p: [[132, 337], [225, 321], [322, 258], [372, 314], [288, 369], [186, 324], [207, 244], [262, 142], [222, 100], [184, 150], [184, 252]],
  c1: [[162, 349], [254, 297], [358, 254], [370, 348], [242, 369], [176, 304], [232, 212], [262, 113], [201, 100], [184, 188]],
  c2: [[196, 344], [284, 266], [374, 282], [338, 369], [204, 352], [183, 276], [262, 176], [243, 100], [184, 115], [184, 224]]
}
export const CYCLE = 7000, P1 = 3000, P2 = 4400, P3 = 5600
const OMEGA = (2 * Math.PI * 11) / 7, K = 0.036, AMP = 22, BASE = 252, X0 = 44, DX = 42.4
const waveY = (x, t) => BASE + AMP * Math.sin(K * x + OMEGA * t)
const waveDy = (x, t) => AMP * K * Math.cos(K * x + OMEGA * t)
const s = (x, y) => x.toFixed(2) + " " + y.toFixed(2)

function geometry(t, fold, ripple) {
  const wp = [], w1 = [], w2 = []
  for (let i = 0; i <= 10; i++) { const x = X0 + i * DX; wp.push([x, waveY(x, t)]) }
  for (let i = 0; i < 10; i++) {
    const [x0, y0] = wp[i], [x1, y1] = wp[i + 1], h = DX / 3
    w1.push([x0 + h, y0 + h * waveDy(x0, t)]); w2.push([x1 - h, y1 - h * waveDy(x1, t)])
  }
  const mix = (w, l, ph) => [lerp(w[0], l[0] + Math.cos(ripple - ph) * 1.4 * fold, fold), lerp(w[1], l[1] + Math.sin(ripple - ph) * 2.2 * fold, fold)]
  const p = wp.map((w, i) => mix(w, LOGO.p[i], i * 0.55)), c1 = w1.map((w, i) => mix(w, LOGO.c1[i], (i + 0.5) * 0.55)), c2 = w2.map((w, i) => mix(w, LOGO.c2[i], (i + 0.5) * 0.55))
  const seg = i => `C ${s(...c1[i])} ${s(...c2[i])} ${s(...p[i + 1])}`
  let base = "M " + s(...p[0]); for (let i = 0; i < 10; i++) base += " " + seg(i)
  return {
    base, stem: `M ${s(...p[5])} ${seg(5)} ${seg(6)}`, tail: `M ${s(...p[0])} ${seg(0)} ${seg(1)}`,
    maskStem: `M ${s(lerp(p[5][0], 186, fold), lerp(p[5][1], 306, fold))} ${seg(5)} C ${s(...c1[6])} ${s(...c2[6])} ${s(lerp(p[7][0], 254, fold), lerp(p[7][1], 176, fold))}`,
    maskTail: `M ${s(lerp(p[0][0], 150, fold), lerp(p[0][1], 342, fold))} ${seg(0)} C ${s(...c1[1])} ${s(...c2[1])} ${s(lerp(p[2][0], 278, fold), lerp(p[2][1], 274, fold))}`
  }
}

export function foldAt(ms) {
  if (ms >= P3) return 1 - ease((ms - P3) / (CYCLE - P3))
  if (ms >= P2) return 1
  if (ms >= P1) return ease((ms - P1) / (P2 - P1))
  return 0
}

export function Rope({ size = 300, ms = P2 + 100, color = C.bone, id = "m" }) {
  const t = ms / 1000, pc = ms / CYCLE, fold = foldAt(ms), g = geometry(t, fold, OMEGA * t)
  const a = clamp01((fold - 0.45) / 0.45)
  const tx = 256 - 92 * Math.sin(2 * Math.PI * pc), slope = waveDy(tx, t), len = Math.hypot(slope, 1), df = ease(fold), run = 1 - df
  const ribbon = { fill: "none", stroke: color, strokeWidth: 33, strokeLinecap: "round", strokeLinejoin: "round" }
  const cut = { fill: "none", stroke: "#000", strokeWidth: 49, strokeLinecap: "round", strokeLinejoin: "round", opacity: a }
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} style={{ overflow: "visible" }}>
      <defs><mask id={"mask-" + id} maskUnits="userSpaceOnUse" x="-128" y="-128" width="768" height="768">
        <rect x="-128" y="-128" width="768" height="768" fill="#fff" /><path d={g.maskStem} style={cut} /><path d={g.maskTail} style={cut} /></mask></defs>
      <g mask={`url(#mask-${id})`}><path d={g.base} style={ribbon} /></g>
      <path d={g.stem} style={{ ...ribbon, opacity: a }} /><path d={g.tail} style={{ ...ribbon, opacity: a }} />
      <circle cx={lerp(tx + (slope / len) * 33.5, 254, df)} cy={lerp(waveY(tx, t) + (-1 / len) * 33.5, 244, df)} r="11" fill={color}
        style={{ transformBox: "fill-box", transformOrigin: "center", transform: `rotate(${run * Math.atan(slope) * 180 / Math.PI}deg) scale(${1 + run * 0.1}, ${1 - run * 0.06})` }} />
    </svg>
  )
}
