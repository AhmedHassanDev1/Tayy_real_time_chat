// One-to-one WebRTC calls. Module state (one call at a time) + signalling over the shared socket.
// Contract: docs/CALLS_CONTRACT.md. Only the UI layer reads `callVar`; everything else calls the exports below.
import { makeVar } from "@apollo/client"
import { toast } from "@/store"
import { fmt, mm } from "./format"
import { T } from "./strings"

const IDLE = { phase: "idle" } // phase: idle | outgoing | incoming | connecting | active
export const callVar = makeVar(IDLE)
export const callOnlineVar = makeVar(false)

let sock, pc, dc, local, remote, callId, role, offer, ringStop, recover, retry
let gen = 0 // bumped on every cleanup: async steps compare it to know the call they started is gone
let cands = [] // remote candidates that arrived before the remote description
let outq = [] // our candidates produced before the server gave us a call id

const tt = () => T[document.documentElement.lang === "ar" ? "ar" : "en"]
const set = p => callVar({ ...callVar(), ...p })
const send = (ev, data) => new Promise(res => {
  if (!sock) return res({ ok: false, error: "offline" })
  sock.timeout(8000).emit(ev, data, (err, ack) => res(err ? { ok: false, error: "timeout" } : ack || { ok: false }))
})
const desc = d => ({ type: d.type, sdp: d.sdp })
const ice = () => { try { const v = JSON.parse(process.env.NEXT_PUBLIC_ICE_SERVERS); if (Array.isArray(v)) return v } catch {} return [{ urls: "stun:stun.l.google.com:19302" }] }

function startRing() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), g = ctx.createGain(), o = ctx.createOscillator()
    g.gain.value = 0; o.connect(g); g.connect(ctx.destination); o.start(); ctx.resume().catch(() => {})
    const beep = () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.12, n + .05); g.gain.linearRampToValueAtTime(0, n + .5); o.frequency.setValueAtTime(440, n); o.frequency.setValueAtTime(523, n + .25) }
    beep(); const id = setInterval(beep, 1800)
    ringStop = () => { clearInterval(id); try { o.stop(); ctx.close() } catch {} }
  } catch {}
}

function cleanup() {
  gen++
  ringStop?.(); ringStop = null
  clearTimeout(recover); clearTimeout(retry); recover = retry = 0
  local?.getTracks().forEach(x => x.stop())
  if (pc) { pc.onicecandidate = pc.ontrack = pc.oniceconnectionstatechange = null; pc.close() }
  pc = dc = local = remote = callId = offer = null
  cands = []; outq = []
  callVar(IDLE)
}
const finish = text => { cleanup(); if (text) toast(text) }
const giveUp = () => { if (callId) send("call:end", { call_id: callId }); finish(tt().callFailed) }

const signal = p => (callId ? send("call:signal", { call_id: callId, ...p }) : outq.push(p))
const addCand = c => (pc?.remoteDescription ? pc.addIceCandidate(c).catch(() => {}) : cands.push(c))
const flush = () => cands.splice(0).forEach(addCand)
const sendState = () => { if (dc?.readyState === "open") dc.send(JSON.stringify({ cam: callVar().cam })) }

// Caller only: a fresh offer with new ICE credentials, relayed as a renegotiation.
async function restart() {
  if (!pc || !callId || role !== "caller" || pc.signalingState !== "stable") return
  try { await pc.setLocalDescription(await pc.createOffer({ iceRestart: true })); signal({ description: desc(pc.localDescription) }) } catch {}
}

function onIce() {
  const s = pc?.iceConnectionState
  if (s === "connected" || s === "completed") {
    clearTimeout(recover); clearTimeout(retry); recover = retry = 0
    set({ phase: "active", since: callVar().since || Date.now(), reconnecting: false })
  } else if (s === "disconnected" || s === "failed") {
    set({ reconnecting: true })
    recover = recover || setTimeout(giveUp, 30000)
    clearTimeout(retry); retry = setTimeout(restart, s === "failed" ? 0 : 2000)
  }
}

function makePc() {
  pc = new RTCPeerConnection({ iceServers: ice() })
  remote = new MediaStream()
  dc = pc.createDataChannel("ctl", { negotiated: true, id: 0 }) // camera on/off of the peer; the contract has no event for it
  dc.onopen = sendState
  dc.onmessage = e => { try { set({ peerCam: !!JSON.parse(e.data).cam }) } catch {} }
  pc.ontrack = e => remote.addTrack(e.track)
  pc.onicecandidate = e => { if (e.candidate) signal({ candidate: e.candidate.toJSON() }) }
  pc.oniceconnectionstatechange = onIce
  local.getTracks().forEach(x => pc.addTrack(x, local))
  set({ remote })
}

async function media(kind) {
  try { return await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" }) }
  catch { toast(tt().callCamDenied); return null }
}

export async function startCall(conv, kind) {
  if (!conv?._id || callVar().phase !== "idle") return
  if (!sock?.connected) return toast(tt().callUnavailable)
  const my = ++gen
  role = "caller"
  callVar({ phase: "outgoing", status: "calling", media: kind, peer: { name: conv.name, image: conv.image }, conversation_id: conv._id, mic: true, cam: kind === "video", peerCam: true })
  const s = await media(kind)
  if (my !== gen) return s?.getTracks().forEach(x => x.stop())
  if (!s) return cleanup()
  local = s; set({ local })
  try {
    makePc()
    await pc.setLocalDescription(await pc.createOffer())
    if (my !== gen) return
    const r = await send("call:invite", { conversation_id: conv._id, media: kind, offer: desc(pc.localDescription) })
    if (my !== gen) { if (r.ok) send("call:end", { call_id: r.call_id }); return } // cancelled while the invite was in flight
    if (!r.ok) return finish(r.error === "busy" ? fmt(tt().callBusy, { name: conv.name }) : tt().callUnavailable)
    callId = r.call_id; set({ id: callId, status: "ringing" })
    outq.splice(0).forEach(signal)
  } catch { if (my === gen) finish(tt().callFailed) }
}

export async function acceptCall() {
  const c = callVar()
  if (c.phase !== "incoming") return
  ringStop?.(); ringStop = null
  const my = gen
  set({ phase: "connecting" })
  const s = await media(c.media)
  if (my !== gen) return s?.getTracks().forEach(x => x.stop())
  if (!s) { send("call:decline", { call_id: c.id }); return cleanup() }
  local = s; set({ local })
  try {
    makePc()
    await pc.setRemoteDescription(offer); flush()
    await pc.setLocalDescription(await pc.createAnswer())
    if (my !== gen) return
    const r = await send("call:answer", { call_id: c.id, answer: desc(pc.localDescription) })
    if (my === gen && !r.ok) finish(tt().callUnavailable)
  } catch { if (my === gen) { send("call:end", { call_id: c.id }); finish(tt().callFailed) } }
}

export function declineCall() {
  if (callVar().phase !== "incoming") return
  send("call:decline", { call_id: callId })
  finish()
}

export function endCall() {
  const c = callVar()
  if (c.phase === "idle") return
  if (callId) send("call:end", { call_id: callId })
  finish(c.phase === "active" ? tt().callEnded : "")
}

export function toggleTrack(kind) { // "mic" | "cam"
  const on = !callVar()[kind]
  local?.[kind === "mic" ? "getAudioTracks" : "getVideoTracks"]().forEach(x => { x.enabled = on })
  set({ [kind]: on }); sendState()
}

function onIncoming(d) {
  if (callVar().phase !== "idle") return send("call:decline", { call_id: d.call_id }) // already busy
  callId = d.call_id; role = "callee"; offer = d.offer
  callVar({ phase: "incoming", id: d.call_id, media: d.media, peer: d.from, conversation_id: d.conversation_id, mic: true, cam: d.media === "video", peerCam: true })
  startRing()
}
function onAnswered(d) {
  if (d.call_id !== callId || role !== "caller" || !pc) return
  if (callVar().phase === "outgoing") set({ phase: "connecting" })
  pc.setRemoteDescription(d.answer).then(flush).catch(() => giveUp())
}
const onHandled = d => { if (d.call_id === callId && callVar().phase === "incoming") cleanup() }
async function onSignal(d) {
  if (d.call_id !== callId) return
  if (d.candidate) return addCand(d.candidate)
  if (!d.description || !pc) return
  try {
    await pc.setRemoteDescription(d.description); flush()
    if (d.description.type === "offer") { await pc.setLocalDescription(await pc.createAnswer()); signal({ description: desc(pc.localDescription) }) }
  } catch {}
}
function onEnded(d) {
  if (d.call_id !== callId) return
  const t = tt(), c = callVar()
  const miss = role === "caller" ? t.callNoAnswer : c.media === "video" ? t.callMissedVideo : t.callMissed
  finish({ ended: t.callEnded, declined: t.callDeclined, cancelled: t.callCancelled, failed: t.callFailed, missed: miss }[d.state] || t.callEnded)
}

// After a socket reconnect: tell the server we are still here, and kick media if it did not survive the gap.
async function resume() {
  if (!callId) return
  const id = callId, r = await send("call:resume", { call_id: id })
  if (id !== callId) return
  if (!r.ok && r.error !== "timeout") return finish(callVar().phase === "incoming" ? "" : tt().callFailed)
  const s = pc?.iceConnectionState
  if (r.ok && s && s !== "connected" && s !== "completed") restart()
}

// Attach the call events to the live socket; returns the detach function.
export function attach(s) {
  sock = s; callOnlineVar(s.connected)
  const h = { "call:incoming": onIncoming, "call:answered": onAnswered, "call:handled": onHandled, "call:signal": onSignal, "call:ended": onEnded }
  const up = () => { callOnlineVar(true); resume() }, down = () => callOnlineVar(false)
  const bye = () => { if (callId) s.emit("call:end", { call_id: callId }) }
  Object.entries(h).forEach(([k, f]) => s.on(k, f)); s.on("connect", up); s.on("disconnect", down)
  addEventListener("pagehide", bye)
  resume()
  return () => {
    Object.entries(h).forEach(([k, f]) => s.off(k, f)); s.off("connect", up); s.off("disconnect", down)
    removeEventListener("pagehide", bye)
    if (sock === s) { sock = null; callOnlineVar(false) }
  }
}

// ---- what a call looks like in a bubble, a list preview, or the history sheet ----
export function callInfo({ media: kind, state, duration, outgoing }, t) {
  const out = state === "ended" ? fmt(t.callDur, { d: mm(duration || 0) })
    : state === "cancelled" ? t.callCancelled
    : state === "declined" ? t.callDeclined
    : state === "failed" ? t.callFailed
    : state === "missed" ? (outgoing ? t.callNoAnswer : kind === "video" ? t.callMissedVideo : t.callMissed)
    : kind === "video" ? t.callOutVideo : t.callOutVoice
  return { text: out, icon: kind === "video" ? "video" : "phone", missed: !outgoing && state === "missed" }
}
export function formatCallMessage(message, meId, t) {
  let d = {}
  try { d = JSON.parse(message.text_content) } catch {}
  return callInfo({ ...d, outgoing: message.sender_id === meId }, t)
}

if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  window.__tayyCall = {
    get state() {
      const { local: l, remote: r, ...c } = callVar()
      return { ...c, localAudio: l?.getAudioTracks().length || 0, localVideo: l?.getVideoTracks().length || 0, remoteAudio: r?.getAudioTracks().length || 0, remoteVideo: r?.getVideoTracks().length || 0, connection: pc?.connectionState || null, ice: pc?.iceConnectionState || null, callId }
    },
    get pc() { return pc },
    restart // exercises the ICE-restart path without breaking the network
  }
}
