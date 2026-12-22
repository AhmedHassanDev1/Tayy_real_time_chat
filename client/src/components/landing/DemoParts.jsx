"use client"
import { useEffect, useRef, useState } from "react"
import { SCENES, WAVE, initials } from "./demoData"

export const I = {
  back: <path d="M15 5l-7 7 7 7" />,
  chev: <path d="M9 5l7 7-7 7" />,
  send: <path d="M21 3L3 10.5l7 2.5 2.5 7L21 3zM10 13L21 3" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chat: <path d="M12 3.5c4.7 0 8.5 3.3 8.5 7.4S16.700 18.300 12 18.300c-.8 0-1.600-.1-2.300-.3L5.500 20l.9-3.500C4.700 15.200 3.500 13.200 3.500 10.900 3.500 6.800 7.300 3.500 12 3.500z" />,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="M16 16l4.500 4.500" /></>,
  image: <><rect x="3.500" y="5" width="17" height="14" rx="3" /><circle cx="9" cy="10.500" r="1.500" /><path d="M4 17l5-4.500 4 3.500 3-2.500 4 3.500" /></>,
  mic2: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0" /></>
}
export const Ic = ({ d, cls = "" }) => <svg viewBox="0 0 24 24" className={"ic " + cls} aria-hidden="true">{d}</svg>

export const Dots = ({ lg }) => <span className={"demo-dots" + (lg ? " lg" : "")} aria-hidden="true"><i /><i /><i /></span>

export function Av({ name, ci = 0, s = 44, online, group, members, ring }) {
  const style = { "--s": s + "px", "--ring": ring || "var(--d1)" }
  return (
    <span className="demo-av" style={style} aria-hidden="true">
      <span className="demo-av-in">
        {group
          ? members.slice(0, 3).map((x, i) => <b key={i} style={{ background: `var(--g${x.ci})`, color: `var(--f${x.ci})` }}>{s > 30 ? initials(x.n)[0] : ""}</b>)
          : <b style={{ background: `var(--g${ci})`, color: `var(--f${ci})` }}>{initials(name)}</b>}
      </span>
      {online && <span className="demo-dot" />}
    </span>
  )
}

export function Photo({ s = 0, className = "" }) {
  const c = SCENES[s % SCENES.length], v = s % 3
  const back = ["M0 84L34 44 58 66 92 34 130 70 160 52V120H0z", "M0 78L40 56 76 74 118 40 160 70V120H0z", "M0 90C30 56 54 60 80 76 104 92 130 50 160 66V120H0z"][v]
  const front = ["M0 102L30 80 62 98 96 74 132 96 160 84V120H0z", "M0 100C36 80 64 96 96 84 124 74 144 90 160 86V120H0z", "M0 104L40 88 78 102 120 82 160 98V120H0z"][v]
  return (
    <svg className={"demo-photo " + className} viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="160" height="120" fill={c.sky} />
      <circle cx={c.sx} cy="34" r="11" fill={c.sun} />
      <path d={back} fill={c.a} />
      <path d={front} fill={c.b} />
      <rect y="108" width="160" height="12" fill={c.g} />
    </svg>
  )
}

const rank = { clock: -1, sent: 0, delivered: 1, read: 2 }
export function Ticks({ st }) {
  if (!st) return null
  return (
    <span className="demo-ticks" data-st={st}>
      <svg viewBox="0 0 24 24" className="demo-tick" aria-hidden="true">
        {st === "clock"
          ? <><circle cx="12" cy="12" r="8" /><path d="M12 7.500V12l3 2" /></>
          : rank[st] === 0 ? <path d="M5 13l4 4L19 7" /> : <path d="M1.500 13l4 4L15 7M9.500 15.500l1.500 1.500L21.500 7" />}
      </svg>
    </span>
  )
}
export { rank }

export function Stack({ m, label, toggle, onOpen }) {
  const [open, setOpen] = useState(false)
  const n = Math.min(m.n, 4)
  return (
    <div className="demo-stack" data-open={open}>
      {Array.from({ length: n }, (_, k) => (
        <button key={k} type="button" className="demo-ph" tabIndex={open ? 0 : -1} aria-hidden={!open} aria-label={`${k + 1} / ${m.n}`}
          style={{ "--k": k, "--z": n - k, "--c": k % 2, "--r": k >> 1 }} onClick={() => (open ? onOpen(k) : setOpen(true))}>
          <Photo s={m.s + k} />
        </button>
      ))}
      <button type="button" className="demo-count" aria-expanded={open} aria-label={toggle} onClick={() => setOpen(o => !o)}>{label}</button>
    </div>
  )
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`
export function Voice({ dur, mine, label }) {
  const [p, setP] = useState(0)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setP(x => {
      if (x + 0.1 / dur >= 1) { setOn(false); return 0 }
      return x + 0.1 / dur
    }), 100)
    return () => clearInterval(id)
  }, [on, dur])
  const done = Math.round(p * WAVE.length)
  return (
    <div className="demo-voice" data-mine={mine}>
      <button type="button" className="demo-play" aria-label={label} aria-pressed={on} onClick={() => setOn(v => !v)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{on ? <path d="M8 5v14M16 5v14" className="stk" /> : <path d="M8 5.500v13l11-6.500z" />}</svg>
      </button>
      <span className="demo-wave" aria-hidden="true">
        {WAVE.map((h, i) => <i key={i} data-on={i < done} style={{ height: h + "%" }} />)}
      </span>
      <span className="demo-dur">{fmt(on || p ? dur * p : dur)}</span>
    </div>
  )
}

// Mini full-screen viewer. Esc closes, arrows page (flipped in RTL), focus returns to the opener.
export function Viewer({ v, rtl, D, onClose, onGo }) {
  const root = useRef(null)
  useEffect(() => {
    const prev = document.activeElement
    root.current?.querySelector("[data-first]")?.focus({ preventScroll: true })
    return () => prev?.isConnected && prev.focus?.({ preventScroll: true })
  }, [])
  const go = d => onGo(Math.min(v.n - 1, Math.max(0, v.i + d)))
  const key = e => {
    if (e.key === "Escape") { e.stopPropagation(); onClose() }
    else if (e.key === "ArrowRight") go(rtl ? -1 : 1)
    else if (e.key === "ArrowLeft") go(rtl ? 1 : -1)
  }
  return (
    <div className="demo-viewer" role="dialog" aria-modal="true" aria-label={D.viewer} ref={root} onKeyDown={key}>
      <div className="demo-v-top">
        <span>{D.of(v.i + 1, v.n)}</span>
        <button type="button" data-first className="demo-iconbtn" aria-label={D.close} onClick={onClose}><Ic d={I.close} /></button>
      </div>
      <div className="demo-v-stage">
        <div className="demo-v-ph" key={v.i}><Photo s={v.s + v.i} /></div>
        <button type="button" className="demo-iconbtn demo-v-nav prev" aria-label={D.prev} disabled={v.i === 0} onClick={() => go(-1)}><Ic d={I.back} cls="flip" /></button>
        <button type="button" className="demo-iconbtn demo-v-nav next" aria-label={D.next} disabled={v.i === v.n - 1} onClick={() => go(1)}><Ic d={I.chev} cls="flip" /></button>
      </div>
      <div className="demo-v-strip">
        {Array.from({ length: v.n }, (_, k) => (
          <button key={k} type="button" aria-label={`${k + 1} / ${v.n}`} aria-current={k === v.i} onClick={() => onGo(k)}><Photo s={v.s + k} /></button>
        ))}
      </div>
    </div>
  )
}
