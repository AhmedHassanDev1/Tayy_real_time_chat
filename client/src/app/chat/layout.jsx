"use client"

import AsideBar from "@/components/asideBar";
import Chat from "@/components/sections/chat/index"
import { useSession } from "next-auth/react"
import { useEffect } from "react";
import { makeVar } from '@apollo/client';
import { io } from "socket.io-client"
import { defaultPublicSetting } from "@/options";
import { addMessage, deleteMessage } from "@/utils/cach_crud";
import { scrollToBottomChat } from "@/utils";
import { client } from "@/components/providers/apollo";
import { mark_read } from "@/graphql/mutations";


// create reactive variables
export const socket = makeVar({});
export const Current_conversation=makeVar(null)
export const searchResultes=makeVar({resultes:[],loading:false,searching:false,value:''})
export const PublicSetting=makeVar(defaultPublicSetting)


function page({children}) {
  let {data}=useSession()
  let userId=data?.user?._id

  useEffect(()=>{
    if(!userId) return

    let socketIO=io(process.env.NEXT_PUBLIC_SOCKET_IO,{withCredentials:true})
    let connectedOnce=false
    let refetchChat=()=>client.refetchQueries({include:['conversations','messages']})

    socketIO.on("connect",()=>{
      // share socket io
      socket(socketIO)
      if(connectedOnce) refetchChat()
      connectedOnce=true
    })

    socketIO.on('message-reception',(message)=>{
      let open=Current_conversation()?._id===message.conversation_id
      if(open){
        addMessage(message)
        setTimeout(scrollToBottomChat,10)
      }
      if(message.sender_id!==userId){
        if(open) client.mutate({mutation:mark_read,variables:{conversation_id:message.conversation_id,message_id:message._id}}).catch(console.error)
        socketIO.emit('message-delivered',{conversation_id:message.conversation_id,message_id:message._id})
      }
      client.refetchQueries({include:['conversations']})
    })

    socketIO.on('Receive-deleted-message',(message_id)=>{
      deleteMessage(message_id)
    })

    // presence dots come from the conversation list
    let refetchList=()=>client.refetchQueries({include:['conversations']})
    socketIO.on('online',refetchList)
    socketIO.on('offline',refetchList)

    socketIO.on('conversation-updated',()=>{
      refetchChat()
    })

    return ()=>{
      socketIO.off()
      socketIO.disconnect()
    }
  },[userId])


  return (
    <main className="chat-page">
        <AsideBar/>
        {children}

        <Chat/>
    </main>
  )
}

export default page

