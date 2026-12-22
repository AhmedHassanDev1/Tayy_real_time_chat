"use client"
import { useEffect, useRef } from "react"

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
const ease = bez(0.65, 0, 0.35, 1)
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a, b, t) => a + (b - a) * t

const LOGO = {
  p: [[132, 337], [225, 321], [322, 258], [372, 314], [288, 369], [186, 324], [207, 244], [262, 142], [222, 100], [184, 150], [184, 252]],
  c1: [[162, 349], [254, 297], [358, 254], [370, 348], [242, 369], [176, 304], [232, 212], [262, 113], [201, 100], [184, 188]],
  c2: [[196, 344], [284, 266], [374, 282], [338, 369], [204, 352], [183, 276], [262, 176], [243, 100], [184, 115], [184, 224]]
}
const CYCLE = 7000, P1 = 3000, P2 = 4400, P3 = 5600
const OMEGA = (2 * Math.PI * 11) / 7, K = 0.036, AMP = 22, BASE = 252, X0 = 44, DX = 42.4
const waveY = (x, t) => BASE + AMP * Math.sin(K * x + OMEGA * t)
const waveDy = (x, t) => AMP * K * Math.cos(K * x + OMEGA * t)
const s = (x, y) => x.toFixed(2) + " " + y.toFixed(2)

function geometry(t, fold, ripple) {
  const wp = [], w1 = [], w2 = []
  for (let i = 0; i <= 10; i++) { const x = X0 + i * DX; wp.push([x, waveY(x, t)]) }
  for (let i = 0; i < 10; i++) {
    const [x0, y0] = wp[i], [x1, y1] = wp[i + 1], h = DX / 3
    w1.push([x0 + h, y0 + h * waveDy(x0, t)])
    w2.push([x1 - h, y1 - h * waveDy(x1, t)])
  }
  const mix = (w, l, ph) => [
    lerp(w[0], l[0] + Math.cos(ripple - ph) * 1.4 * fold, fold),
    lerp(w[1], l[1] + Math.sin(ripple - ph) * 2.2 * fold, fold)
  ]
  const p = wp.map((w, i) => mix(w, LOGO.p[i], i * 0.55))
  const c1 = w1.map((w, i) => mix(w, LOGO.c1[i], (i + 0.5) * 0.55))
  const c2 = w2.map((w, i) => mix(w, LOGO.c2[i], (i + 0.5) * 0.55))
  const seg = i => `C ${s(...c1[i])} ${s(...c2[i])} ${s(...p[i + 1])}`
  let base = "M " + s(...p[0])
  for (let i = 0; i < 10; i++) base += " " + seg(i)
  return {
    base,
    stem: `M ${s(...p[5])} ${seg(5)} ${seg(6)}`,
    tail: `M ${s(...p[0])} ${seg(0)} ${seg(1)}`,
    maskStem: `M ${s(lerp(p[5][0], 186, fold), lerp(p[5][1], 306, fold))} ${seg(5)} C ${s(...c1[6])} ${s(...c2[6])} ${s(lerp(p[7][0], 254, fold), lerp(p[7][1], 176, fold))}`,
    maskTail: `M ${s(lerp(p[0][0], 150, fold), lerp(p[0][1], 342, fold))} ${seg(0)} C ${s(...c1[1])} ${s(...c2[1])} ${s(lerp(p[2][0], 278, fold), lerp(p[2][1], 274, fold))}`
  }
}

// The Tayy mark as a loading indicator: an endless wave track that folds into the logo and back.
export default function RopeLoader({ size = 120 }) {
  const el = useRef({})
  const set = (k) => (n) => { el.current[k] = n }

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    let raf, t0
    const draw = (cycleMs) => {
      const t = cycleMs / 1000, pc = cycleMs / CYCLE
      let fold = 0
      if (cycleMs >= P3) fold = 1 - ease((cycleMs - P3) / (CYCLE - P3))
      else if (cycleMs >= P2) fold = 1
      else if (cycleMs >= P1) fold = ease((cycleMs - P1) / (P2 - P1))
      const g = geometry(t, fold, OMEGA * t), e = el.current
      if (!e.base || !e.dot) return // refs detach before the effect cleanup cancels the frame
      e.base.setAttribute("d", g.base)
      e.stem.setAttribute("d", g.stem)
      e.tail.setAttribute("d", g.tail)
      e.mStem.setAttribute("d", g.maskStem)
      e.mTail.setAttribute("d", g.maskTail)
      const a = clamp01((fold - 0.45) / 0.45).toFixed(3)
      for (const k of ["mStem", "mTail", "stem", "tail"]) e[k].style.opacity = a

      const tx = 256 - 92 * Math.sin(2 * Math.PI * pc), slope = waveDy(tx, t), len = Math.hypot(slope, 1), off = 33.5
      const df = ease(fold), run = 1 - df
      e.dot.setAttribute("cx", lerp(tx + (slope / len) * off, 254, df).toFixed(2))
      e.dot.setAttribute("cy", lerp(waveY(tx, t) + (-1 / len) * off, 244, df).toFixed(2))
      e.dot.style.transform = `rotate(${(run * Math.atan(slope) * 180 / Math.PI).toFixed(2)}deg) scale(${(1 + run * 0.1).toFixed(3)}, ${(1 - run * 0.06).toFixed(3)})`
    }
    if (reduce) { draw(P2 + 100); return }
    const frame = now => { t0 ??= now; draw((now - t0) % CYCLE); raf = requestAnimationFrame(frame) }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const ribbon = { fill: "none", stroke: "#F0EBE1", strokeWidth: 33, strokeLinecap: "round", strokeLinejoin: "round" }
  const cut = { fill: "none", stroke: "#000", strokeWidth: 49, strokeLinecap: "round", strokeLinejoin: "round" }
  return (
    <svg className="rope" viewBox="0 0 512 512" width={size} height={size} role="img" aria-label="Loading" style={{ overflow: "visible" }}>
      <defs>
        <mask id="tayy-crossing-mask" maskUnits="userSpaceOnUse" x="-128" y="-128" width="768" height="768">
          <rect x="-128" y="-128" width="768" height="768" fill="#fff" />
          <path ref={set("mStem")} style={cut} />
          <path ref={set("mTail")} style={cut} />
        </mask>
      </defs>
      <g mask="url(#tayy-crossing-mask)"><path ref={set("base")} style={ribbon} /></g>
      <path ref={set("stem")} style={ribbon} />
      <path ref={set("tail")} style={ribbon} />
      <circle ref={set("dot")} cx="254" cy="244" r="11" fill="#F0EBE1" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      <text x="256" y="464" textAnchor="middle" fill="#F0EBE1" style={{ fontFamily: "var(--font-outfit), system-ui, sans-serif", fontWeight: 500, fontSize: 36, letterSpacing: "0.015em" }}>Tayy</text>
    </svg>
  )
}
