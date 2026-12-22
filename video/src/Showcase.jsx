import React from "react"
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { TransitionSeries, springTiming } from "@remotion/transitions"
import { fade } from "@remotion/transitions/fade"
import { slide } from "@remotion/transitions/slide"
import { wipe } from "@remotion/transitions/wipe"
import { BRAND, C, FPS } from "./lib/brand"
import { fontFamily } from "./lib/fonts"
import { Rope } from "./components/Rope"
import { Screen } from "./components/Screen"
import { Stage, Caption } from "./components/ui"
import landing from "./data/landing.json"
import login from "./data/login.json"
import realtime from "./data/realtime.json"
import group from "./data/group.json"
import voice from "./data/voice.json"
import videomsg from "./data/videomsg.json"
import callMe from "./data/call-me.json"
import callNadia from "./data/call-nadia.json"
import newgroup from "./data/newgroup.json"
import arabic from "./data/arabic.json"
import phone from "./data/m-phone.json"

const S = s => Math.round(s * FPS)
const TR = S(0.45)

// ---------- helpers ----------
const rise = (frame, fps, d, dist = 40) => { const s = spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: 36 }); return { opacity: s, transform: `translateY(${(1 - s) * dist}px)`, filter: `blur(${(1 - s) * 10}px)` } }

function Wordmark({ delay = 0, size = 150 }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  return <div style={{ ...rise(f, fps, delay), fontSize: size, fontWeight: 600, letterSpacing: "-0.035em", color: C.bone, lineHeight: 1 }}>{BRAND.name}</div>
}

// ---------- scenes ----------
function Intro() {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), t = f / fps
  const ms = Math.min(2300 + t * 1000, 5200)
  return (
    <Stage>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 0, marginTop: -20 }}>
        <Rope size={460} ms={ms} id="intro" />
        <Wordmark delay={S(2.5)} size={150} />
        <div style={{ ...rise(f, fps, S(3), 24), fontSize: 34, color: C.dim, letterSpacing: "0.005em" }}>{BRAND.tagline}</div>
      </div>
    </Stage>
  )
}

const Shot = ({ clip, meta, from, rate, kicker, title, zmax = 0.4, width = 1560 }) => (
  <Stage>
    <div style={{ position: "absolute", left: (1920 - width) / 2, top: 56 }}><Screen clip={clip} meta={meta} from={from} rate={rate} width={width} zmax={zmax} /></div>
    <Caption kicker={kicker} title={title} x={(1920 - width) / 2} y={1010} />
  </Stage>
)

function Pair({ left, right, from, rate, kicker, title, labels, zmax = 0 }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const W = 900, gap = 40, x0 = (1920 - (2 * W + gap)) / 2
  return (
    <Stage>
      {[left, right].map((s, i) => (
        <div key={i} style={{ position: "absolute", left: x0 + i * (W + gap), top: 150 }}>
          <Screen clip={s.clip} meta={s.meta} from={from + (i ? 0.066 : 0)} rate={rate} width={W} zmax={zmax} curScale={1.9} radius={16} />
          <div style={{ ...rise(f, fps, 14 + i * 6, 14), marginTop: 22, fontSize: 20, letterSpacing: "0.2em", textTransform: "uppercase", color: C.dim }}>{labels[i]}</div>
        </div>
      ))}
      <Caption kicker={kicker} title={title} x={x0} y={1010} />
    </Stage>
  )
}

function Mobile() {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const p = spring({ frame: f - 6, fps, config: { damping: 200 }, durationInFrames: 36 })
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 120 }}><Screen clip="arabic" meta={arabic} from={0.5} rate={1.1} width={1130} zmax={0.2} /></div>
      <div style={{ position: "absolute", left: 1330, top: 100 + (1 - p) * 40, opacity: p, padding: 12, borderRadius: 62, background: "#0c0c0d", border: "1.5px solid #2b2b2f", boxShadow: "0 40px 120px rgba(0,0,0,.7)" }}>
        <Screen clip="m-phone" meta={phone} from={1} rate={2.6} width={390 * 0.98} clipW={390} clipH={844} cam={false} touch radius={48} bleed />
      </div>
      <Caption kicker="Everywhere" title="English and Arabic RTL, on desktop and phone" x={130} y={900} />
    </Stage>
  )
}

const STACK = [["Next.js", "Client app"], ["GraphQL", "Apollo Server"], ["Socket.IO", "Presence, typing, calls"], ["WebRTC", "Voice and video"], ["PostgreSQL", "Messages and users"], ["Redis", "Presence state"]]
function Stack() {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  return (
    <Stage>
      <div style={{ position: "absolute", left: 180, top: 170, ...rise(f, fps, 4) , fontSize: 20, letterSpacing: "0.22em", textTransform: "uppercase", color: C.saffron, fontWeight: 500 }}>Under the hood</div>
      <div style={{ position: "absolute", left: 180, top: 215, ...rise(f, fps, 10), fontSize: 84, fontWeight: 600, letterSpacing: "-0.03em", color: C.bone, lineHeight: 1.04 }}>Built end to end.<br /><span style={{ color: C.dim }}>Tested on the server.</span></div>
      <div style={{ position: "absolute", left: 180, right: 180, top: 560, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0, borderTop: `1px solid ${C.hair}` }}>
        {STACK.map(([n, d], i) => (
          <div key={n} style={{ ...rise(f, fps, 22 + i * 7, 22), padding: "34px 0 38px", borderBottom: `1px solid ${C.hair}`, paddingLeft: i % 3 ? 40 : 0 }}>
            <div style={{ fontSize: 44, fontWeight: 500, color: C.ink, letterSpacing: "-0.02em" }}>{n}</div>
            <div style={{ fontSize: 22, color: C.dim, marginTop: 6 }}>{d}</div>
          </div>
        ))}
      </div>
    </Stage>
  )
}

function Outro() {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const ms = Math.min(4700 + (f / fps) * 800, 5600 + 0) // hold, then begin to unfold
  return (
    <Stage>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 }}>
        <div style={rise(f, fps, 0, 20)}><Rope size={340} ms={Math.min(4600 + f * 6, 5100)} id="outro" /></div>
        <Wordmark delay={10} size={120} />
        <div style={{ ...rise(f, fps, 24, 18), fontSize: 28, color: C.dim, letterSpacing: "0.02em" }}>{BRAND.repo}</div>
      </div>
    </Stage>
  )
}

// ---------- timeline ----------
const T = [
  [S(5.2), <Intro />, () => fade()],
  [S(7), <Shot clip="landing" meta={landing} from={0.8} rate={1.4} kicker="Landing" title="Try the chat before you sign up" />, () => slide({ direction: "from-right" })],
  [S(6.5), <Shot clip="login" meta={login} from={1.2} rate={1.5} kicker="Sign in" title="Secure session, then straight into the app" />, () => fade()],
  [S(8), <Shot clip="realtime" meta={realtime} from={2} rate={1.85} kicker="Real time" title="Typing, delivery and read receipts, live" zmax={0.45} />, () => slide({ direction: "from-bottom" })],
  [S(8), <Shot clip="group" meta={group} from={5.5} rate={1.9} kicker="Groups and media" title="Photo stacks and a full-screen viewer" />, () => fade()],
  [S(7), <Shot clip="voice" meta={voice} from={4.5} rate={2.6} kicker="Voice" title="Voice messages, recorded in the composer" zmax={0.5} />, () => wipe()],
  [S(4.5), <Shot clip="videomsg" meta={videomsg} from={5.4} rate={1} kicker="Video" title="Video messages play inline" zmax={0.45} />, () => fade()],
  [S(5), <Pair left={{ clip: "call-me", meta: callMe }} right={{ clip: "call-nadia", meta: callNadia }} from={17} rate={2.3} kicker="Voice calls" title="Ring, answer, talk" labels={["Caller", "Callee"]} />, () => slide({ direction: "from-right" })],
  [S(8), <Pair left={{ clip: "call-me", meta: callMe }} right={{ clip: "call-nadia", meta: callNadia }} from={41.8} rate={1.3} kicker="Video calls" title="Peer to peer over WebRTC, two real browsers" labels={["Caller", "Callee"]} />, () => fade()],
  [S(7), <Shot clip="newgroup" meta={newgroup} from={8} rate={3.1} kicker="Groups" title="Create, add members, manage admins" />, () => slide({ direction: "from-bottom" })],
  [S(7), <Mobile />, () => fade()],
  [S(5), <Stack />, () => fade()],
  [S(4.5), <Outro />, null]
]

export const SHOWCASE_FRAMES = T.reduce((a, [d]) => a + d, 0) - TR * (T.length - 1)

export function Showcase() {
  const nodes = []
  T.forEach(([d, el, tr], i) => {
    nodes.push(<TransitionSeries.Sequence key={"s" + i} durationInFrames={d}>{el}</TransitionSeries.Sequence>)
    if (tr) nodes.push(<TransitionSeries.Transition key={"t" + i} presentation={tr()} timing={springTiming({ config: { damping: 200 }, durationInFrames: TR })} />)
  })
  let at = 0
  const whooshes = T.slice(0, -1).map(([d], i) => { at += d - TR; return <Sequence key={"w" + i} from={at - 6} durationInFrames={50} layout="none"><Audio src={staticFile("audio/whoosh.wav")} volume={0.3} /></Sequence> })
  const fadeOut = f => Math.min(1, Math.max(0, (SHOWCASE_FRAMES - f) / S(4))) * Math.min(1, f / S(1.5))
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <TransitionSeries>{nodes}</TransitionSeries>
      <Audio src={staticFile("audio/music.wav")} volume={f => 0.42 * fadeOut(f)} />
      {whooshes}
    </AbsoluteFill>
  )
}

export function Thumbnail() {
  return (
    <Stage>
      <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 720, display: "flex", flexDirection: "column", justifyContent: "center", gap: 30 }}>
        <Rope size={150} ms={4900} id="thumb" />
        <div style={{ fontSize: 150, fontWeight: 600, letterSpacing: "-0.04em", color: C.bone, lineHeight: 1 }}>{BRAND.name}</div>
        <div style={{ fontSize: 40, color: C.dim, lineHeight: 1.25 }}>Real-time messaging,<br />engineered end to end.</div>
        <div style={{ marginTop: 10, fontSize: 20, letterSpacing: "0.2em", color: C.saffron, textTransform: "uppercase" }}>Chat · Voice · Video · Calls · Groups</div>
      </div>
      <div style={{ position: "absolute", left: 800, top: 130, width: 1480, borderRadius: 22, overflow: "hidden", boxShadow: "0 40px 120px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.08)" }}>
        <Img src={staticFile("img/06-group-conversation.png")} style={{ width: 1480, display: "block" }} />
      </div>
    </Stage>
  )
}
