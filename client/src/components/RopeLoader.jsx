"use client"
import { useEffect, useRef } from "react"
import { ROPE } from "./ropeData"

const parse = s => s.split(" ").map(p => p.split(",").map(Number))
const STRANDS = ["A", "B", "C"].map(k => parse(ROPE[k]))
const C = 256, R = 230, T = 2.9, REST = 0.4, WIND = 1.0

// 0 at rest, 1 fully wound. Winds up smoothly, then the rope springs back and settles on the exact logo.
function twist(time) {
  const t = time % T
  if (t < REST) return 0
  if (t < REST + WIND) { const u = (t - REST) / WIND; return u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2 }
  const u = (t - REST - WIND) / (T - REST - WIND)
  return Math.exp(-4.2 * u) * Math.cos(Math.PI * 2.3 * u) * (1 - u ** 6)
}

// The Tayy mark as a loading indicator: the rope winds up like a wrung cord, then unwinds back into the logo.
export default function RopeLoader({ size = 120 }) {
  const lines = useRef([])
  const dot = useRef(null)

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    let raf, t0
    const place = (x, y, k, tau, wave) => {
      const dx = x - C, dy = y - C, r = Math.min(Math.hypot(dx, dy), R), f = 1 - r / R
      const a = tau * 1.05 * f ** 1.1, s = 1 - 0.17 * tau * f, cos = Math.cos(a), sin = Math.sin(a)
      const nx = (dx * cos - dy * sin) * s, ny = (dx * sin + dy * cos) * s
      const l = Math.hypot(nx, ny) || 1
      return [C + nx + (nx / l) * wave, C + ny + (ny / l) * wave]
    }
    const frame = now => {
      t0 ??= now
      const time = (now - t0) / 1000, tau = reduce ? 0 : twist(time)
      STRANDS.forEach((pts, si) => {
        const out = pts.map(([x, y], i) => place(x, y, i, tau, 3.5 * tau * Math.sin(i * .3 + si - time * 6)).map(v => v.toFixed(1)).join(",")).join(" ")
        lines.current[si]?.setAttribute("points", out)
      })
      const [dx, dy, dr] = ROPE.dot, [px, py] = place(dx, dy, 0, tau, 0)
      dot.current?.setAttribute("cx", px.toFixed(1)); dot.current?.setAttribute("cy", py.toFixed(1))
      dot.current?.setAttribute("r", (dr * (1 + 0.35 * Math.abs(tau))).toFixed(1))
      if (!reduce) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <svg className="rope" viewBox="0 0 512 512" width={size} height={size} role="img" aria-label="Loading" fill="none" stroke="currentColor" strokeWidth="32" strokeLinejoin="round" strokeLinecap="butt">
      {STRANDS.map((pts, i) => <polyline key={i} ref={el => (lines.current[i] = el)} points={pts.map(p => p.join(",")).join(" ")} />)}
      <circle ref={dot} cx={ROPE.dot[0]} cy={ROPE.dot[1]} r={ROPE.dot[2]} fill="currentColor" stroke="none" />
    </svg>
  )
}
