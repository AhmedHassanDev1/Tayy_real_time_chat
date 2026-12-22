const P = {
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-3.5-3.5", plus: "M12 5v14M5 12h14", back: "M15 5l-7 7 7 7",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8v.01", send: "M21 3L10 14M21 3l-7 18-4-8-8-4 19-6z",
  mic: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3", more: "M5 12h.01M12 12h.01M19 12h.01",
  close: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5", checks: "M18 6L7 17l-5-5M22 10l-7.5 7.5L13 16",
  clock: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2", alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 100-6 3 3 0 000 6z", group: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM17 11a3 3 0 100-6M21 19v-1a4 4 0 00-3-3.9",
  trash: "M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9", edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4", ban: "M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8",
  userplus: "M15 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M8.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19 8v6M16 11h6", chat: "M20 12a8 8 0 01-11.6 7.1L4 20l1-3.9A8 8 0 1120 12z",
  hide: "M4 4l16 16M10 6.3A9 9 0 0121 12a9 9 0 01-2.2 3.2M6.2 8A9 9 0 003 12a9 9 0 009 6 9 9 0 003.3-.6", play: "M8 5v14l11-7z", pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", crown: "M4 18h16M5 18L4 8l5 4 3-6 3 6 5-4-1 10",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  hangup: "M3 14c5-4 13-4 18 0l-1.5 3-4-1.5v-2.5a9 9 0 00-7 0V15.5l-4 1.5z",
  video: "M3 7h11v10H3zM14 11l7-4v10l-7-4z", videooff: "M3 7h11v10H3zM14 11l7-4v10l-7-4zM4 4l16 16",
  micoff: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0011 5.7M12 18v3M4 4l16 16",
  pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v8", bell: "M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4", belloff: "M6 16V11a6 6 0 019-5.2M18 11v5l2 2H4M10 21h4M4 4l16 16",
  archive: "M3 5h18v4H3zM5 9v10h14V9M10 13h4", reply: "M10 8L4 13l6 5M4 13h9a7 7 0 017 7", copy: "M9 9h11v11H9zM5 15V4h11", forward: "M14 8l6 5-6 5M20 13h-9a7 7 0 00-7 7",
  mailopen: "M3 10l9-6 9 6v9H3zM3 10l9 6 9-6", pencil: "M4 20l1-4L16 5l3 3L8 19z"
}
const SOLID = new Set(["play", "pause"])
export default function Icon({ n, className = "", style, flip, label }) {
  return (
    <svg className={`ic ${flip ? "flip" : ""} ${className}`} style={style} viewBox="0 0 24 24" aria-hidden={label ? undefined : "true"} role={label ? "img" : undefined} aria-label={label} focusable="false">
      <path d={P[n]} />
    </svg>
  )
}
export const solid = SOLID
