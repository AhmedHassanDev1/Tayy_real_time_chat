"use client"
import { useReactiveVar } from "@apollo/client"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { socketVar, typingVar } from "@/store"
import { useThread } from "@/hooks/useThread"
import { useMe, useOutbox, useRecording, useT } from "@/hooks/chat"
import { dayDiff, dayLabel, fmt, tone, ts } from "@/utils/format"
import { Avatar } from "./Avatar"
import Icon from "./Icon"
import Message from "./Message"
import { markConversationRead } from "@/hooks/useRealtime"
import { aliases } from "@/utils/send"

const sameRun = (a, b) => a && b && a.from === b.from && dayDiff(a.at) === dayDiff(b.at) && Math.abs(b.at - a.at) < 5 * 6e4 && a.deleted === b.deleted && a.kind !== "voice" && b.kind !== "voice" && a.kind !== "call" && b.kind !== "call"

export function toView(m, meId) {
  const media = m.media || []
  const deleted = m.Status === "deleted"
  const first = media[0]?.type || ""
  const mine = m.sender_id === meId
  const kind = m.type === "call" ? "call" : first.startsWith("image") ? "images" : first.startsWith("audio") ? "voice" : first.startsWith("video") ? "video" : "text"
  return {
    id: aliases[m._id] || m._id, from: m.sender_id, mine, at: ts(m.createdAt), deleted, kind, text: m.text_content || "",
    imgs: kind === "images" ? media.map(x => x.url) : [], audio: kind === "voice" ? media[0].url : null, video: kind === "video" ? media[0].url : null,
    status: mine ? m.receipt || "sent" : null, raw: m, meId, edited: !!m.edited, forwarded: !!m.forwarded, reply: m.reply_to || null
  }
}
const outView = (o, meId) => ({
  id: o.clientId, from: meId, mine: true, at: o.createdAt, deleted: false, local: o.status === "sending", item: o,
  kind: o.kind === "voice" ? "voice" : o.files.length ? "images" : "text", text: o.text || "",
  imgs: o.files.map(f => f.url), audio: o.kind === "voice" ? o.files[0].url : null, status: o.status, meId, reply: o.reply || null
})

export default function MessageList({ convId, conv, person, outKey }) {
  const { t, lang } = useT()
  const me = useMe()
  const { messages, fetchMore, loading, hasMore, setHasMore } = useThread(convId)
  const outbox = useOutbox(outKey)
  const typingIds = useReactiveVar(typingVar)[convId] || []
  const scRef = useRef(null)
  const stick = useRef(true)
  const seen = useRef(new Set())
  const firstLoad = useRef(true)
  const [unseen, setUnseen] = useState(0)
  const [far, setFar] = useState(false)
  const [opening, setOpening] = useState(true)
  const lastCount = useRef(0)
  const [typ, setTyp] = useState({ show: false, leaving: false })

  const members = useMemo(() => {
    const map = new Map()
    ;(conv?.members || []).forEach(u => map.set(u._id, u))
    return map
  }, [conv])
  const views = useMemo(() => {
    const real = messages.map(m => toView(m, me._id)), seen = new Set(real.map(v => v.id))
    return [...real, ...outbox.map(o => outView(o, me._id)).filter(v => !seen.has(v.id))]
  }, [messages, outbox, me._id])
  const all = useMemo(() => views.filter(v => !v.deleted && v.kind === "images").flatMap(v => v.imgs), [views])

  useEffect(() => { // new conversation opened
    seen.current = new Set(); firstLoad.current = true; stick.current = true; lastCount.current = 0
    setUnseen(0); setOpening(true); setHasMore(true)
    const id = setTimeout(() => setOpening(false), 900)
    return () => clearTimeout(id)
  }, [convId, outKey, setHasMore])

  // keep the newest message in view unless the reader scrolled up
  useLayoutEffect(() => {
    const sc = scRef.current
    if (!sc) return
    if (stick.current) {
      if (lastCount.current && views.length > lastCount.current && !matchMedia("(prefers-reduced-motion: reduce)").matches) sc.scrollTo({ top: sc.scrollHeight, behavior: "smooth" })
      else sc.scrollTop = sc.scrollHeight
    }
    else if (views.length > lastCount.current && views.at(-1) && !views.at(-1).mine && lastCount.current) setUnseen(n => n + 1)
    lastCount.current = views.length
  }, [views, typingIds.length])
  // the typing bubble leaves with an animation instead of vanishing
  useEffect(() => {
    if (typingIds.length) { setTyp({ show: true, leaving: false }); return }
    setTyp(s => (s.show ? { show: true, leaving: true } : s))
    const id = setTimeout(() => setTyp({ show: false, leaving: false }), 260)
    return () => clearTimeout(id)
  }, [typingIds.length])
  const restick = () => { const sc = scRef.current; if (sc && stick.current) sc.scrollTop = sc.scrollHeight }
  useEffect(() => { document.fonts?.ready.then(restick) }, [])

  const onScroll = async e => {
    const sc = e.currentTarget
    const dist = sc.scrollHeight - sc.scrollTop - sc.clientHeight
    stick.current = dist < 140
    if (stick.current) { setUnseen(0) }
    setFar(dist > 260)
    if (sc.scrollTop < 120 && hasMore && !loading && messages.length) {
      const before = sc.scrollHeight
      const r = await fetchMore()
      requestAnimationFrame(() => { sc.scrollTop += sc.scrollHeight - before })
      return r
    }
  }
  // reading a thread that is on screen marks it read
  useEffect(() => {
    const on = () => { if (!document.hidden && convId) markConversationRead(convId) }
    document.addEventListener("visibilitychange", on)
    return () => document.removeEventListener("visibilitychange", on)
  }, [convId])

  let n = 0
  const items = []
  views.forEach((v, i) => {
    const prev = views[i - 1], next = views[i + 1]
    if (!prev || dayDiff(prev.at) !== dayDiff(v.at)) items.push(<div key={`d${v.at}-${i}`} className="day" style={{ "--i": Math.min(n++, 14) }}>{dayLabel(v.at, lang, t)}</div>)
    const p = sameRun(prev, v), nx = sameRun(v, next)
    const pos = !p && !nx ? "single" : !p ? "first" : !nx ? "last" : "mid"
    const u = members.get(v.from)
    const isNew = !firstLoad.current && !seen.current.has(v.id)
    items.push(<Message key={v.id} m={v} pos={pos} group={conv?.type === "group"} conv={conv} lang={lang} t={t} all={all} index={n++} arrive={isNew && !opening}
      sender={{ tone: tone(u?.name), user: u || { name: "" } }} memberName={u?.name || ""} />)
  })
  useEffect(() => { views.forEach(v => seen.current.add(v.id)); if (messages.length || !loading) firstLoad.current = false })

  const recording = useRecording(convId, typingIds)
  const typer = typingIds[0] && conv?.type === "group" ? members.get(typingIds[0]) : null
  const empty = !views.length && !loading
  return (
    <>
      <div className={`scroll ${opening ? "opening" : ""}`} id="scroll" ref={scRef} role="log" aria-live="polite" onScroll={onScroll} onLoad={restick} onLoadCapture={restick}>
        {hasMore && messages.length >= 30 && <div className="empty-s hist" aria-hidden="true"><span>{t.loading}</span></div>}
        {empty && <div className="empty-s" style={{ margin: "auto" }}><b>{t.noMsgs}</b><span>{fmt(t.noMsgsD, { name: conv?.name || person?.name || "" })}</span></div>}
        {items}
        {typ.show && (
          <div className={`typ-row ${typ.leaving ? "leaving" : ""}`} aria-hidden="true">
            {conv?.type === "group" && <span className="m-av"><Avatar user={typer || { name: "" }} size={30} /></span>}
            <div className={`typ-b ${recording ? "rec" : ""}`}>{recording ? <span className="rec-b" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span> : <><i /><i /><i /></>}</div>
          </div>
        )}
      </div>
      <button className={`jump ${far ? "show" : ""}`} type="button" aria-label={t.jump}
        onClick={() => { const s = scRef.current; s.scrollTo({ top: s.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) }}>
        {unseen > 0 && <span className="badge">{unseen}</span>}
        <Icon n="back" style={{ transform: "rotate(-90deg)" }} />
      </button>
    </>
  )
}
