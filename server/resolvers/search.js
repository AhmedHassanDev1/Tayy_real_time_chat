import { searchUsers } from "../Services/users.js"

export const searchQuery = {
  search: (_, { value }, { user_id }) => searchUsers(user_id, value)
}
