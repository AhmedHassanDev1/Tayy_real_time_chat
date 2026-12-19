import { getMe, updateProfile, blockUser, unblockUser, blockedUsers } from "../Services/users.js"

export const userQuery = {
  me: (_, __, { user_id }) => getMe(user_id),
  blocked_users: (_, __, { user_id }) => blockedUsers(user_id)
}

export const userMutation = {
  edite_user: async (_, args, { user_id }) => { await updateProfile(user_id, args); return "updated" },
  block_user: async (_, args, { user_id }) => { await blockUser(user_id, args.user_id); return "blocked" },
  unblock_user: async (_, args, { user_id }) => { await unblockUser(user_id, args.user_id); return "unblocked" }
}
