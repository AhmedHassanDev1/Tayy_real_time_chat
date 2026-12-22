"use client"
import { useQuery } from "@apollo/client"
import { useCallback, useMemo, useState } from "react"
import { messageQuery } from "@/graphql/queries"

const LIMIT = 30
// Messages of one conversation, oldest first. Older pages are fetched on demand.
export function useThread(convId) {
  const [hasMore, setHasMore] = useState(true)
  const q = useQuery(messageQuery, {
    variables: { conversation_id: convId, limit: LIMIT, offset: 0 },
    skip: !convId, fetchPolicy: "cache-and-network", nextFetchPolicy: "cache-first",
    onCompleted: d => { if ((d?.messages?.length || 0) < LIMIT) setHasMore(false) }
  })
  const messages = useMemo(() => (convId ? q.data?.messages || [] : []), [q.data, convId])
  const fetchMore = useCallback(async () => {
    const r = await q.fetchMore({ variables: { offset: messages.length } }).catch(() => null)
    if (r && (r.data?.messages?.length || 0) < LIMIT) setHasMore(false)
    return r
  }, [q, messages.length])
  return { messages, loading: q.loading && !messages.length, fetchMore, hasMore, setHasMore }
}
