import React from "react"
import { interpolate, spring, useCurrentFrame, useVideoConfig, AbsoluteFill } from "remotion"
import { C } from "../lib/brand"
import { fontFamily } from "../lib/fonts"

export const Stage = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 50% 38%, #151517 0%, ${C.bg} 70%)`, fontFamily, color: C.ink }}>{children}</AbsoluteFill>
)

// Small kicker + one line, bottom-left under the window. Words rise in one by one.
export function Caption({ kicker, title, x = 180, y = 1000 }) {
  const frame = useCurrentFrame(), { fps } = useVideoConfig()
  const rise = (d) => { const s = spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: 28 }); return { opacity: s, transform: `translateY(${(1 - s) * 18}px)` } }
  return (
    <div style={{ position: "absolute", left: x, bottom: 1080 - y - 36, display: "flex", alignItems: "baseline", gap: 22 }}>
      <span style={{ ...rise(6), fontSize: 20, letterSpacing: "0.22em", textTransform: "uppercase", color: C.saffron, fontWeight: 500 }}>{kicker}</span>
      <span style={{ ...rise(12), fontSize: 38, fontWeight: 500, letterSpacing: "-0.01em", color: C.bone }}>{title}</span>
    </div>
  )
}

export const Fade = ({ children, inF = 12, outF = 12, dur }) => {
  const f = useCurrentFrame()
  const o = Math.min(interpolate(f, [0, inF], [0, 1], { extrapolateRight: "clamp" }), dur ? interpolate(f, [dur - outF, dur], [1, 0], { extrapolateLeft: "clamp" }) : 1)
  return <div style={{ position: "absolute", inset: 0, opacity: o }}>{children}</div>
}
