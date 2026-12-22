const schema=`#graphql
# scalars ----------------------------------------------------

scalar Upload

# enum ----------------------------------------------------
enum searchResultesTypes{
    user
    conversation
    group
}

# inputs ----------------------------------------------------

input add_message{
  media:[Upload]
  conversation_id:ID
  text_content:String
  Receiver_id:ID
  "Makes retries safe: the same id from the same sender is stored once."
  client_message_id:ID
  "Id of the message this one answers (same conversation)."
  reply_to_id:ID
}


# Types -----------------------------------------------------

type User{
  _id:ID!
  name:String
  image:String
  "Only returned for the viewer's own profile (me)."
  show_presence:Boolean
}

type searchResultes{
  _id:ID!
  conversation_id:ID
  name:String
  image:String
  type:searchResultesTypes
}

type Conversation{
  _id:ID!
  name:String
  image:String
  IsOnline:Boolean
  type:String
  members:[User]
  members_count:Int
  last_message:Message
  unread_count:Int
  my_role:String
  pinned:Boolean
  archived:Boolean
  muted:Boolean
  "Manually flagged unread by the viewer; cleared by mark_read."
  marked_unread:Boolean
}

"The message a reply answers. kind: text | image | audio | video | call | deleted"
type Reply{
  _id:ID!
  sender_id:ID
  sender_name:String
  text_content:String
  kind:String
}

type Call{
  _id:ID!
  conversation_id:ID!
  peer:User
  media:String
  "ringing | active | ended | missed | declined | cancelled | failed"
  state:String
  "out | in, relative to the viewer"
  direction:String
  createdAt:String
  "seconds, 0 unless the call was answered"
  duration:Int
}

type Message{
  _id:ID!
  sender_id:ID!
  conversation_id:ID!
  text_content:String
  media:[Media!]
  createdAt:String
  Status:String
  "sent | delivered | read, for the viewer's own messages"
  receipt:String
  "text | image | audio | video | call. For call, text_content is JSON: {call_id, media, state, duration}"
  type:String
  edited:Boolean
  forwarded:Boolean
  reply_to:Reply
}

type Media{
    url:String
    format:String
    type:String
}

# Query ----------------------------------------------------

type Query{
    me:User
    messages(conversation_id:ID,limit:Int=50,offset:Int=0,after_id:ID):[Message]
    conversations(limit:Int=25,offset:Int=0,archived:Boolean=false):[Conversation]
    conversation(conversation_id:ID!):Conversation
    search(value:String):[searchResultes]
    blocked_users:[User]
    "Messages matching the text, newest first, across the viewer's conversations."
    search_messages(value:String!,limit:Int=30):[Message]
    calls(limit:Int=30):[Call]
}

# Mutation ----------------------------------------------------
type Mutation{
    add_message(message:add_message):Message
    delete_message(message_id:ID!):String
    hide_message(message_id:ID!):String
    mark_read(conversation_id:ID!,message_id:ID):String
    edit_message(message_id:ID!,text_content:String!):Message
    forward_message(message_id:ID!,conversation_ids:[ID!]!):[Message]

    pin_conversation(conversation_id:ID!,pinned:Boolean!):String
    archive_conversation(conversation_id:ID!,archived:Boolean!):String
    mute_conversation(conversation_id:ID!,muted:Boolean!):String
    mark_unread(conversation_id:ID!,unread:Boolean!):String
    "Removes the chat from the viewer's list and clears their history; a new message brings it back."
    delete_conversation(conversation_id:ID!):String

    create_group(members:[ID!]!,name:String):Conversation
    add_members(conversation_id:ID!,members:[ID!]!):Conversation
    remove_member(conversation_id:ID!,user_id:ID!):String
    set_admin(conversation_id:ID!,user_id:ID!,admin:Boolean!):String
    rename_group(conversation_id:ID!,name:String!):Conversation
    leave_group(conversation_id:ID!):String
    delete_group(conversation_id:ID!):String

    block_user(user_id:ID!):String
    unblock_user(user_id:ID!):String
    edite_user(name:String,image:String):String
    set_privacy(show_presence:Boolean!):String
}
`
export default schema
