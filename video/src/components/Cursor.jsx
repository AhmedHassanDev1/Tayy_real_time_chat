import React from "react"
import { C } from "../lib/brand"

const lerp = (a, b, k) => a + (b - a) * k
// Position of the recorded mouse at clip time t (seconds).
export function cursorAt(track, t) {
  if (!track.length) return null
  if (t <= track[0].t) return track[0]
  for (let i = 1; i < track.length; i++) if (track[i].t >= t) { const a = track[i - 1], b = track[i], k = (t - a.t) / Math.max(b.t - a.t, 1e-6); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) } }
  return track.at(-1)
}

// Arrow cursor plus click ripples, drawn in the clip's own pixel space (so it zooms with the footage).
export function Cursor({ meta, t, scale = 1, touch = false }) {
  const p = cursorAt(meta.track, t); if (!p) return null
  const ripples = meta.clicks.filter(c => t >= c.t && t < c.t + 0.6)
  return (
    <>
      {ripples.map((c, i) => { const k = (t - c.t) / 0.6; return <div key={i} style={{ position: "absolute", left: c.x, top: c.y, width: 0, height: 0 }}>
        <div style={{ position: "absolute", width: 90 * scale, height: 90 * scale, left: -45 * scale, top: -45 * scale, borderRadius: "50%", border: `${3 * scale}px solid ${C.bone}`, opacity: (1 - k) * .9, transform: `scale(${.25 + k * .9})` }} /></div> })}
      {touch
        ? <div style={{ position: "absolute", left: p.x - 22, top: p.y - 22, width: 44, height: 44, borderRadius: "50%", background: "rgba(230,224,210,.35)", border: "2px solid rgba(230,224,210,.8)" }} />
        : <svg width={34 * scale} height={34 * scale} viewBox="0 0 24 24" style={{ position: "absolute", left: p.x - 3 * scale, top: p.y - 2 * scale, filter: "drop-shadow(0 3px 6px rgba(0,0,0,.55))" }}>
            <path d="M4 2.5v17l4.6-4.3 3.1 7 2.8-1.2-3.1-6.9h6.4z" fill="#fff" stroke="#111" strokeWidth="1.5" strokeLinejoin="round" /></svg>}
    </>
  )
}
