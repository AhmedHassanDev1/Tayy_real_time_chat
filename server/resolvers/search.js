import { query } from "../models/index.js"

// escape LIKE wildcards so user input is matched literally
const likeEscape=(s)=>String(s).replace(/[\\%_]/g,m=>'\\'+m)

export let searchQuery={
   async search(_,{value},{user_id}){
     if (!value) return []

     let {rows}=await query(
       `SELECT _id,name,image FROM users
        WHERE _id <> $1 AND name ILIKE $2
        ORDER BY name LIMIT 30`,
       [user_id,`%${likeEscape(value)}%`]
     )
     return rows
   }
}


export let searchType={
   async type({_id},{},{user_id}){
     let {rows:[isConversation]}=await query(
       'SELECT type FROM conversations WHERE members @> $1::text[] LIMIT 1',
       [[_id,user_id]]
     )
     if (isConversation) {
      return isConversation.type
    }
    return 'user'
   },
 async conversation_id({_id},{},{user_id}){
  let {rows:[conversation]}=await query(
    'SELECT _id FROM conversations WHERE members @> $1::text[] LIMIT 1',
    [[_id,user_id]]
  )
  if (conversation) {
     return conversation._id
  }
  return null
 }
}
