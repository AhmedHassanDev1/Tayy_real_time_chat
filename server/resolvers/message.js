import { query } from "../models/index.js"
import { UploadImage } from "../utils/uploads.js"

export let messageType={
     async Status(message,_,{user_id}){

      let sender_id=message?.sender_id
      let convertDeletes=message.deletes.map(el=>String(el))
      if (convertDeletes.includes(String(user_id))||convertDeletes.includes(String(sender_id))) {

        return 'deleted'
      }else{
        return 'send'
      }
     }
}

export let messageQuery={
    async messages(_,{conversation_id,offset,limit}){

     if (conversation_id) {
       let {rows}=await query(
         `SELECT * FROM messages WHERE conversation_id=$1
          ORDER BY "createdAt" ASC OFFSET $2 LIMIT $3`,
         [conversation_id,offset,limit]
       )
      return rows
     }
     return []
    }

}

export let messageMutation={
  async add_message(_,{message:{conversation_id,text_content,Receiver_id,media=[]}},{user_id}){
    if(!conversation_id){
      let {rows:[conversationExists]}=await query(
        `SELECT _id FROM conversations
         WHERE members @> $1::text[] AND cardinality(members)=2 LIMIT 1`,
        [[user_id,Receiver_id]]
      )
        if (conversationExists) {
          conversation_id=conversationExists._id
        } else{
          let {rows:[conversation]}=await query(
            `INSERT INTO conversations (members,type) VALUES ($1::text[],'conversation') RETURNING _id`,
            [[user_id,Receiver_id]]
          )
           conversation_id=conversation._id
        }
    }
    let mediaInfo=[]
    let fileInfo={}
    if(media?.length){
      for (let i = 0; i < media.length; i++) {
        fileInfo= await UploadImage(media[i])
         mediaInfo.push(fileInfo)
      }
    }

    let type ='';
    if (text_content) {
        type='text'
    }else if(mediaInfo.length) {
         type=mediaInfo[0].type
    }

    if (conversation_id) {
      let {rows:[message]}=await query(
        `INSERT INTO messages (sender_id,conversation_id,text_content,type,media)
         VALUES ($1,$2,$3,$4,$5::jsonb) RETURNING *`,
        [user_id,conversation_id,text_content??null,type,JSON.stringify(mediaInfo)]
      )
      // bump the conversation so it sorts to the top of the list
      await query('UPDATE conversations SET "updatedAt"=now() WHERE _id=$1',[conversation_id])
      return message
     }

  },
  async delete_message(){},

}
