"use client"
import { useMutation, useLazyQuery, useReactiveVar } from "@apollo/client"
import { useEffect, useMemo } from "react"
import { setOverlay, setUi, toast, uiVar } from "@/store"
import { block_user, leave_group, remove_member, set_admin } from "@/graphql/mutations"
import { searchQuery } from "@/graphql/queries"
import { useActive, useMe, useT } from "@/hooks/chat"
import { useThread } from "@/hooks/useThread"
import { fmt } from "@/utils/format"
import { refreshConversations } from "@/utils/cache"
import { Avatar, ConvAvatar } from "./Avatar"
import Icon from "./Icon"
import { closeConversation, conversationActions, showMenu } from "./actions"
import { activeVar } from "@/store"

export default function InfoPanel() {
  const { t } = useT()
  const ui = useReactiveVar(uiVar)
  const { conv, id, person } = useActive()
  const me = useMe()
  const { messages } = useThread(id)
  const imgs = useMemo(() => messages.filter(m => m.Status !== "deleted").flatMap(m => (m.media || []).filter(x => x.type?.startsWith("image")).map(x => x.url)), [messages])
  const group = conv?.type === "group"
  const admin = conv?.my_role === "admin"
  const [findOther, { data: found }] = useLazyQuery(searchQuery)
  // a direct conversation does not list the other person, so recover their id from their messages (or a name search)
  const otherId = useMemo(() => messages.find(m => m.sender_id !== me._id)?.sender_id || found?.search?.find(r => r.conversation_id === id)?._id || person?._id, [messages, found, id, me._id, person])
  useEffect(() => { if (ui.info && conv && !group && !otherId) findOther({ variables: { value: conv.name } }) }, [ui.info, conv, group, otherId, findOther])

  const [blockMut] = useMutation(block_user)
  const [leaveMut] = useMutation(leave_group)
  const [removeMut] = useMutation(remove_member)
  const [adminMut] = useMutation(set_admin)
  const confirm = (title, desc, danger, run) => setOverlay({ sheet: { type: "confirm", title, desc, danger, run } })

  if (!conv && !person) return <aside className="info" id="info" aria-label={t.info} />
  const name = conv?.name || person?.name
  const sub = group ? fmt(t.members, { n: conv.members_count }) : conv ? (conv.IsOnline ? t.onlineS : t.offlineS) : ""
  const memberMenu = (e, u) => showMenu(e.currentTarget, [
    { key: "admin", icon: "crown", label: t.makeAdmin, run: () => adminMut({ variables: { conversation_id: id, user_id: u._id, admin: true } }).then(refreshConversations).catch(err => toast(err.message)) },
    { key: "rm", icon: "trash", danger: true, label: t.removeMember, run: () => removeMut({ variables: { conversation_id: id, user_id: u._id } }).then(refreshConversations).catch(err => toast(err.message)) }
  ])
  return (
    <aside className="info" id="info" aria-label={t.info}>
      <div className="info-in">
        <div className="info-top"><b>{t.info}</b><button className="iconbtn" aria-label={t.close} onClick={() => setUi({ info: false })}><Icon n="close" /></button></div>
        <div className="info-hero">
          {conv ? <ConvAvatar conv={conv} size={96} noDot /> : <Avatar user={person} size={96} />}
          <b dir="auto">{name}</b><span>{sub}</span>
        </div>
        {imgs.length > 0 && (
          <>
            <h3>{t.sharedMedia} <b>{imgs.length}</b></h3>
            <div className="media-g">
              {imgs.slice(-6).reverse().map((u, i) => (
                <img key={u} src={u} alt={t.photo} tabIndex={0}
                  onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setOverlay({ viewer: { list: imgs, i: imgs.indexOf(u), from: { left: r.left, top: r.top, width: r.width, height: r.height } } }) }} />
              ))}
            </div>
          </>
        )}
        {group && (
          <>
            <h3>{t.memberH} <b>{conv.members_count}</b></h3>
            <div className="mem"><Avatar user={me} size={42} /><span className="n"><bdi>{me.name}</bdi></span><span className="tag plain">{t.youTag}</span>{admin && <span className="tag">{t.admin}</span>}</div>
            {(conv.members || []).map(u => (
              <div className="mem" key={u._id}>
                <Avatar user={u} size={42} /><span className="n"><bdi>{u.name}</bdi></span>
                {admin && <button className="iconbtn" aria-label={t.memberMenu} aria-haspopup="menu" onClick={e => memberMenu(e, u)}><Icon n="more" /></button>}
              </div>
            ))}
          </>
        )}
        <h3 />
        {conv && conversationActions(conv, t).map(it => (
          <button key={it.key} className={`lbtn ${it.danger ? "danger" : ""}`} onClick={it.run}><Icon n={it.icon} />{it.label}</button>
        ))}
        {conv && <h3 />}
        {group ? (
          <>
            <button className="lbtn" onClick={() => setOverlay({ sheet: { type: "add", conv } })}><Icon n="userplus" />{t.add}</button>
            <button className="lbtn" onClick={() => setOverlay({ sheet: { type: "rename", conv } })}><Icon n="edit" />{t.rename}</button>
            <button className="lbtn danger" onClick={() => confirm(t.leaveT, t.leaveD, true, async () => {
              await leaveMut({ variables: { conversation_id: id } }); activeVar(null); closeConversation(); refreshConversations(); toast(t.leftDone)
            })}><Icon n="logout" />{t.leave}</button>
          </>
        ) : conv && (
          <button className="lbtn danger" disabled={!otherId} onClick={() => confirm(t.blockT, t.blockD, true, async () => {
            await blockMut({ variables: { user_id: otherId } }); refreshConversations(); setUi({ info: false }); toast(t.blockedDone)
          })}><Icon n="ban" />{t.block}</button>
        )}
      </div>
    </aside>
  )
}
