"use client"
import { gql } from "@apollo/client"
import { useEffect, useState } from "react"
import { io } from "socket.io-client"
import { cache, client } from "@/components/providers/apollo"
import { mark_read } from "@/graphql/mutations"
import { activeVar, outboxVar, recVar, setUi, socketVar, typingVar } from "@/store"
import { addMessageToCache, clearUnread, markDeletedInCache, refreshConversations, refreshMessages, updateMessageInCache } from "@/utils/cache"
import { T } from "@/utils/strings"

const timers = {}
function setTyping(convId, userId, on, kind) {
  const cur = typingVar()
  const list = (cur[convId] || []).filter(u => u !== userId)
  clearTimeout(timers[convId + userId])
  if (on) { list.push(userId); timers[convId + userId] = setTimeout(() => setTyping(convId, userId, false), 6000) }
  typingVar({ ...cur, [convId]: list })
  const rec = { ...recVar() }
  if (on && kind === "recording") rec[convId + userId] = true; else delete rec[convId + userId]
  recVar(rec)
}

export const markConversationRead = convId => {
  if (!convId) return
  clearUnread(convId)
  client.mutate({ mutation: mark_read, variables: { conversation_id: convId } }).catch(() => {})
}

const CONV_INFO = gql`fragment NotifyConv on Conversation { name type muted members { _id name } }`

// A desktop notification for a message that arrived while its chat is not in front. Never throws.
function notify(message) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || message.type === "call") return
    if (!document.hidden && activeVar()?.id === message.conversation_id) return
    const conv = cache.readFragment({ id: `Conversation:${message.conversation_id}`, fragment: CONV_INFO })
    if (conv?.muted) return
    const t = T[document.documentElement.lang === "ar" ? "ar" : "en"]
    const kind = message.media?.[0]?.type || ""
    const text = message.text_content || (kind.startsWith("image") ? t.photo : kind.startsWith("audio") ? t.voiceMsg : kind.startsWith("video") ? t.video : "")
    const sender = conv?.members?.find(m => m._id === message.sender_id)?.name
    const n = new Notification(conv?.name || sender || t.newMessageFrom, { body: conv?.type === "group" && sender ? `${sender}: ${text}` : text, tag: message.conversation_id })
    n.onclick = () => { window.focus(); activeVar({ id: message.conversation_id }); setUi({ view: "chat" }); markConversationRead(message.conversation_id); n.close() }
  } catch {}
}

// Connects the socket for the signed-in user and keeps the cache in step with what the server pushes.
export default function useRealtime(meId) {
  const [online, setOnline] = useState(true)
  useEffect(() => {
    if (!meId) return
    const s = io(process.env.NEXT_PUBLIC_SOCKET_IO, { withCredentials: true })
    let once = false
    s.on("connect", () => {
      socketVar(s)
      setOnline(true)
      if (once) { refreshConversations(); refreshMessages() }
      once = true
    })
    s.on("disconnect", () => setOnline(false))
    s.on("connect_error", () => setOnline(false))

    s.on("message-reception", message => {
      const mine = message.sender_id === meId
      const sending = outboxVar().some(m => m.status === "sending" && m.key === message.conversation_id)
      // our own echo is added by the send call itself; a second copy here would double it
      if (!(mine && sending)) addMessageToCache(message)
      if (!mine) {
        setTyping(message.conversation_id, message.sender_id, false)
        s.emit("message-delivered", { conversation_id: message.conversation_id, message_id: message._id })
        notify(message)
        if (activeVar()?.id === message.conversation_id && !document.hidden) {
          client.mutate({ mutation: mark_read, variables: { conversation_id: message.conversation_id, message_id: message._id } }).catch(() => {})
          clearUnread(message.conversation_id)
        }
      }
      refreshConversations()
    })
    s.on("message-updated", message => { updateMessageInCache(message); refreshConversations() })
    s.on("Receive-deleted-message", id => { markDeletedInCache(id); refreshConversations() })
    s.on("receipts", d => { if (activeVar()?.id === d.conversation_id) refreshMessages(); refreshConversations() })
    s.on("typing", d => setTyping(d.conversation_id, d.user_id, d.isTyping, d.kind))
    s.on("online", refreshConversations)
    s.on("offline", refreshConversations)
    s.on("conversation-updated", () => { refreshConversations(); refreshMessages() })
    return () => { s.off(); s.disconnect(); socketVar(null) }
  }, [meId])
  return online
}
