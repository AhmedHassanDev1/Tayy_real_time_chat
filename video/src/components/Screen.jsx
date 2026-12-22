import React from "react"
import { Audio, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { C } from "../lib/brand"
import { Cursor } from "./Cursor"

const sm = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

// Auto camera: eases towards each click, then releases. A pure function of clip time, so renders are deterministic.
export function camera(meta, t, { zmax = 0.4, W = 1920, H = 1080, off = false } = {}) {
  let best = { e: 0, x: W / 2, y: H / 2 }
  if (!off) for (const c of meta.clicks) {
    const e = sm((t - (c.t - 0.9)) / 0.7) * (1 - sm((t - (c.t + 0.9)) / 0.8))
    if (e > best.e) best = { e, x: c.x, y: c.y }
  }
  const z = 1 + zmax * best.e
  const cx = Math.min(Math.max(best.x, W / 2 / z), W - W / 2 / z), cy = Math.min(Math.max(best.y, H / 2 / z), H - H / 2 / z)
  return { z, cx: W / 2 + (cx - W / 2) * best.e, cy: H / 2 + (cy - H / 2) * best.e }
}

// A recorded clip in a rounded window with the real mouse track on top and an automatic camera.
// `from` is the start second in the clip, `rate` the playback speed.
export function Screen({ clip, meta, from = 0, rate = 1, width = 1560, zmax = 0.4, cam = true, radius = 20, clipW = 1920, clipH = 1080, touch = false, curScale = 1, bleed = false, style }) {
  const frame = useCurrentFrame(), { fps } = useVideoConfig()
  const t = from + (frame / fps) * rate
  const k = width / clipW, h = clipH * k
  const { z, cx, cy } = camera(meta, t, { zmax, W: clipW, H: clipH, off: !cam })
  const intro = bleed ? 1 : spring({ frame, fps, config: { damping: 200 }, durationInFrames: 24 })
  const ticks = meta.clicks.map(c => Math.round(((c.t - from) / rate) * fps)).filter(fr => fr >= 0 && fr < 3000)
  return (
    <div style={{ width, height: h, borderRadius: radius, overflow: "hidden", position: "relative", background: C.bg, boxShadow: bleed ? "none" : "0 40px 120px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.07)", transform: `scale(${0.96 + 0.04 * intro})`, opacity: intro, ...style }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: clipW, height: clipH, transformOrigin: "0 0", transform: `translate(${width / 2 - cx * k * z}px, ${h / 2 - cy * k * z}px) scale(${k * z})` }}>
        <OffthreadVideo src={staticFile(`clips/${clip}.mp4`)} startFrom={Math.round(from * fps)} playbackRate={rate} muted style={{ width: clipW, height: clipH, display: "block" }} />
        <Cursor meta={meta} t={t} touch={touch} scale={curScale} />
      </div>
      {ticks.map((fr, i) => <Sequence key={i} from={fr} durationInFrames={8} layout="none"><Audio src={staticFile("audio/click.wav")} volume={0.3} /></Sequence>)}
    </div>
  )
}
