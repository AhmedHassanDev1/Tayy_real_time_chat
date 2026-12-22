import { client } from "@/components/providers/apollo"
import { add_message, edit_message } from "@/graphql/mutations"
import { activeVar, outboxVar, toast } from "@/store"
import { addMessageToCache, refreshConversations } from "@/utils/cache"
import { T } from "@/utils/strings"

export const aliases = {}
const patch = (clientId, change) => outboxVar(outboxVar().map(m => (m.clientId === clientId ? { ...m, ...change } : m)))
const drop = clientId => outboxVar(outboxVar().filter(m => m.clientId !== clientId))

// files: [{ file, url, type }]. reply: the answered message as the server shows it ({ _id, sender_id, sender_name, text_content, kind }). The same clientId is reused on retry, so the server stores a message once.
export async function sendMessage({ convId, receiverId, text, files = [], kind, reply, clientId = crypto.randomUUID() }) {
  const existing = outboxVar().find(m => m.clientId === clientId)
  if (existing) patch(clientId, { status: "sending" })
  else outboxVar([...outboxVar(), { clientId, key: convId || `new:${receiverId}`, convId, receiverId, text, files, kind, reply, createdAt: Date.now(), status: "sending" }])
  try {
    const { data } = await client.mutate({
      mutation: add_message,
      variables: {
        message: {
          conversation_id: convId || undefined,
          Receiver_id: convId ? undefined : receiverId,
          text_content: text || undefined,
          media: files.length ? files.map(f => f.file) : undefined,
          client_message_id: clientId,
          reply_to_id: reply?._id || undefined
        }
      }
    })
    const message = data.add_message
    aliases[message._id] = clientId
    addMessageToCache(message, { force: true })
    drop(clientId)
    const a = activeVar()
    if (!convId && a && !a.id && a.person?._id === receiverId) activeVar({ id: message.conversation_id })
    refreshConversations()
  } catch (error) {
    patch(clientId, { status: "failed" })
    return error
  }
}
export const retryMessage = item => sendMessage({ ...item })
export const dismissFailed = clientId => drop(clientId)

// The response is normalised into Message:<id>, so the open thread and the chat list update on their own.
export async function editMessage(id, text) {
  try { await client.mutate({ mutation: edit_message, variables: { message_id: id, text_content: text } }); refreshConversations() }
  catch (e) { toast(e.message || T[document.documentElement.lang === "ar" ? "ar" : "en"].sendFailEdit) }
}
