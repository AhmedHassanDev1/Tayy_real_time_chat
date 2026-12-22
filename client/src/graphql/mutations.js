import { gql } from "@apollo/client"

export const add_message = gql`
  mutation add_message($message: add_message) {
    add_message(message: $message) {
      _id sender_id conversation_id text_content createdAt type Status receipt edited forwarded
      reply_to { _id sender_id sender_name text_content kind }
      media { url type }
    }
  }
`
export const mark_read = gql`
  mutation mark_read($conversation_id: ID!, $message_id: ID) { mark_read(conversation_id: $conversation_id, message_id: $message_id) }
`
const GROUP = `_id name image IsOnline type members_count my_role unread_count members { _id name image }`
export const create_group = gql`mutation create_group($members: [ID!]!, $name: String) { create_group(members: $members, name: $name) { ${GROUP} } }`
export const add_members = gql`mutation add_members($conversation_id: ID!, $members: [ID!]!) { add_members(conversation_id: $conversation_id, members: $members) { ${GROUP} } }`
export const remove_member = gql`mutation remove_member($conversation_id: ID!, $user_id: ID!) { remove_member(conversation_id: $conversation_id, user_id: $user_id) }`
export const rename_group = gql`mutation rename_group($conversation_id: ID!, $name: String!) { rename_group(conversation_id: $conversation_id, name: $name) { ${GROUP} } }`
export const leave_group = gql`mutation leave_group($conversation_id: ID!) { leave_group(conversation_id: $conversation_id) }`
export const block_user = gql`mutation block_user($user_id: ID!) { block_user(user_id: $user_id) }`
export const set_admin = gql`mutation set_admin($conversation_id: ID!, $user_id: ID!, $admin: Boolean!) { set_admin(conversation_id: $conversation_id, user_id: $user_id, admin: $admin) }`
export const unblock_user = gql`mutation unblock_user($user_id: ID!) { unblock_user(user_id: $user_id) }`
export const edite_user = gql`mutation edite_user($name: String) { edite_user(name: $name) }`

const MSG = "_id sender_id conversation_id text_content createdAt type Status receipt edited forwarded reply_to { _id sender_id sender_name text_content kind } media { url type }"
export const edit_message = gql`mutation edit_message($message_id: ID!, $text_content: String!) { edit_message(message_id: $message_id, text_content: $text_content) { ${MSG} } }`
export const forward_message = gql`mutation forward_message($message_id: ID!, $conversation_ids: [ID!]!) { forward_message(message_id: $message_id, conversation_ids: $conversation_ids) { ${MSG} } }`
export const pin_conversation = gql`mutation pin_conversation($conversation_id: ID!, $pinned: Boolean!) { pin_conversation(conversation_id: $conversation_id, pinned: $pinned) }`
export const archive_conversation = gql`mutation archive_conversation($conversation_id: ID!, $archived: Boolean!) { archive_conversation(conversation_id: $conversation_id, archived: $archived) }`
export const mute_conversation = gql`mutation mute_conversation($conversation_id: ID!, $muted: Boolean!) { mute_conversation(conversation_id: $conversation_id, muted: $muted) }`
export const mark_unread = gql`mutation mark_unread($conversation_id: ID!, $unread: Boolean!) { mark_unread(conversation_id: $conversation_id, unread: $unread) }`
export const delete_conversation = gql`mutation delete_conversation($conversation_id: ID!) { delete_conversation(conversation_id: $conversation_id) }`
export const set_privacy = gql`mutation set_privacy($show_presence: Boolean!) { set_privacy(show_presence: $show_presence) }`
