import "./chat.css"
import "./actions.css"
import "./call.css"
import ChatApp from "@/components/chat/ChatApp"

export const metadata = { title: "Chats — Tayy" }
export default function ChatLayout({ children }) {
  return <><ChatApp />{children}</>
}
