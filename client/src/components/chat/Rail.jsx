"use client"
import { useReactiveVar } from "@apollo/client"
import { activeVar, searchVar, setOverlay, setUi, uiVar } from "@/store"
import { useConversations, useMe, useT } from "@/hooks/chat"
import { Avatar } from "./Avatar"
import Icon from "./Icon"
import { openSettings } from "./actions"

export default function Rail() {
  const { t, lang, setLang } = useT()
  const { list } = useConversations()
  const me = useMe()
  const total = list.reduce((a, c) => a + (c.muted ? 0 : c.unread_count || (c.marked_unread ? 1 : 0)), 0)
  const rb = (label, icon, onClick, extra = "") => (
    <button className={`rbtn ${extra}`} data-tip={label} aria-label={label} onClick={onClick}>
      <Icon n={icon} />
    </button>
  )
  return (
    <nav className="rail" aria-label={t.tChats}>
      <div className="logo" aria-hidden="true"><img src="/tayy-mark.png" alt="" width="46" height="46" draggable="false" /></div>
      <button className="rbtn on" data-tip={t.tChats} aria-label={t.tChats} aria-current="page" onClick={() => { activeVar(null); setUi({ view: "list", info: false }) }}>
        <Icon n="chat" />
        {total > 0 && <span className="badge" aria-label={`${total}`}>{total > 99 ? "99+" : total}</span>}
      </button>
      {rb(t.tSearch, "search", () => document.getElementById("q")?.focus())}
      {rb(t.tNew, "plus", () => setOverlay({ sheet: { type: "new" } }))}
      <span className="grow" />
      {rb(t.tLang, "globe", () => setLang(lang === "en" ? "ar" : "en"))}
      <button className="rbtn me" data-tip={t.settings} aria-label={t.settings} aria-haspopup="menu" onClick={e => openSettings(e.currentTarget, t, lang, setLang)}>
        <Avatar user={me} size={42} />
      </button>
    </nav>
  )
}
