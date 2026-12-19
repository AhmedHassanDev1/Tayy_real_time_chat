import { query, redis } from "../models/index.js"


export let conversationQuery={
 async conversations(_,{limit,offset},{user_id}){

      let {rows}=await query(
        `SELECT * FROM conversations WHERE $1 = ANY(members)
         ORDER BY "updatedAt" DESC OFFSET $2 LIMIT $3`,
        [user_id,offset,limit]
      )
    return rows
 }
}

export let conversationType={
     async IsOnline({members,type},_,{user_id}){
       if (type==='conversation') {
            let userId=members.filter(el=>String(el)!==user_id)

            let isOnline=await redis.hGet('onlineUsers',String(userId[0]))
            return  !!isOnline
        }
     },
    async members_count({members}){
         return members?.length
    } ,
    async name({name,members,type},_,{user_id}){
        if (type==='conversation') {
            let userId=members.filter(el=>String(el)!==user_id)
            if (type==='conversation') {
                let {rows:[user]}=await query('SELECT name FROM users WHERE _id=$1',[userId[0]])
                return user.name
            }else if (type==='grpup') {
                return name
            }

        }
    },
    async image({members,type},_,{user_id}){
        if (type==='conversation') {
            let userId=members.filter(el=>String(el)!==user_id)
            if (type==='conversation') {
                let {rows:[user]}=await query('SELECT image FROM users WHERE _id=$1',[userId[0]])
                return user.image
           }
        }
    },
    async members({_id,type},_,{user_id}){
        if (type=='group') {
            let {rows}=await query(
              `SELECT u._id,u.name,u.image FROM users u
               JOIN conversations c ON u._id = ANY(c.members)
               WHERE c._id=$1`,
              [_id]
            )
            return rows.filter(el=>String(el._id)!==user_id)
        }
        return null
    },
    async last_message({_id}){
        let {rows:[message]}=await query(
          'SELECT * FROM messages WHERE conversation_id=$1 ORDER BY "createdAt" DESC LIMIT 1',
          [_id]
        )
        return message ?? null
    }
 }

