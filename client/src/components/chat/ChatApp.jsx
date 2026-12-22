"use client"
import RopeLoader from "@/components/RopeLoader"
import { useReactiveVar } from "@apollo/client"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { activeVar, closeOverlays, overlayVar, searchVar, setOverlay, setUi, uiVar } from "@/store"
import { useActive, useConversations, useMe, useT } from "@/hooks/chat"
import useRealtime from "@/hooks/useRealtime"
import CallLayer from "./CallLayer"
import ChatView from "./ChatView"
import InfoPanel from "./InfoPanel"
import Overlays from "./Overlays"
import Rail from "./Rail"
import SidePanel from "./SidePanel"
import { closeConversation } from "./actions"

export default function ChatApp() {
  const { status } = useSession()
  const router = useRouter()
  const { t } = useT()
  const me = useMe()
  const online = useRealtime(me._id)
  const ui = useReactiveVar(uiVar)
  const a = useActive()
  const { loading } = useConversations()

  useEffect(() => { if (status === "unauthenticated") router.replace("/login") }, [status, router])
  // the open chat disappeared (left the group, removed): go back to the list
  const seen = useRef(null)
  useEffect(() => {
    if (a.conv) seen.current = a.id
    else if (a.id && seen.current === a.id && !loading) { seen.current = null; activeVar(null); closeConversation() }
  }, [a.id, a.conv, loading])
  useEffect(() => { if (!a.open && ui.info) setUi({ info: false }) }, [a.open, ui.info])

  useEffect(() => {
    const key = e => {
      const field = /INPUT|TEXTAREA/.test(document.activeElement?.tagName)
      if ((e.key === "/" && !field) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); document.getElementById("q")?.focus(); return }
      if (e.key !== "Escape") return
      const o = overlayVar()
      if (o.viewer) return
      if (o.menu || o.sheet) closeOverlays()
      else if (searchVar()) searchVar("")
      else if (uiVar().info) setUi({ info: false })
      else if (activeVar() && innerWidth < 760) closeConversation()
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [])

  if (status === "loading") return <div className="boot" aria-busy="true"><RopeLoader size={132} /></div>
  return (
    <div className={`app ${ui.info ? "info-open" : ""}`} id="app" data-view={ui.view} data-active={a.open ? "true" : undefined}>
      <Rail />
      <SidePanel />
      <ChatView />
      <InfoPanel />
      <Overlays />
      <CallLayer />
      {!online && <div className="offline" role="status">{t.offline}</div>}
    </div>
  )
}
