import { setPresencePrivacy } from "../Services/conversationState.js"
import { listCalls } from "../Services/calls.js"
import { getMe, updateProfile, blockUser, unblockUser, blockedUsers } from "../Services/users.js"

export const userQuery = {
  me: (_, __, { user_id }) => getMe(user_id),
  blocked_users: (_, __, { user_id }) => blockedUsers(user_id),
  calls: (_, { limit }, { user_id }) => listCalls(user_id, limit)
}

export const userMutation = {
  edite_user: async (_, args, { user_id }) => { await updateProfile(user_id, args); return "updated" },
  set_privacy: async (_, { show_presence }, { user_id }) => { await setPresencePrivacy(user_id, show_presence); return "updated" },
  block_user: async (_, args, { user_id }) => { await blockUser(user_id, args.user_id); return "blocked" },
  unblock_user: async (_, args, { user_id }) => { await unblockUser(user_id, args.user_id); return "unblocked" }
}
