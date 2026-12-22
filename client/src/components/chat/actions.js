import { signOut } from "next-auth/react"
import { client } from "@/components/providers/apollo"
import { activeVar, searchVar, setOverlay, setUi, socketVar, toast } from "@/store"
import { markConversationRead } from "@/hooks/useRealtime"
import { archive_conversation, delete_conversation, mark_unread, mute_conversation, pin_conversation, set_privacy } from "@/graphql/mutations"
import { conversationsQuery, meQuery } from "@/graphql/queries"
import { CONV_VARS } from "@/hooks/chat"
import { dropConversation, forgetThread, markDeletedInCache, moveConversation, refreshConversations, removeFromCache, setConversationState } from "@/utils/cache"
import { T } from "@/utils/strings"

export function openConversation(id) {
  searchVar("")
  activeVar({ id })
  setUi({ view: "chat" })
  markConversationRead(id)
}
// search result: a person we may or may not have a conversation with
export function openPerson(person) {
  if (person.conversation_id) return openConversation(person.conversation_id)
  activeVar({ id: null, person: { _id: person._id, name: person.name, image: person.image } })
  setUi({ view: "chat" })
}
export const closeConversation = () => setUi({ view: "list", info: false })

export function showMenu(anchor, items) {
  const r = anchor.getBoundingClientRect()
  setOverlay({ menu: { r: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, items } })
}

export function openSettings(anchor, t, lang, setLang) {
  showMenu(anchor, [
    { key: "lang", icon: "globe", label: lang === "en" ? "العربية" : "English", run: () => setLang(lang === "en" ? "ar" : "en") },
    { key: "edit", icon: "edit", label: t.edit, run: () => setOverlay({ sheet: { type: "name" } }) },
    { key: "calls", icon: "phone", label: t.callsH, run: () => setOverlay({ sheet: { type: "calls" } }) },
    { key: "notif", icon: "bell", label: typeof Notification !== "undefined" && Notification.permission === "granted" ? t.notifOn : t.notifOff, run: () => askNotifications(t) },
    { key: "presence", icon: "hide", label: presenceShown() ? t.hidePresence : t.showPresence, run: () => togglePresence(t) },
    { key: "blocked", icon: "ban", label: t.blockedList, run: () => setOverlay({ sheet: { type: "blocked" } }) },
    "-",
    { key: "out", icon: "logout", label: t.logout, danger: true, run: logout }
  ])
}

export async function logout() {
  try { await fetch(`${process.env.NEXT_PUBLIC_AUTH_URL}/logout`, { method: "DELETE", credentials: "include" }) } catch {}
  await client.clearStore().catch(() => {})
  await signOut({ callbackUrl: "/" })
}

export function removeMessage(message, mine, kind) {
  const socket = socketVar()
  if (!socket) return toast(T[document.documentElement.lang === "ar" ? "ar" : "en"].offline)
  socket.emit("delete-message", kind, message._id, ack => { if (ack && !ack.ok) toast(ack.error) })
  if (kind === "everyone" && mine) markDeletedInCache(message._id)
  else removeFromCache(message._id)
}

const presenceShown = () => client.readQuery({ query: meQuery })?.me?.show_presence !== false

function askNotifications(t) {
  if (typeof Notification === "undefined" || Notification.permission === "denied") return toast(t.notifDenied)
  if (Notification.permission === "granted") return
  Notification.requestPermission().then(p => { if (p !== "granted") toast(t.notifDenied) }).catch(() => toast(t.notifDenied))
}

async function togglePresence(t) {
  const show = !presenceShown()
  try {
    await client.mutate({ mutation: set_privacy, variables: { show_presence: show } })
    await client.refetchQueries({ include: ["me"] })
    toast(show ? t.presenceShown : t.presenceHidden)
  } catch (e) { toast(e.message) }
}

// ---- conversation state: pin, mute, archive, unread, delete. One list drives the row menu and the info panel. ----
const leave = id => { if (activeVar()?.id === id) { activeVar(null); closeConversation() } }
const fail = e => toast(e.message)

export function conversationActions(c, t) {
  const id = c._id, unread = c.unread_count > 0 || c.marked_unread
  const run = (mutation, variables, patch, after) => client.mutate({ mutation, variables: { conversation_id: id, ...variables } })
    .then(() => { patch?.(); after?.(); refreshConversations() }).catch(fail)
  return [
    { key: "pin", icon: "pin", label: c.pinned ? t.unpin : t.pin, run: () => {
      const pinned = (client.readQuery({ query: conversationsQuery, variables: CONV_VARS })?.conversations || []).filter(x => x.pinned).length
      if (!c.pinned && pinned >= 5) return toast(t.pinLimit)
      run(pin_conversation, { pinned: !c.pinned }, () => setConversationState(id, { pinned: !c.pinned }))
    } },
    { key: "mute", icon: c.muted ? "bell" : "belloff", label: c.muted ? t.unmute : t.mute, run: () => run(mute_conversation, { muted: !c.muted }, () => setConversationState(id, { muted: !c.muted })) },
    { key: "archive", icon: "archive", label: c.archived ? t.unarchive : t.archive, run: () => run(archive_conversation, { archived: !c.archived }, () => moveConversation(id, !c.archived), () => { if (!c.archived) { leave(id); toast(t.archived) } }) },
    unread
      ? { key: "unread", icon: "mailopen", label: t.markRead, run: () => {
        if (c.unread_count > 0) { markConversationRead(id); setConversationState(id, { marked_unread: false }); refreshConversations() } // mark_read clears both server-side
        else run(mark_unread, { unread: false }, () => setConversationState(id, { marked_unread: false }))
      } }
      : { key: "unread", icon: "mailopen", label: t.markUnread, run: () => run(mark_unread, { unread: true }, () => setConversationState(id, { marked_unread: true }), () => leave(id)) },
    { key: "del", icon: "trash", danger: true, label: t.delChat, run: () => setOverlay({ sheet: { type: "confirm", title: t.delChatT, desc: t.delChatD, danger: true, run: async () => {
      await client.mutate({ mutation: delete_conversation, variables: { conversation_id: id } })
      dropConversation(id); forgetThread(id); leave(id); refreshConversations()
    } } }) }
  ]
}

// Right-click or long-press on a chat row: opens at the pointer (or at the row for the keyboard).
export function conversationMenu(e, c, t) {
  const x = e.clientX, y = e.clientY
  const anchor = x || y ? { getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) } : e.currentTarget
  showMenu(anchor, conversationActions(c, t))
}
