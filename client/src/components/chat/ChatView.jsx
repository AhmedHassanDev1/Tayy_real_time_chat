"use client"
import { useReactiveVar } from "@apollo/client"
import { typingVar, uiVar } from "@/store"
import { useActive, useRecording, useT } from "@/hooks/chat"
import { fmt } from "@/utils/format"
import { Avatar, ConvAvatar } from "./Avatar"
import Composer from "./Composer"
import Icon from "./Icon"
import MessageList from "./MessageList"
import { closeConversation } from "./actions"
import { useCallBlocked } from "@/hooks/useCall"
import { startCall } from "@/utils/call"
import { setUi } from "@/store"

export default function ChatView() {
  const { t } = useT()
  const a = useActive()
  const typingIds = useReactiveVar(typingVar)[a.id] || []
  const { conv, person } = a
  const title = conv?.name || person?.name || ""
  const group = conv?.type === "group"
  const recording = useRecording(a.id, typingIds)
  const typer = group && typingIds[0] ? (conv.members || []).find(m => m._id === typingIds[0])?.name : ""
  const base = group ? fmt(t.members, { n: conv.members_count }) : conv ? (conv.IsOnline ? t.onlineS : t.offlineS) : ""
  const blocked = useCallBlocked()
  const toggleInfo = () => setUi({ info: !uiVar().info })
  return (
    <main className="chat" id="chat" data-typing={typingIds.length > 0}>
      <div className="pane-empty">
        <svg width="120" height="96" viewBox="0 0 120 96" aria-hidden="true"><rect x="6" y="10" width="76" height="50" rx="22" fill="var(--bubble-in)" stroke="var(--hair)" /><rect x="38" y="36" width="76" height="50" rx="22" fill="var(--b1)" /><circle cx="62" cy="61" r="4" fill="var(--on-b)" opacity=".5" /><circle cx="76" cy="61" r="4" fill="var(--on-b)" opacity=".5" /><circle cx="90" cy="61" r="4" fill="var(--on-b)" /></svg>
        <b>{t.pick}</b><span>{t.pickD}</span>
      </div>
      {a.open && (
        <>
          <header className="chat-head" key={`h-${a.key}`}>
            <button className="iconbtn back" aria-label={t.back} onClick={closeConversation}><Icon n="back" flip /></button>
            <span className="hav">{conv ? <ConvAvatar conv={conv} size={46} /> : <Avatar user={person} size={46} />}</span>
            <button className="ttl" aria-label={t.info} onClick={toggleInfo}>
              <b><bdi>{title}</bdi></b>
              <span className="st">
                <span className={`s-base ${conv?.IsOnline && !group ? "s-on" : ""}`}>{base}</span>
                <span className="s-typ"><bdi>{typer ? typer + " " : ""}</bdi>{recording ? t.recAudio : t.typing}</span>
              </span>
            </button>
            {conv?.type === "conversation" && [["audio", "phone", t.callVoice], ["video", "video", t.callVideo]].map(([m, ic, l]) => (
              <button key={m} className="iconbtn call-b" aria-label={l} title={l} disabled={blocked} onClick={() => startCall(conv, m)}><Icon n={ic} /></button>
            ))}
            <button className="iconbtn" aria-label={t.info} onClick={toggleInfo}><Icon n="info" /></button>
          </header>
          <MessageList key={a.key} convId={a.id} conv={conv} person={person} outKey={a.key} />
          <Composer key={`c-${a.key}`} convId={a.id} receiverId={person?._id} />
        </>
      )}
    </main>
  )
}
