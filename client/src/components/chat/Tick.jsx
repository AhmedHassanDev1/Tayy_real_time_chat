import { useRef } from "react"
import Icon from "./Icon"
// sending | failed | sent | delivered | read. Animates when the state changes, not on first paint.
export default function Tick({ s }) {
  const prev = useRef(s)
  const fresh = prev.current !== s
  prev.current = s
  if (!s) return null
  const name = s === "read" || s === "delivered" ? "checks" : s === "sent" ? "check" : s === "failed" ? "alert" : "clock"
  return <span key={s} className={`tick ${s === "read" ? "read" : ""} ${s === "failed" ? "failed" : ""} ${fresh ? "new" : ""}`}><Icon n={name} /></span>
}
