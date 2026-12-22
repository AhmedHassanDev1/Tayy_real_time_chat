"use client"
import { useQuery, useReactiveVar } from "@apollo/client"
import { useSession } from "next-auth/react"
import { useMemo } from "react"
import { conversationsQuery, meQuery } from "@/graphql/queries"
import { activeVar, typingVar, outboxVar, recVar } from "@/store"
import { T } from "@/utils/strings"
import { useLang } from "@/utils/lang"

export const useT = () => { const [lang, setLang] = useLang(); return { t: T[lang], lang, setLang } }

export function useMe() {
  const { data: session } = useSession()
  const { data } = useQuery(meQuery, { fetchPolicy: "cache-first" })
  const id = session?.user?._id
  return useMemo(() => ({ _id: id, name: data?.me?.name || session?.user?.name || "", image: data?.me?.image ?? null, show_presence: data?.me?.show_presence !== false }), [id, data, session])
}

export const CONV_VARS = { limit: 50, offset: 0 }
export const ARCHIVED_VARS = { limit: 50, offset: 0, archived: true }
const chats = data => (data?.conversations || []).filter(c => c.type === "conversation" || c.type === "group")
// list: the main list (what the counters and tabs use). archived: the archived chats, kept apart.
export function useConversations() {
  const q = useQuery(conversationsQuery, { variables: CONV_VARS, notifyOnNetworkStatusChange: true })
  const a = useQuery(conversationsQuery, { variables: ARCHIVED_VARS })
  const list = useMemo(() => chats(q.data), [q.data])
  const archived = useMemo(() => chats(a.data), [a.data])
  return { ...q, list, archived, fetchMoreArchived: a.fetchMore }
}

// The open chat: a real conversation from the list, or a person we have not written to yet.
export function useActive() {
  const a = useReactiveVar(activeVar)
  const { list, archived } = useConversations()
  const conv = a?.id ? list.find(c => c._id === a.id) || archived.find(c => c._id === a.id) || null : null
  return { id: a?.id || null, person: a?.person || null, conv, open: !!a, key: a?.id || (a?.person ? `new:${a.person._id}` : null) }
}
export const useRecording = (convId, ids) => { const r = useReactiveVar(recVar); return ids.some(u => r[convId + u]) }
export const useTyping = convId => (useReactiveVar(typingVar)[convId] || [])
export const useOutbox = key => useReactiveVar(outboxVar).filter(m => m.key === key)
