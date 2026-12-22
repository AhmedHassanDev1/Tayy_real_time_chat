"use client"
import { useEffect, useRef, useState } from "react"
import { setOverlay } from "@/store"
import { useT } from "@/hooks/chat"
import Icon from "./Icon"

export default function Viewer({ list, i, from }) {
  const { t, lang } = useT()
  const rtl = lang === "ar"
  const [cur, setCur] = useState(i)
  const [out, setOut] = useState(false)
  const img = useRef(null), root = useRef(null), x0 = useRef(null), first = useRef(true)
  const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n)
  const close = () => { setOut(true); setTimeout(() => setOverlay({ viewer: null }), 220) }
  const go = (d, anim = d) => {
    setCur(c => (c + d + list.length) % list.length)
    if (!rm()) img.current?.animate([{ transform: `translateX(${anim * 60}px) scale(.94)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: css("--spring") })
  }

  // fly out of the thumbnail that was tapped
  useEffect(() => {
    const el = img.current
    if (!el || !from || rm()) return
    const run = () => {
      const b = el.getBoundingClientRect()
      el.animate([{ transform: `translate(${from.left - b.left + (from.width - b.width) / 2}px, ${from.top - b.top + (from.height - b.height) / 2}px) scale(${from.width / b.width})`, borderRadius: "10px" }, { transform: "none", borderRadius: "18px" }], { duration: 650, easing: css("--settle") })
    }
    el.decode?.().catch(() => {}).then(run)
  }, []) // eslint-disable-line
  useEffect(() => {
    const onKey = e => {
      if (e.key === "Escape") { e.stopPropagation(); close() }
      else if (e.key === "ArrowRight") go(rtl ? -1 : 1, rtl ? -1 : 1)
      else if (e.key === "ArrowLeft") go(rtl ? 1 : -1, rtl ? 1 : -1)
    }
    document.addEventListener("keydown", onKey, true)
    root.current?.querySelector(".v-x")?.focus()
    return () => document.removeEventListener("keydown", onKey, true)
  }, [rtl]) // eslint-disable-line
  useEffect(() => { root.current?.querySelector(".v-strip .on")?.scrollIntoView({ inline: "center", block: "nearest" }) }, [cur])

  return (
    <div className={`viewer ${out ? "out" : ""}`} ref={root} role="dialog" aria-modal="true" aria-label={t.photo}
      onClick={e => { if (e.target === e.currentTarget || e.target.classList.contains("v-stage")) close() }}
      onPointerDown={e => { x0.current = e.clientX }}
      onPointerUp={e => { if (x0.current != null && Math.abs(e.clientX - x0.current) > 50 && e.target.closest(".v-stage")) go(e.clientX < x0.current ? 1 : -1, (e.clientX < x0.current ? 1 : -1) * (rtl ? -1 : 1)); x0.current = null }}>
      <button className="v-x" aria-label={t.close} onClick={close}><Icon n="close" /></button>
      <div className="v-count">{cur + 1} / {list.length}</div>
      <button className="v-nav prev" aria-label={t.viewerPrev} onClick={() => go(-1)}><Icon n="back" flip /></button>
      <div className="v-stage"><img ref={img} src={list[cur]} alt={t.photo} draggable="false" /></div>
      <button className="v-nav next" aria-label={t.viewerNext} onClick={() => go(1)}><Icon n="back" flip /></button>
      <div className="v-strip">
        {list.map((u, n) => (
          <button key={u + n} className={n === cur ? "on" : ""} aria-label={`${n + 1}`} onClick={() => go(n - cur, n > cur ? 1 : -1)}><img src={u} alt="" draggable="false" /></button>
        ))}
      </div>
    </div>
  )
}
