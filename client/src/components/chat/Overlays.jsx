"use client"
import { useLazyQuery, useMutation, useQuery, useReactiveVar } from "@apollo/client"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { activeVar, closeOverlays, overlayVar, setOverlay, setUi, toast } from "@/store"
import { add_members, block_user, create_group, edite_user, forward_message, rename_group, unblock_user } from "@/graphql/mutations"
import { blockedQuery, searchQuery } from "@/graphql/queries"
import { useConversations, useT } from "@/hooks/chat"
import { fmt } from "@/utils/format"
import { client } from "@/components/providers/apollo"
import { addMessageToCache, refreshConversations } from "@/utils/cache"
import { Avatar, ConvAvatar } from "./Avatar"
import Icon from "./Icon"
import Viewer from "./Viewer"
import CallHistory from "./CallHistory"
import { openConversation } from "./actions"

function Menu({ menu }) {
  const { lang } = useT()
  const el = useRef(null)
  const [pos, setPos] = useState({ left: -999, top: 0, origin: "top" })
  useLayoutEffect(() => {
    const m = el.current, r = menu.r, w = m.offsetWidth, h = m.offsetHeight
    let x = lang === "ar" ? r.right - w : r.left
    x = Math.max(8, Math.min(x, innerWidth - w - 8))
    let y = r.bottom + 6, origin = "top"
    if (y + h > innerHeight - 8) { y = r.top - h - 6; origin = "bottom" }
    setPos({ left: x, top: Math.max(8, y), origin })
    m.querySelector("button")?.focus()
  }, [menu, lang])
  useEffect(() => {
    const out = e => { if (!el.current?.contains(e.target)) setOverlay({ menu: null }) }
    const id = setTimeout(() => document.addEventListener("pointerdown", out), 0)
    return () => { clearTimeout(id); document.removeEventListener("pointerdown", out) }
  }, [])
  return (
    <div className="menu" role="menu" ref={el} style={{ left: pos.left, top: pos.top, transformOrigin: pos.origin }}>
      {menu.items.map((it, i) => it === "-" ? <hr key={i} /> : (
        <button key={it.key} role="menuitem" className={it.danger ? "danger" : ""} onClick={() => { setOverlay({ menu: null }); it.run() }}><Icon n={it.icon} />{it.label}</button>
      ))}
    </div>
  )
}

function People({ exclude = [], picked, onToggle, t }) {
  const [q, setQ] = useState("")
  const [run, { data, loading }] = useLazyQuery(searchQuery, { fetchPolicy: "network-only" })
  useEffect(() => { if (!q.trim()) return; const id = setTimeout(() => run({ variables: { value: q.trim() } }), 220); return () => clearTimeout(id) }, [q, run])
  const found = (data?.search || []).filter(p => !exclude.includes(p._id))
  return (
    <>
      <label className="search sheet-search"><Icon n="search" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t.pickPeopleD} aria-label={t.pickPeopleD} autoComplete="off" /></label>
      {picked.length > 0 && <div className="picked">{picked.map(p => <button key={p._id} type="button" className="pk" onClick={() => onToggle(p)}><Avatar user={p} size={26} />{p.name.split(" ")[0]}<Icon n="close" /></button>)}</div>}
      <div className="pick-list">
        {q.trim() && !found.length && !loading && <div className="empty-s"><span>{fmt(t.noMatch, { q })}</span></div>}
        {found.map(p => {
          const on = picked.some(x => x._id === p._id)
          return (
            <button key={p._id} type="button" className="row person" aria-pressed={on} onClick={() => onToggle(p)}>
              <Avatar user={p} /><span className="who"><span className="nm" dir="auto">{p.name}</span></span>
              <span className="end"><span className={`chk ${on ? "on" : ""}`}><Icon n="check" /></span></span>
            </button>
          )
        })}
      </div>
    </>
  )
}

const FORWARD_MAX = 5
function Forward({ message, t }) {
  const { list } = useConversations()
  const [q, setQ] = useState("")
  const [picked, setPicked] = useState([])
  const [busy, setBusy] = useState(false)
  const shown = list.filter(c => c.name.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = id => setPicked(l => (l.includes(id) ? l.filter(x => x !== id) : l.length < FORWARD_MAX ? [...l, id] : l))
  const go = () => {
    setBusy(true)
    client.mutate({ mutation: forward_message, variables: { message_id: message._id, conversation_ids: picked } })
      .then(r => { (r.data?.forward_message || []).forEach(m => addMessageToCache(m)); closeOverlays(); refreshConversations(); toast(t.forwardedDone) })
      .catch(e => { toast(e.message); setBusy(false) })
  }
  return (
    <Frame title={t.forwardTo} t={t}>
      <label className="search sheet-search"><Icon n="search" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} autoComplete="off" /></label>
      <div className="pick-list">
        {shown.map(c => {
          const on = picked.includes(c._id)
          return (
            <button key={c._id} type="button" className="row person" aria-pressed={on} disabled={!on && picked.length >= FORWARD_MAX} onClick={() => toggle(c._id)}>
              <ConvAvatar conv={c} /><span className="who"><span className="nm" dir="auto">{c.name}</span></span>
              <span className="end"><span className={`chk ${on ? "on" : ""}`}><Icon n="check" /></span></span>
            </button>
          )
        })}
      </div>
      <button className="cta" disabled={busy || !picked.length} onClick={go}>{t.forward}{picked.length ? ` · ${fmt(t.selected, { n: picked.length })}` : ""}</button>
    </Frame>
  )
}

function Frame({ title, children, t }) {
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
      <div className="sheet-h"><b>{title}</b><button className="iconbtn" aria-label={t.close} onClick={closeOverlays}><Icon n="close" /></button></div>
      {children}
    </div>
  )
}

function Sheet({ sheet }) {
  const { t } = useT()
  const [name, setName] = useState(sheet.conv?.name || "")
  const [picked, setPicked] = useState([])
  const [busy, setBusy] = useState(false)
  const toggle = p => setPicked(l => (l.some(x => x._id === p._id) ? l.filter(x => x._id !== p._id) : [...l, p]))
  const fail = e => { toast(e.message); setBusy(false) }
  const me = useQuery(blockedQuery, { skip: sheet.type !== "blocked", fetchPolicy: "network-only" })
  const [unblock] = useMutation(unblock_user)
  const field = (value, set, label, ph) => <label className="lbl">{label}<input className="txt" autoFocus onFocus={e => e.target.select()} value={value} onChange={e => set(e.target.value)} placeholder={ph} maxLength={100} /></label>

  if (sheet.type === "new") return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={t.newChat} onClick={e => e.stopPropagation()}>
      <button className="opt" autoFocus onClick={() => { closeOverlays(); activeVar(null); setUi({ view: "list", info: false }); setTimeout(() => document.getElementById("q")?.focus(), 60) }}>
        <span className="oi"><Icon n="chat" /></span><span><b>{t.newChat}</b><span>{t.newChatD}</span></span>
      </button>
      <button className="opt" onClick={() => setOverlay({ sheet: { type: "group" } })}>
        <span className="oi"><Icon n="group" /></span><span><b>{t.newGroup}</b><span>{t.newGroupD}</span></span>
      </button>
      <button className="cancel" onClick={closeOverlays}>{t.cancel}</button>
    </div>
  )
  if (sheet.type === "group") return (
    <Frame title={t.newGroup} t={t}>
      {field(name, setName, t.groupName, t.groupNameP)}
      <People picked={picked} onToggle={toggle} t={t} />
      <button className="cta" disabled={busy || !picked.length || !name.trim()} onClick={() => { setBusy(true); client.mutate({ mutation: create_group, variables: { members: picked.map(p => p._id), name: name.trim() } }).then(r => { closeOverlays(); refreshConversations(); openConversation(r.data.create_group._id); toast(t.created) }).catch(fail) }}>
        {t.create}{picked.length ? ` · ${fmt(t.selected, { n: picked.length })}` : ""}
      </button>
    </Frame>
  )
  if (sheet.type === "add") return (
    <Frame title={t.addT} t={t}>
      <People exclude={(sheet.conv.members || []).map(m => m._id)} picked={picked} onToggle={toggle} t={t} />
      <button className="cta" disabled={busy || !picked.length} onClick={() => { setBusy(true); client.mutate({ mutation: add_members, variables: { conversation_id: sheet.conv._id, members: picked.map(p => p._id) } }).then(() => { closeOverlays(); refreshConversations(); toast(t.added) }).catch(fail) }}>{t.add}</button>
    </Frame>
  )
  if (sheet.type === "rename") return (
    <Frame title={t.renameT} t={t}>
      {field(name, setName, t.groupName)}
      <button className="cta" disabled={busy || !name.trim()} onClick={() => { setBusy(true); client.mutate({ mutation: rename_group, variables: { conversation_id: sheet.conv._id, name: name.trim() } }).then(() => { closeOverlays(); refreshConversations(); toast(t.renamed) }).catch(fail) }}>{t.save}</button>
    </Frame>
  )
  if (sheet.type === "name") return (
    <Frame title={t.editT} t={t}>
      {field(name, setName, t.name)}
      <button className="cta" disabled={busy || !name.trim()} onClick={() => { setBusy(true); client.mutate({ mutation: edite_user, variables: { name: name.trim() } }).then(() => { closeOverlays(); client.refetchQueries({ include: ["me", "conversations"] }); toast(t.nameSaved) }).catch(fail) }}>{t.save}</button>
    </Frame>
  )
  if (sheet.type === "blocked") return (
    <Frame title={t.blockedList} t={t}>
      <div className="pick-list">
        {me.data?.blocked_users?.length ? me.data.blocked_users.map(u => (
          <div className="mem" key={u._id}><Avatar user={u} size={42} /><span className="n"><bdi>{u.name}</bdi></span>
            <button className="btn-s" onClick={() => unblock({ variables: { user_id: u._id } }).then(() => { me.refetch(); refreshConversations() }).catch(e => toast(e.message))}>{t.unblock}</button></div>
        )) : <div className="empty-s"><span>{me.loading ? t.loading : t.blockedNone}</span></div>}
      </div>
    </Frame>
  )
  if (sheet.type === "forward") return <Forward message={sheet.message} t={t} />
  if (sheet.type === "calls") return <Frame title={t.callsH} t={t}><CallHistory /></Frame>
  if (sheet.type === "confirm") return (
    <Frame title={sheet.title} t={t}>
      <p className="sheet-p">{sheet.desc}</p>
      <button className={`cta ${sheet.danger ? "danger" : ""}`} disabled={busy} onClick={() => { setBusy(true); Promise.resolve(sheet.run()).then(closeOverlays).catch(fail) }}>{t.confirm}</button>
      <button className="cancel" onClick={closeOverlays}>{t.cancel}</button>
    </Frame>
  )
  return null
}

export default function Overlays() {
  const o = useReactiveVar(overlayVar)
  return (
    <>
      {o.sheet && <div className="scrim" onClick={closeOverlays}><Sheet key={o.sheet.type} sheet={o.sheet} /></div>}
      {o.menu && <Menu menu={o.menu} />}
      {o.viewer && <Viewer {...o.viewer} />}
      <div className="toast" role="status" aria-live="polite">{o.toast && <span key={o.toast}>{o.toast}</span>}</div>
    </>
  )
}
