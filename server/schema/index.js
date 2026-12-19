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
}


# Types -----------------------------------------------------

type User{
  _id:ID!
  name:String
  image:String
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
  type:String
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
    conversations(limit:Int=25,offset:Int=0):[Conversation]
    conversation(conversation_id:ID!):Conversation
    search(value:String):[searchResultes]
    blocked_users:[User]
}

# Mutation ----------------------------------------------------
type Mutation{
    add_message(message:add_message):Message
    delete_message(message_id:ID!):String
    hide_message(message_id:ID!):String
    mark_read(conversation_id:ID!,message_id:ID):String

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
}
`
export default schema
