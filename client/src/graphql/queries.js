import { gql } from "@apollo/client"

const MESSAGE_FIELDS = `
  _id
  sender_id
  conversation_id
  text_content
  createdAt
  type
  Status
  receipt
  edited
  forwarded
  reply_to { _id sender_id sender_name text_content kind }
  media { url type }
`

export const meQuery = gql`query me { me { _id name image show_presence } }`

export const searchQuery = gql`
  query search($value: String) {
    search(value: $value) { _id name image type conversation_id }
  }
`

export const conversationsQuery = gql`
  query conversations($limit: Int, $offset: Int, $archived: Boolean) {
    conversations(limit: $limit, offset: $offset, archived: $archived) {
      _id
      image
      name
      IsOnline
      type
      members_count
      unread_count
      my_role
      pinned
      archived
      muted
      marked_unread
      members { _id name image }
      last_message {
        _id
        sender_id
        text_content
        createdAt
        Status
        receipt
        type
        media { type }
      }
    }
  }
`

export const messageQuery = gql`
  query messages($conversation_id: ID, $limit: Int, $offset: Int) {
    messages(conversation_id: $conversation_id, limit: $limit, offset: $offset) { ${MESSAGE_FIELDS} }
  }
`

export const blockedQuery = gql`query blocked { blocked_users { _id name image } }`

export const searchMessagesQuery = gql`
  query search_messages($value: String!, $limit: Int) {
    search_messages(value: $value, limit: $limit) { _id sender_id conversation_id text_content createdAt type Status }
  }
`
export const callsQuery = gql`
  query calls($limit: Int) { calls(limit: $limit) { _id conversation_id media state direction createdAt duration peer { _id name image } } }
`
