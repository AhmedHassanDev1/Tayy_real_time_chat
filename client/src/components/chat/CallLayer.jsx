"use client"
import { useEffect, useRef, useState } from "react"
import { useT } from "@/hooks/chat"
import useCall from "@/hooks/useCall"
import { acceptCall, declineCall, endCall, toggleTrack } from "@/utils/call"
import { mm } from "@/utils/format"
import { Avatar } from "./Avatar"
import Icon from "./Icon"

const Btn = ({ kind = "", icon, label, onClick, ...p }) => (
  <button type="button" className={`call-btn ${kind}`} aria-label={label} title={label} onClick={onClick} {...p}><Icon n={icon} /></button>
)
const bind = stream => el => { if (el && stream && el.srcObject !== stream) { el.srcObject = stream; el.play?.().catch(() => {}) } }

function Incoming({ c, t }) {
  const video = c.media === "video"
  const label = video ? t.callIncomingVideo : t.callIncomingVoice
  useEffect(() => {
    const o = document.title
    document.title = `${label} · ${c.peer?.name || ""}`
    return () => { document.title = o }
  }, [label, c.peer?.name])
  return (
    <div className="call-in" role="alertdialog" aria-label={label}>
      <Avatar user={c.peer} size={48} />
      <span className="who"><b dir="auto">{c.peer?.name}</b><span>{label}</span></span>
      <Btn kind="dec" icon="hangup" label={t.callDecline} onClick={declineCall} />
      <Btn kind="acc" icon={video ? "video" : "phone"} label={t.callAccept} onClick={acceptCall} autoFocus />
    </div>
  )
}

function Screen({ c, t }) {
  const root = useRef(null)
  const [sec, setSec] = useState(0)
  const video = c.media === "video"
  const live = video && c.phase === "active" && c.peerCam
  useEffect(() => {
    if (!c.since) return
    const tick = () => setSec(Math.floor((Date.now() - c.since) / 1000))
    tick(); const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [c.since])
  useEffect(() => { root.current?.querySelector(".end")?.focus() }, [])
  // keep Tab inside the call screen while it covers the app
  const trap = e => {
    if (e.key !== "Tab") return
    const f = [...root.current.querySelectorAll("button")], i = f.indexOf(document.activeElement)
    f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length].focus()
    e.preventDefault()
  }
  const steady = c.phase === "active" && !c.reconnecting
  const status = c.reconnecting ? t.callReconnecting : c.phase === "active" ? mm(sec) : c.phase === "connecting" ? t.callConnecting : c.status === "ringing" ? t.callRinging : t.callCalling
  return (
    <section ref={root} className={`call-screen ${live ? "live" : ""}`} data-ring={!steady || undefined} role="dialog" aria-modal="true" aria-label={c.peer?.name} onKeyDown={trap}>
      <video className="call-remote" ref={bind(c.remote)} autoPlay playsInline hidden={!video} />
      <div className="call-stage">
        <Avatar user={c.peer} size={132} />
        <b className="call-name" dir="auto">{c.peer?.name}</b>
        <p className="call-st" role={steady ? undefined : "status"}>{status}</p>
        <div className="call-chips">
          {!c.mic && <span className="call-chip">{t.callYouMuted}</span>}
          {video && c.phase === "active" && !c.peerCam && <span className="call-chip">{t.callPeerCamOff}</span>}
        </div>
      </div>
      {video && c.cam && <video className="call-pip" ref={bind(c.local)} autoPlay playsInline muted />}
      <div className="call-bar">
        <Btn kind={c.mic ? "" : "off"} icon={c.mic ? "mic" : "micoff"} label={c.mic ? t.callMicOff : t.callMicOn} onClick={() => toggleTrack("mic")} />
        {video && <Btn kind={c.cam ? "" : "off"} icon={c.cam ? "video" : "videooff"} label={c.cam ? t.callCamOff : t.callCamOn} onClick={() => toggleTrack("cam")} />}
        <Btn kind="end" icon="hangup" label={t.callEnd} onClick={endCall} />
      </div>
    </section>
  )
}

export default function CallLayer() {
  const { t } = useT()
  const c = useCall()
  useEffect(() => () => endCall(), []) // leaving the chat screen drops the call
  if (c.phase === "idle") return null
  return c.phase === "incoming" ? <Incoming c={c} t={t} /> : <Screen c={c} t={t} />
}
