import { editMessage, forwardMessages, searchMessages } from "../Services/messageActions.js"
import { sendMessage, listMessages, markReceipt, deleteForEveryone, hideMessage } from "../Services/chat.js"

export const messageQuery = {
  messages: (_, { conversation_id, limit, offset, after_id }, { user_id }) =>
    listMessages(user_id, conversation_id, { limit, offset, afterId: after_id }),
  search_messages: (_, { value, limit }, { user_id }) => searchMessages(user_id, value, limit)
}

export const messageMutation = {
  add_message: (_, { message = {} }, { user_id }) => sendMessage(user_id, {
    conversationId: message?.conversation_id,
    receiverId: message?.Receiver_id,
    text: message?.text_content,
    media: message?.media,
    clientId: message?.client_message_id,
    replyToId: message?.reply_to_id
  }),
  edit_message: (_, { message_id, text_content }, { user_id }) => editMessage(user_id, message_id, text_content),
  forward_message: (_, { message_id, conversation_ids }, { user_id }) => forwardMessages(user_id, message_id, conversation_ids),
  delete_message: async (_, { message_id }, { user_id }) => { await deleteForEveryone(user_id, message_id); return "deleted" },
  hide_message: async (_, { message_id }, { user_id }) => { await hideMessage(user_id, message_id); return "hidden" },
  mark_read: async (_, { conversation_id, message_id }, { user_id }) => { await markReceipt(user_id, conversation_id, message_id, "read"); return "read" }
}
