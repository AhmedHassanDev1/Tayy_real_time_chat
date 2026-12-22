"use client"
import { useLazyQuery, useReactiveVar } from "@apollo/client"
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { activeVar, searchVar, setOverlay, typingVar } from "@/store"
import { searchMessagesQuery, searchQuery } from "@/graphql/queries"
import { useConversations, useMe, useRecording, useT } from "@/hooks/chat"
import { fmt, listTime, ts } from "@/utils/format"
import { Avatar, ConvAvatar } from "./Avatar"
import Icon from "./Icon"
import Tick from "./Tick"
import { conversationMenu, openConversation, openPerson, openSettings } from "./actions"
import { formatCallMessage } from "@/utils/call"

const preview = (c, meId, typing, t, rec) => {
  if (typing.length) return { typing: true, node: <><span className="typing" aria-hidden="true"><i /><i /><i /></span><span>{rec ? t.recAudio : t.typing}</span></> }
  const m = c.last_message
  if (!m) return { node: <span>{t.noMsgs}</span> }
  const mine = m.sender_id === meId
  const media = m.media || []
  let body
  if (m.Status === "deleted") body = <span dir="auto">{mine ? t.deletedMe : t.deleted}</span>
  else if (m.type === "call") { const f = formatCallMessage(m, meId, t); body = <><Icon n={f.icon} /><span dir="auto" className={f.missed ? "missed" : ""}>{f.text}</span></> }
  else if (media[0]?.type?.startsWith("image")) body = <><Icon n="camera" /><span dir="auto">{m.text_content || (media.length > 1 ? fmt(t.photos, { n: media.length }) : t.photo)}</span></>
  else if (media[0]?.type?.startsWith("audio")) body = <><Icon n="mic" /><span dir="auto">{t.voiceMsg}</span></>
  else if (media[0]?.type?.startsWith("video")) body = <><Icon n="camera" /><span dir="auto">{m.text_content || t.video}</span></>
  else body = <span dir="auto">{m.text_content}</span>
  let lead = null
  if (mine) lead = c.type === "group" ? <span className="by">{t.you}:</span> : <Tick s={m.receipt || "sent"} />
  else if (c.type === "group") lead = <span className="by"><bdi>{(c.members || []).find(x => x._id === m.sender_id)?.name || ""}:</bdi></span>
  return { node: <>{lead}{body}</> }
}

const Row = memo(function Row({ c, meId, active, lang, t }) {
  const typing = useReactiveVar(typingVar)[c._id] || []
  const p = preview(c, meId, typing, t, useRecording(c._id, typing))
  const unr = (c.unread_count > 0 || c.marked_unread) && !active
  const press = useRef({ timer: 0, fired: false })
  const hold = e => { const { clientX: x, clientY: y } = e.touches[0]; clearTimeout(press.current.timer); press.current.timer = setTimeout(() => { press.current.fired = true; setTimeout(() => { press.current.fired = false }, 500); conversationMenu({ clientX: x, clientY: y }, c, t) }, 500) }
  const release = () => clearTimeout(press.current.timer)
  const lastId = c.last_message?._id, prev = useRef(lastId)
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    if (prev.current && prev.current !== lastId) { setFlash(true); const id = setTimeout(() => setFlash(false), 1700); prev.current = lastId; return () => clearTimeout(id) }
    prev.current = lastId
  }, [lastId])
  return (
    <li>
      <button className={`row ${unr ? "unr" : ""} ${c.muted ? "muted" : ""} ${flash ? "flash" : ""}`} data-id={c._id} aria-current={active ? "true" : undefined}
        onClick={() => { if (!press.current.fired) openConversation(c._id) }}
        onContextMenu={e => { e.preventDefault(); conversationMenu(e, c, t) }}
        onTouchStart={hold} onTouchEnd={release} onTouchMove={release} onTouchCancel={release}>
        <ConvAvatar conv={c} />
        <span className="who">
          <span className="nm" dir="auto">{c.name}</span>
          <span className={`pv ${p.typing ? "typ" : ""}`}>{p.node}</span>
        </span>
        <span className="end">
          {c.last_message && <time>{listTime(ts(c.last_message.createdAt), lang, t)}</time>}
          {(unr || c.pinned || c.muted) && (
            <span className="mk">
              {c.muted && <Icon n="belloff" label={t.mutedTag} />}
              {c.pinned && <Icon n="pin" label={t.pinnedTag} />}
              {unr && (c.unread_count > 0
                ? <span className="badge" key={c.unread_count} aria-label={`${c.unread_count}`}>{c.unread_count > 99 ? "99+" : c.unread_count}</span>
                : <span className="badge dot" aria-label={t.unread} />)}
            </span>
          )}
        </span>
      </button>
    </li>
  )
})

export default function SidePanel() {
  const { t, lang, setLang } = useT()
  const me = useMe()
  const a = useReactiveVar(activeVar)
  const q = useReactiveVar(searchVar)
  const { list, archived, loading, error, fetchMore, refetch } = useConversations()
  const [tab, setTab] = useState("all")
  const [more, setMore] = useState(true)
  const [intro, setIntro] = useState(false)
  const listRef = useRef(null)
  const tops = useRef(new Map())
  const introDone = useRef(false)

  const isUnread = c => c.unread_count > 0 || c.marked_unread
  const counts = { all: list.length, unread: list.filter(isUnread).length, groups: list.filter(c => c.type === "group").length, archived: archived.length }
  // the Archived tab appears once there is something archived
  const tabs = archived.length || tab === "archived" ? ["all", "unread", "groups", "archived"] : ["all", "unread", "groups"]
  const shown = tab === "archived" ? archived : list.filter(c => (tab === "unread" ? isUnread(c) : tab === "groups" ? c.type === "group" : true))
  const onlineNow = list.filter(c => c.type === "conversation" && c.IsOnline)

  // rows glide to their new place when the order changes
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    const next = new Map()
    el.querySelectorAll(".row").forEach(r => {
      const top = r.getBoundingClientRect().top, was = tops.current.get(r.dataset.id)
      next.set(r.dataset.id, top)
      if (was != null && Math.abs(was - top) > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        r.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: 650, easing: getComputedStyle(document.documentElement).getPropertyValue("--settle") || "ease-out" })
    })
    tops.current = next
  })
  useEffect(() => {
    if (!introDone.current && list.length) { introDone.current = true; setIntro(true); setTimeout(() => setIntro(false), 1300) }
  }, [list.length])

  useEffect(() => { if (tab === "archived" && !archived.length) setTab("all") }, [tab, archived.length])
  const onScroll = async e => {
    const el = e.currentTarget
    if (tab !== "archived" && more && el.scrollTop + el.clientHeight > el.scrollHeight - 160 && !loading) {
      const r = await fetchMore({ variables: { offset: list.length } }).catch(() => null)
      if (r && (r.data?.conversations?.length || 0) < 50) setMore(false)
    }
  }
  const searching = !!q.trim()

  return (
    <aside className="side" aria-label={t.chats}>
      <div className="hero">
        <header className="side-head">
          <h1>{t.chats}</h1>
          <button className="iconbtn me-btn" aria-label={t.settings} aria-haspopup="menu" onClick={e => openSettings(e.currentTarget, t, lang, setLang)}><Avatar user={me} size={42} /></button>
        </header>
        <label className={`search ${q ? "has-q" : ""}`}>
          <Icon n="search" />
          <input id="q" type="search" value={q} onChange={e => searchVar(e.target.value)} placeholder={t.search} aria-label={t.search} autoComplete="off" enterKeyHint="search"
            onKeyDown={e => { if (e.key === "Enter") document.querySelector("#results .row")?.click() }} />
          <kbd>/</kbd>
          <button type="button" className="clear" aria-label={t.close} onClick={() => { searchVar(""); document.getElementById("q").focus() }}><Icon n="close" /></button>
        </label>
        {!searching && onlineNow.length > 0 && (
          <div className="online" aria-label={t.online}>
            {onlineNow.map(c => (
              <button key={c._id} className="on-item" onClick={() => openConversation(c._id)}>
                <ConvAvatar conv={c} size={56} /><span className="n">{c.name.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="body">
        {searching ? <Results q={q.trim()} list={list} all={[...list, ...archived]} meId={me._id} lang={lang} t={t} a={a} /> : (
          <>
            <div className={`tabs ${tabs.length > 3 ? "t4" : ""}`} role="tablist">
              {tabs.map(k => (
                <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  onKeyDown={e => { if (e.key.startsWith("Arrow")) { const d = (e.key === "ArrowRight") === (lang === "en") ? 1 : -1; const n = tabs[(tabs.indexOf(k) + d + tabs.length) % tabs.length]; setTab(n); setTimeout(() => document.querySelector("[role=tab][aria-selected=true]")?.focus()) } }}>
                  {t[k]}<b>{counts[k]}</b>
                </button>
              ))}
            </div>
            <ul className={`list ${intro ? "intro" : ""}`} ref={listRef} onScroll={onScroll}>
              {error && !list.length ? (
                <li className="empty-s"><b>{t.loadFail}</b><button className="btn-s" onClick={() => refetch()}>{t.tryAgain}</button></li>
              ) : loading && !list.length ? (
                Array.from({ length: 7 }, (_, i) => <li key={i} className="row skel" aria-hidden="true"><span className="av" /><span className="who"><span className="sk w1" /><span className="sk w2" /></span></li>)
              ) : shown.length ? shown.map((c, i) => (
                <Row key={c._id} c={c} meId={me._id} active={a?.id === c._id} lang={lang} t={t} />
              )) : (
                <li className="empty-s"><b>{t.empty}</b><span>{t.emptyD}</span></li>
              )}
            </ul>
          </>
        )}
      </div>
      <button className="newchat" onClick={() => setOverlay({ sheet: { type: "new" } })}><Icon n="plus" />{t.newChat}</button>
    </aside>
  )
}

const snippet = (text, q) => {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  return i > 40 ? "…" + text.slice(i - 30) : text
}

function Results({ q, list, all, meId, lang, t, a }) {
  const [run, { data, loading }] = useLazyQuery(searchQuery, { fetchPolicy: "network-only" })
  const [runMsgs, { data: found }] = useLazyQuery(searchMessagesQuery, { fetchPolicy: "network-only" })
  useEffect(() => { const id = setTimeout(() => run({ variables: { value: q } }), 220); return () => clearTimeout(id) }, [q, run])
  useEffect(() => { if (q.length < 2) return; const id = setTimeout(() => runMsgs({ variables: { value: q, limit: 20 } }), 300); return () => clearTimeout(id) }, [q, runMsgs])
  const low = q.toLowerCase()
  const chats = list.filter(c => c.name.toLowerCase().includes(low))
  const people = (data?.search || []).filter(p => p.type === "user")
  const hits = q.length < 2 ? [] : (found?.search_messages || []).filter(h => h.type !== "call" && h.Status !== "deleted" && h.text_content && all.some(c => c._id === h.conversation_id))
  return (
    <div className="results" id="results">
      {chats.length > 0 && <><div className="sec">{t.chatsH} <b>{chats.length}</b></div><ul>{chats.map(c => <Row key={c._id} c={c} meId={meId} active={a?.id === c._id} lang={lang} t={t} />)}</ul></>}
      {people.length > 0 && <><div className="sec">{t.people} <b>{people.length}</b></div><ul>{people.map(p => (
        <li key={p._id}>
          <button className="row person" onClick={() => { searchVar(""); openPerson(p) }}>
            <Avatar user={p} />
            <span className="who"><span className="nm" dir="auto">{p.name}</span><span className="pv"><span dir="auto">{t.newChatD}</span></span></span>
            <span className="end"><span className="btn-s">{t.startChat}</span></span>
          </button>
        </li>
      ))}</ul></>}
      {hits.length > 0 && <><div className="sec">{t.messagesH} <b>{hits.length}</b></div><ul>{hits.map(h => {
        const c = all.find(x => x._id === h.conversation_id)
        return (
          <li key={h._id}>
            <button className="row person" onClick={() => openConversation(c._id)}>
              <ConvAvatar conv={c} />
              <span className="who"><span className="nm" dir="auto">{c.name}</span><span className="pv"><span dir="auto">{snippet(h.text_content, q)}</span></span></span>
              <span className="end"><time>{listTime(ts(h.createdAt), lang, t)}</time></span>
            </button>
          </li>
        )
      })}</ul></>}
      {!chats.length && !people.length && !hits.length && (loading ? <div className="empty-s"><span>{t.loading}</span></div> : <div className="empty-s"><b>{fmt(t.noMatch, { q })}</b><span>{t.noMatchD}</span></div>)}
    </div>
  )
}
