"use client"
import { useEffect, useRef, useState } from "react"
import { useReactiveVar } from "@apollo/client"
import { editVar, replyVar, socketVar, toast } from "@/store"
import { useActive, useMe, useT } from "@/hooks/chat"
import { fmt, mm } from "@/utils/format"
import { editMessage, sendMessage } from "@/utils/send"
import { quoteIcon, quoteText } from "@/utils/messages"
import Icon from "./Icon"

const MAX_FILES = 10, MAX_BYTES = 10 * 1024 * 1024

export default function Composer({ convId, receiverId }) {
  const { t } = useT()
  const me = useMe(), { conv } = useActive()
  const reply = useReactiveVar(replyVar), edit = useReactiveVar(editVar)
  const [text, setText] = useState("")
  const [files, setFiles] = useState([])
  const [rec, setRec] = useState(null) // { t0, sec, bars }
  const [fly, setFly] = useState(false)
  const actRef = useRef(null), audio = useRef(null), recPing = useRef(0)
  const ta = useRef(null), recorder = useRef(null), chunks = useRef([]), timer = useRef(null), typingAt = useRef(0), idle = useRef(null)

  const ready = !!text.trim() || files.length > 0 || !!rec
  const typing = (on, kind) => { const s = socketVar(); if (s && convId) s.emit("typing", { conversation_id: convId, isTyping: on, ...(kind && { kind }) }) }
  const autosize = () => { const el = ta.current; if (!el) return; el.style.height = "46px"; el.style.height = Math.min(el.scrollHeight, 132) + "px" }

  useEffect(() => { replyVar(null); editVar(null); setText(""); setFiles([]); autosize(); return () => { typing(false); clearTimeout(idle.current); replyVar(null); editVar(null) } }, [convId, receiverId]) // eslint-disable-line
  // editing a message puts its text in the field
  useEffect(() => { if (edit) { setText(edit.text); requestAnimationFrame(() => { autosize(); ta.current?.focus() }) } }, [edit?._id]) // eslint-disable-line
  const cancelEdit = () => { editVar(null); setText(""); requestAnimationFrame(autosize) }
  useEffect(() => () => { clearInterval(timer.current); audio.current?.close().catch(() => {}); recorder.current?.stream?.getTracks().forEach(x => x.stop()) }, [])
  useEffect(() => { if (matchMedia("(pointer:fine)").matches) ta.current?.focus({ preventScroll: true }) }, [convId, receiverId])

  const onInput = e => {
    setText(e.target.value); autosize()
    if (Date.now() - typingAt.current > 2500) { typingAt.current = Date.now(); typing(true) }
    clearTimeout(idle.current); idle.current = setTimeout(() => { typingAt.current = 0; typing(false) }, 3000)
  }
  const submit = e => {
    e?.preventDefault()
    if (rec) return stop(true)
    const body = text.trim()
    if (edit) {
      if (!body) return
      if (body !== edit.text) editMessage(edit._id, body)
      return cancelEdit()
    }
    if (!body && !files.length) return
    sendMessage({ convId, receiverId, text: body, files, reply: replyVar() || undefined }); replyVar(null)
    setText(""); setFiles([]); typingAt.current = 0; typing(false); clearTimeout(idle.current)
    requestAnimationFrame(autosize)
    setFly(true); setTimeout(() => setFly(false), 620)
  }
  const pick = e => {
    const list = [...e.target.files]; e.target.value = ""
    const next = [...files]
    for (const f of list) {
      if (!f.type.startsWith("image/")) { toast(t.onlyImages); continue }
      if (f.size > MAX_BYTES) { toast(t.tooBig); continue }
      if (next.length >= MAX_FILES) { toast(t.tooMany); break }
      next.push({ file: f, url: URL.createObjectURL(f), type: "image" })
    }
    setFiles(next)
  }
  const unpick = i => { URL.revokeObjectURL(files[i].url); setFiles(files.filter((_, k) => k !== i)) }

  async function start() {
    if (edit) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(m => window.MediaRecorder?.isTypeSupported?.(m))
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      r.ondataavailable = e => e.data.size && chunks.current.push(e.data)
      r.start()
      recorder.current = r
      const t0 = Date.now()
      // real microphone level drives the waveform and the ring around the send button
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser()
      an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an)
      const buf = new Uint8Array(an.fftSize)
      audio.current = ac
      typing(true, "recording"); recPing.current = Date.now()
      setRec({ t0, sec: 0, bars: Array.from({ length: 30 }, () => 3) })
      timer.current = setInterval(() => {
        if (Date.now() - recPing.current > 2500) { recPing.current = Date.now(); typing(true, "recording") }
        an.getByteTimeDomainData(buf)
        let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2
        const level = Math.min(1, Math.sqrt(sum / buf.length) * 4.5)
        actRef.current?.style.setProperty("--lvl", level.toFixed(2))
        setRec(x => x && { ...x, sec: Math.floor((Date.now() - x.t0) / 1000), bars: [...x.bars.slice(1), 3 + level * 21] })
      }, 70)
    } catch { toast(t.micDenied) }
  }
  function stop(doSend) {
    clearInterval(timer.current); audio.current?.close().catch(() => {}); audio.current = null
    actRef.current?.style.setProperty("--lvl", "0"); typing(false)
    const r = recorder.current
    if (!r) return setRec(null)
    r.onstop = () => {
      r.stream.getTracks().forEach(x => x.stop())
      if (doSend && chunks.current.length) {
        const type = r.mimeType || "audio/webm"
        const file = new File(chunks.current, `voice.${type.includes("mp4") ? "m4a" : "webm"}`, { type })
        sendMessage({ convId, receiverId, kind: "voice", files: [{ file, url: URL.createObjectURL(file), type: "audio" }], reply: replyVar() || undefined }); replyVar(null)
        setFly(true); setTimeout(() => setFly(false), 620)
      }
    }
    r.stop(); recorder.current = null; setRec(null)
  }

  const who = reply && (reply.sender_id === me._id ? t.you : reply.sender_name || conv?.name || "")
  const rIcon = reply && quoteIcon(reply.kind)
  return (
    <form className={`composer ${rec ? "is-rec" : ""}`} onSubmit={submit}>
      {(reply || edit) && (
        <div className="rbar" role="group" aria-label={edit ? t.editingMsg : fmt(t.replyingTo, { name: who })}>
          <Icon n={edit ? "pencil" : "reply"} />
          <span className="rt"><b dir="auto">{edit ? t.editingMsg : fmt(t.replyingTo, { name: who })}</b><span dir="auto">{!edit && rIcon && <Icon n={rIcon} />}{edit ? edit.text : quoteText(reply, t)}</span></span>
          <button type="button" aria-label={t.close} onClick={edit ? cancelEdit : () => replyVar(null)}><Icon n="close" /></button>
        </div>
      )}
      {files.length > 0 && (
        <div className="tray">
          {files.map((f, i) => (
            <div className="chip" key={f.url}><img src={f.url} alt="" /><button type="button" aria-label={t.close} onClick={() => unpick(i)}><Icon n="close" /></button></div>
          ))}
        </div>
      )}
      <div className="c-row">
        <label className="attach" aria-label={t.attach} tabIndex={0} onKeyDown={e => (e.key === "Enter" || e.key === " ") && e.currentTarget.querySelector("input").click()}>
          <Icon n="plus" /><input type="file" accept="image/*" multiple hidden onChange={pick} />
        </label>
        <div className="field">
          <textarea ref={ta} rows={1} dir="auto" value={text} placeholder={t.reply} aria-label={t.reply} onChange={onInput}
            onKeyDown={e => { if (e.key === "Escape" && (edit || reply)) { e.stopPropagation(); edit ? cancelEdit() : replyVar(null); return } if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer:fine)").matches) submit(e) }} />
        </div>
        <div className="rec">
          <span className="rd" /><span className="tm">{mm(rec?.sec || 0)}</span>
          <span className="wave">{(rec?.bars || []).map((h, i) => <i key={i} style={{ height: h }} />)}</span>
          <button type="button" className="discard" onClick={() => stop(false)}>{t.cancelRec}</button>
        </div>
        <div ref={actRef} className={`act ${ready ? "ready" : ""} ${fly ? "fly" : ""}`}>
          <button type="button" className="mic" aria-label={t.voice} onClick={start}><Icon n="mic" /></button>
          <button type="submit" className="send" aria-label={t.send}><Icon n="send" flip /></button>
        </div>
      </div>
    </form>
  )
}
