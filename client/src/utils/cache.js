import { client, cache } from "@/components/providers/apollo"
import { messageQuery } from "@/graphql/queries"

const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms) } }
export const refreshConversations = debounce(() => client.refetchQueries({ include: ["conversations"] }).catch(() => {}), 160)
export const refreshMessages = debounce(() => client.refetchQueries({ include: ["messages"] }).catch(() => {}), 300)

// Append a message to a thread that is already loaded (a thread never opened is fetched fresh when opened).
export function addMessageToCache(message, { force } = {}) {
  const variables = { conversation_id: message.conversation_id }
  const has = client.readQuery({ query: messageQuery, variables })
  if (!has && !force) return
  client.writeQuery({ query: messageQuery, variables, data: { messages: [...(has?.messages || []), message] } })
}

export function markDeletedInCache(id) {
  cache.modify({ id: `Message:${id}`, fields: { Status: () => "deleted", text_content: () => null, media: () => [] } })
}
export function removeFromCache(id) {
  cache.evict({ id: `Message:${id}` })
  cache.gc()
}
export function clearUnread(conversationId) {
  cache.modify({ id: `Conversation:${conversationId}`, fields: { unread_count: () => 0 } })
}

// A message changed elsewhere (edited): patch the cached copy, if we hold one.
export function updateMessageInCache(message) {
  cache.modify({ id: `Message:${message._id}`, fields: { text_content: () => message.text_content, edited: () => !!message.edited } })
}

// Conversation state for this viewer. The archived list is its own cached list, so archiving moves the entry between the two.
export function setConversationState(id, patch) {
  cache.modify({ id: `Conversation:${id}`, fields: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, () => v])) })
}
export function moveConversation(id, archived) {
  const ref = `Conversation:${id}`
  cache.modify({
    fields: {
      conversations(list = [], { storeFieldName, toReference }) {
        const isArchived = storeFieldName.includes('"archived":true')
        const rest = list.filter(r => r.__ref !== ref)
        return archived === isArchived ? [toReference({ __typename: "Conversation", _id: id }), ...rest] : rest
      }
    }
  })
  setConversationState(id, { archived })
}
export function dropConversation(id) {
  cache.modify({ fields: { conversations: (list = []) => list.filter(r => r.__ref !== `Conversation:${id}`) } })
}
// After "delete chat" the cached thread must go too: the messages merge would otherwise keep the cleared history.
export function forgetThread(id) {
  cache.evict({ id: "ROOT_QUERY", fieldName: "messages", args: { conversation_id: id } })
  cache.gc()
}
