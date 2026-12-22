import { toast } from "@/store"

// What a replied-to message looks like in one line. r: { kind, text_content } as the server sends it.
export const quoteText = (r, t) =>
  r.kind === "image" ? r.text_content || t.photo : r.kind === "audio" ? t.voiceMsg : r.kind === "video" ? r.text_content || t.video
    : r.kind === "call" ? t.callVoice : r.kind === "deleted" ? t.deleted : r.text_content || ""
export const quoteIcon = kind => (kind === "image" || kind === "video" ? "camera" : kind === "audio" ? "mic" : kind === "call" ? "phone" : null)

export async function copyText(text, t) {
  try { await navigator.clipboard.writeText(text) } catch {
    const ta = document.createElement("textarea")
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0"
    document.body.appendChild(ta); ta.select()
    try { document.execCommand("copy") } catch {}
    ta.remove()
  }
  toast(t.copied)
}

export const focusComposer = () => requestAnimationFrame(() => document.querySelector(".field textarea")?.focus())

// scroll to a loaded message and flash it
export function jumpTo(id) {
  const el = document.querySelector(`.msg[data-id="${CSS.escape(id)}"]`)
  if (!el) return
  el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  el.classList.remove("hl"); void el.offsetWidth; el.classList.add("hl")
  setTimeout(() => el.classList.remove("hl"), 1500)
}
