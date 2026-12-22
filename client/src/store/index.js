import { makeVar } from "@apollo/client"

// Everything the chat screens share. Server data lives in the Apollo cache; these hold UI and live state.
export const socketVar = makeVar(null)
export const activeVar = makeVar(null) // { id } an open conversation, or { id:null, person } a chat not created yet
export const uiVar = makeVar({ view: "list", info: false })
export const recVar = makeVar({}) // { [conversationId]: true } while someone there is recording a voice note
export const typingVar = makeVar({}) // { [conversationId]: userId[] }
export const outboxVar = makeVar([]) // messages being sent or failed
export const replyVar = makeVar(null) // the message the composer is answering: { _id, sender_id, sender_name, text_content, kind }
export const editVar = makeVar(null) // the own text message being edited: { _id, text }
export const searchVar = makeVar("")
export const overlayVar = makeVar({ sheet: null, menu: null, viewer: null, toast: null })

export const setUi = patch => uiVar({ ...uiVar(), ...patch })
export const setOverlay = patch => overlayVar({ ...overlayVar(), ...patch })

let toastTimer
export function toast(text) {
  setOverlay({ toast: text })
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => setOverlay({ toast: null }), 2600)
}
export const closeOverlays = () => setOverlay({ sheet: null, menu: null })
