"use client"
// Content of the "Recent calls" sheet (Overlays wraps it in the standard Frame). OWNER: client-calls agent.
import { useQuery } from "@apollo/client"
import { closeOverlays } from "@/store"
import { callsQuery } from "@/graphql/queries"
import { useConversations, useT } from "@/hooks/chat"
import { callInfo, startCall } from "@/utils/call"
import { listTime, ts } from "@/utils/format"
import { Avatar } from "./Avatar"
import Icon from "./Icon"
import { openConversation } from "./actions"

export default function CallHistory() {
  const { t, lang } = useT()
  const { data, loading } = useQuery(callsQuery, { variables: { limit: 50 }, fetchPolicy: "network-only" })
  const { list } = useConversations()
  const rows = data?.calls || []
  if (!rows.length) return <div className="empty-s"><span>{loading ? t.loading : t.callsNone}</span></div>
  return (
    <div className="pick-list call-list">
      {rows.map(r => {
        const out = r.direction === "out", i = callInfo({ ...r, outgoing: out }, t)
        const conv = list.find(c => c._id === r.conversation_id)
        return (
          <div className="mem" key={r._id}>
            <Avatar user={r.peer} size={42} />
            <span className="n">
              <bdi>{r.peer?.name}</bdi>
              <span className={`call-sub ${i.missed ? "missed" : ""}`}><Icon n={i.icon} />{i.text}<span className="tm">{listTime(ts(r.createdAt), lang, t)}</span></span>
            </span>
            <button className="iconbtn" aria-label={`${t.callBack} · ${r.peer?.name}`} title={t.callBack} disabled={!conv} onClick={() => { closeOverlays(); openConversation(r.conversation_id); startCall(conv, r.media) }}><Icon n={i.icon} /></button>
          </div>
        )
      })}
    </div>
  )
}
