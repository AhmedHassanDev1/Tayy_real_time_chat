import { userQuery, userMutation } from "./user.js"
import { messageQuery, messageMutation } from "./message.js"
import { conversationQuery, conversationMutation } from "./conversation.js"
import { searchQuery } from "./search.js"
import GraphQLUpload from 'graphql-upload/GraphQLUpload.mjs'

const resolvers = {
  Upload: GraphQLUpload,
  Query: { ...userQuery, ...messageQuery, ...conversationQuery, ...searchQuery },
  Mutation: { ...userMutation, ...messageMutation, ...conversationMutation }
}

export default resolvers
