import { redis, query } from "../models/index.js";

export let connection=async(user_id,socket_id)=>{
  await redis.hSet("onlineUsers",user_id,socket_id)
}

export let disconnect=(user_id)=>{
   redis.hDel("onlineUsers",user_id)
   query('UPDATE users SET "Last_seen"=now() WHERE _id=$1',[user_id]).catch(err=>console.log(err.message))
}


export let sendMessage=async(io,message)=>{
  let conversation_id=message?.conversation_id

  let {rows:[conversation]}=await query('SELECT members FROM conversations WHERE _id=$1',[conversation_id])
  let Members=conversation?.members.filter(el=>String(el)!==message.sender_id)

  Members?.forEach(async(el) => {
    let socket_id=await redis.hGet("onlineUsers",String(el))

    if (socket_id) return io.to(socket_id).emit('message-reception',message)
  });
}


export let deleteMessage=async(io,user_id,DeletionType,message_id)=>{
   let {rows:[message]}=await query('SELECT * FROM messages WHERE _id=$1',[message_id])
   let {rows:[conversation]}=await query('SELECT members FROM conversations WHERE _id=$1',[message.conversation_id])
   let members= conversation.members
  if (DeletionType=='for me'){
     await query('UPDATE messages SET deletes=$2::text[] WHERE _id=$1',[message_id,[user_id]])
  } else if(DeletionType=='everyone'){
     await query('UPDATE messages SET deletes=$2::text[] WHERE _id=$1',[message_id,members])
     members.forEach(async(el)=>{
       let socket_id=await redis.hGet('onlineUsers',String(el))
       io.to(socket_id).emit('Receive-deleted-message',message_id)
     })
   }

}


export let typeing=async(id)=>{

}
