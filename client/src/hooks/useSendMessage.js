import { useMutation } from "@apollo/client"
import { add_message } from "@/graphql/mutations"
import { messageQuery } from "@/graphql/queries"
import { Current_conversation } from "@/app/chat/layout"
import { client } from "@/components/providers/apollo"
import { scrollToBottomChat } from "@/utils"

export let checkTypeMessage=(message)=>{
   console.log(message.media);
   if (message?.text_content?.length)  return 'text'
   if(message?.media?.length){
      if(message.media[0]?.type.startsWith('image')) return 'image'
      if(message.media[0]?.type.startsWith('video')) return 'video'
      if(message.media[0]?.type.startsWith('audio')) return 'audio'
   }
   return null
}

export let Create_temporary_media=(media)=>{
  if(!media)return null

  let mediaUrls=media.map(el=>{
   let url=  URL.createObjectURL(el)

   return {
     type:el.type.split('/')[0],
     url,

   }
  } )

  return mediaUrls
}

export let Create_temporary_message=(message,sender_id)=>{

   return {
      _id: Date.now(),
      conversation_id:message?.conversation_id || Date.now(),
      sender_id:sender_id,
      text_content:message?.text_content,
      createdAt:Date(),
      type:checkTypeMessage(message),
      __typename:'Message',
      Status:'not-send',
      media:Create_temporary_media(message?.media)
   }

}

export default function userSendMessage(sender_id){
    let [addMessage]=useMutation(add_message,{
      onCompleted(data){
        // new chat started from search: the server created the conversation
        let conversation=Current_conversation()
        if(!conversation?._id && data?.add_message?.conversation_id){
          Current_conversation({...conversation,_id:data.add_message.conversation_id})
          client.refetchQueries({include:['conversations']})
        }
      },
      update(cache,{data: { add_message }}) {
        // the merge policy on messages dedupes by reference and keeps ascending order
        cache.updateQuery({query:messageQuery,variables:{conversation_id:add_message.conversation_id}},(data)=>({
          messages:[...(data?.messages||[]),add_message]
        }))
      }
    });

  return (message)=>{

    addMessage({
        variables:{message:{...message,client_message_id:crypto.randomUUID()}},
        optimisticResponse:{
          add_message:{
             ...Create_temporary_message(message,sender_id)
          }
        }
    })

  }
}
