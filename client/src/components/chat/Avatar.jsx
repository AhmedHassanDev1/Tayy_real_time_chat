"use client"
import { memo, useState } from "react"
import { initials, tone } from "@/utils/format"

function Photo({ src }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) return null
  return <img className="ph" src={src} alt="" loading="lazy" onError={() => setBad(true)} />
}

// Photo on top, coloured initials underneath as the fallback.
export const Avatar = memo(function Avatar({ user, size = 52, dot, className = "" }) {
  const name = user?.name || ""
  return (
    <span className={`av ${className}`} data-tone={tone(name)} style={{ "--s": `${size}px` }}>
      {initials(name)}
      <Photo src={user?.image} />
      {dot ? <i className="dot" /> : null}
    </span>
  )
})

export const ConvAvatar = memo(function ConvAvatar({ conv, size = 52, noDot }) {
  if (conv?.type === "group") {
    const cells = (conv.members || []).slice(0, 4)
    return (
      <span className="av g" data-n={cells.length || 1} style={{ "--s": `${size}px` }}>
        {cells.map(m => (
          <i key={m._id} data-tone={tone(m.name)}>{initials(m.name)}<Photo src={m.image} /></i>
        ))}
        {!cells.length && <i data-tone={tone(conv.name)}>{initials(conv.name)}</i>}
      </span>
    )
  }
  return <Avatar user={{ name: conv?.name, image: conv?.image }} size={size} dot={!noDot && conv?.IsOnline} />
})
