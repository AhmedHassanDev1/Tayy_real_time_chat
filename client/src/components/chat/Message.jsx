"use client"
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { editVar, replyVar, setOverlay } from "@/store"
import { clock, fmt, mm } from "@/utils/format"
import { Avatar } from "./Avatar"
import Icon from "./Icon"
import Tick from "./Tick"
import { removeMessage, showMenu } from "./actions"
import { retryMessage, dismissFailed, aliases } from "@/utils/send"
import { copyText, focusComposer, jumpTo, quoteIcon, quoteText } from "@/utils/messages"
import { formatCallMessage, startCall } from "@/utils/call"

const openViewer = (list, i, from) => {
  const r = from.getBoundingClientRect()
  setOverlay({ viewer: { list, i, from: { left: r.left, top: r.top, width: r.width, height: r.height } } })
}

function Stack({ m, lang, t, all }) {
  const [open, setOpen] = useState(false)
  const shown = m.imgs.slice(0, 4), extra = m.imgs.length - 4, many = m.imgs.length > 1
  const time = <span className="tm"><time>{clock(m.at, lang)}</time>{m.mine && <Tick s={m.status} />}</span>
  const label = many ? fmt(t.photos, { n: m.imgs.length }) : t.photo
  const click = e => {
    const img = e.target.closest("img")
    if (!many || (open && img)) { if (img) openViewer(all, Math.max(0, all.indexOf(img.dataset.src)), img); return }
    setOpen(o => !o)
  }
  return (
    <div className={`stack ${open ? "open" : ""} n${Math.min(shown.length, 4)}`} role="button" tabIndex={0} aria-expanded={many ? open : undefined} aria-label={label} onClick={click}
      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (many) setOpen(o => !o); else openViewer(all, all.indexOf(m.imgs[0]), e.currentTarget.querySelector("img")) } }}>
      {shown.map(u => <img key={u} src={u} data-src={u} alt={t.photo} loading="lazy" draggable="false" />)}
      {extra > 0 && <span className="more">+{extra}</span>}
      {many && <span className="cnt">{label}</span>}
      {!m.text && time}
    </div>
  )
}

function Voice({ m, t }) {
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [p, setP] = useState(0)
  const [dur, setDur] = useState(0)
  const bars = useRef(null)
  if (!bars.current) { let seed = [...String(m.id)].reduce((a, c) => a + c.charCodeAt(0), 7); bars.current = Array.from({ length: 28 }, () => { seed = (seed * 9301 + 49297) % 233280; return 6 + Math.round(seed / 233280 * 20) }) }
  useEffect(() => {
    const a = ref.current
    if (!a) return
    const meta = () => { if (a.duration === Infinity) { a.currentTime = 1e101; a.ontimeupdate = () => { a.ontimeupdate = null; setDur(a.duration); a.currentTime = 0 } } else setDur(a.duration || 0) }
    a.addEventListener("loadedmetadata", meta)
    return () => a.removeEventListener("loadedmetadata", meta)
  }, [])
  const toggle = () => {
    const a = ref.current
    if (a.paused) a.play().catch(() => {}); else a.pause()
  }
  return (
    <div className={`voice ${playing ? "playing" : ""}`}>
      <audio ref={ref} src={m.audio} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setP(0) }}
        onTimeUpdate={e => { const a = e.currentTarget; if (isFinite(a.duration) && a.duration) setP(a.currentTime / a.duration) }} />
      <button type="button" className="play" aria-label={t.voiceMsg} onClick={toggle}><Icon key={playing ? "p" : "s"} n={playing ? "pause" : "play"} /></button>
      <span className="wave" aria-hidden="true">{bars.current.map((h, i) => <i key={i} className={i / bars.current.length < p ? "on" : ""} style={{ height: h, "--k": i }} />)}</span>
      <span className="vdur">{dur && isFinite(dur) ? mm(playing ? dur * (1 - p) : dur) : "0:00"}</span>
    </div>
  )
}

function Quote({ r, meId, t }) {
  const icon = quoteIcon(r.kind)
  return (
    <button type="button" className="quote" onClick={() => jumpTo(aliases[r._id] || r._id)}>
      <b dir="auto"><bdi>{r.sender_id === meId ? t.you : r.sender_name}</bdi></b>
      <span dir="auto">{icon && <Icon n={icon} />}{quoteText(r, t)}</span>
    </button>
  )
}

function CallNote({ m, conv, lang, t }) {
  const c = formatCallMessage(m.raw, m.meId, t)
  const back = () => { let media = "audio"; try { media = JSON.parse(m.raw.text_content).media === "video" ? "video" : "audio" } catch {} startCall(conv, media) }
  return (
    <div className={`msg call ${c.missed ? "missed" : ""}`} data-id={m.id} data-pos="single">
      <div className="callnote">
        <Icon n={c.icon} /><span dir="auto">{c.text}</span><time>{clock(m.at, lang)}</time>
        {conv && <button type="button" className="btn-s" onClick={back}>{t.callBack}</button>}
      </div>
    </div>
  )
}

const Message = memo(function Message({ m, pos, group, sender, memberName, conv, lang, t, all, arrive, index }) {
  const root = useRef(null)
  // our own message flies up out of the composer into its place
  useLayoutEffect(() => {
    if (!arrive || !m.mine || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const b = root.current?.querySelector(".bubble"), f = document.querySelector(".field")
    if (!b || !f) return
    const fr = f.getBoundingClientRect(), br = b.getBoundingClientRect()
    const dx = fr.left + fr.width * (lang === "ar" ? .3 : .7) - (br.left + br.width / 2), dy = fr.top + fr.height / 2 - (br.top + br.height / 2)
    b.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.55, .5)`, opacity: .1 }, { transform: "none", opacity: 1 }], { duration: 640, easing: getComputedStyle(document.documentElement).getPropertyValue("--spring") || "ease-out" })
  }, []) // eslint-disable-line
  const showName = group && !m.mine && (pos === "first" || pos === "single")
  const showAv = group && !m.mine && (pos === "last" || pos === "single")
  const meta = <span className="meta">{m.edited && <span className="ed">{t.editedTag}</span>}<time>{clock(m.at, lang)}</time>{m.mine && <Tick s={m.status} fresh />}</span>
  let body, cls = ""
  const lead = !m.deleted && (m.forwarded || m.reply) && <>
    {m.forwarded && <span className="fwd"><Icon n="forward" />{t.forwardedTag}</span>}
    {m.reply && <Quote r={m.reply} meId={m.meId} t={t} />}
  </>
  if (m.deleted) body = <p className="del"><Icon n="hide" /><bdi>{m.mine ? t.deletedMe : t.deleted}</bdi></p>
  else if (m.kind === "images") {
    cls = "stackb"
    body = <>{lead}<Stack m={m} lang={lang} t={t} all={all} />{m.text && <div className="capt"><p dir="auto">{m.text}</p>{meta}</div>}</>
  } else if (m.kind === "voice") body = <>{lead}<Voice m={m} t={t} lang={lang} />{meta}</>
  else if (m.kind === "video") body = <>{lead}<video className="vid" src={m.video} controls preload="metadata" />{m.text && <p dir="auto">{m.text}</p>}{meta}</>
  else body = <>{lead}<p dir="auto">{m.text}</p>{meta}</>

  const menu = e => {
    const mine = m.mine, raw = m.raw
    const reply = { _id: raw._id, sender_id: raw.sender_id, sender_name: m.mine ? "" : memberName || conv?.name || "", text_content: m.text || null, kind: m.kind === "images" ? "image" : m.kind === "voice" ? "audio" : m.kind }
    showMenu(e.currentTarget.closest(".msg").querySelector(".bubble"), [
      { key: "reply", icon: "reply", label: t.replyAction, run: () => { editVar(null); replyVar(reply); focusComposer() } },
      ...(m.text ? [{ key: "copy", icon: "copy", label: t.copy, run: () => copyText(m.text, t) }] : []),
      { key: "fwd", icon: "forward", label: t.forward, run: () => setOverlay({ sheet: { type: "forward", message: raw } }) },
      ...(mine && m.kind === "text" ? [{ key: "edit", icon: "pencil", label: t.editMsg, run: () => { replyVar(null); editVar({ _id: raw._id, text: m.text }); focusComposer() } }] : []),
      "-",
      { key: "me", icon: "trash", label: t.delMe, run: () => removeMessage(m.raw, mine, "for me") },
      ...(mine ? [{ key: "all", icon: "trash", danger: true, label: t.delAll, run: () => removeMessage(m.raw, mine, "everyone") }] : [])
    ])
  }
  if (m.kind === "call") return <CallNote m={m} conv={conv} lang={lang} t={t} />
  return (
    <div ref={root} className={`msg ${m.mine ? "out" : "in"} ${group && !m.mine ? "g" : ""} ${m.status === "sending" ? "sending" : ""} ${arrive && !m.mine ? "arrive" : ""} ${m.status === "failed" ? "failed" : ""}`} data-id={m.id} data-pos={pos} style={{ "--i": Math.min(index, 14) }}>
      {showName && <div className="m-name" style={{ color: `var(--n${sender.tone})` }}><bdi>{memberName}</bdi></div>}
      <div className="m-row">
        {group && !m.mine && <span className="m-av">{showAv && <Avatar user={sender.user} size={30} />}</span>}
        <div className={`bubble ${cls}`}>{body}</div>
        {!m.deleted && !m.local && <button type="button" className="m-more" aria-label={t.more} onClick={menu}><Icon n="more" /></button>}
      </div>
      {m.status === "failed" && (
        <div className="m-fail" role="alert">{t.notSent}
          <button type="button" onClick={() => retryMessage(m.item)}>{t.retry}</button>
          <button type="button" onClick={() => dismissFailed(m.id)}>{t.cancelRec}</button>
        </div>
      )}
    </div>
  )
})
export default Message
