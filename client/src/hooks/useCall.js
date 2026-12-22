"use client"
import { useReactiveVar } from "@apollo/client"
import { useEffect } from "react"
import { socketVar } from "@/store"
import { attach, callOnlineVar, callVar } from "@/utils/call"

// Mounted once (CallLayer): wires the call events to whichever socket is live, returns the call state.
export default function useCall() {
  const sock = useReactiveVar(socketVar)
  useEffect(() => (sock ? attach(sock) : undefined), [sock])
  return useReactiveVar(callVar)
}

// True when the header call buttons must be disabled: a call is in progress or the socket is down.
export function useCallBlocked() {
  const c = useReactiveVar(callVar), online = useReactiveVar(callOnlineVar)
  return c.phase !== "idle" || !online
}
