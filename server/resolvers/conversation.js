import { listConversations, getConversation } from "../Services/chat.js"
import { createGroup, addMembers, removeMember, setAdmin, renameGroup, leaveGroup, deleteGroup } from "../Services/groups.js"

export const conversationQuery = {
  conversations: (_, { limit, offset }, { user_id }) => listConversations(user_id, { limit, offset }),
  conversation: (_, { conversation_id }, { user_id }) => getConversation(user_id, conversation_id)
}

export const conversationMutation = {
  create_group: (_, { members, name }, { user_id }) => createGroup(user_id, members, name),
  add_members: (_, { conversation_id, members }, { user_id }) => addMembers(user_id, conversation_id, members),
  remove_member: async (_, args, { user_id }) => { await removeMember(user_id, args.conversation_id, args.user_id); return "removed" },
  set_admin: async (_, args, { user_id }) => { await setAdmin(user_id, args.conversation_id, args.user_id, args.admin); return "updated" },
  rename_group: (_, { conversation_id, name }, { user_id }) => renameGroup(user_id, conversation_id, name),
  leave_group: async (_, { conversation_id }, { user_id }) => { await leaveGroup(user_id, conversation_id); return "left" },
  delete_group: async (_, { conversation_id }, { user_id }) => { await deleteGroup(user_id, conversation_id); return "deleted" }
}
