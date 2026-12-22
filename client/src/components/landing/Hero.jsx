"use client"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import "./demo.css"
import { seed } from "./demoData"
import { Av, Dots, I, Ic, Photo, Stack, Ticks, Viewer, Voice, rank } from "./DemoParts"

// The hero: headline + a fully client-side, fake-data Lamma chat that visitors can really use.
export default function Hero({ t, lang, setLang, signed }) {
  const D = t.demo
  const [convos, setConvos] = useState(() => seed(lang))
  const [active, setActive] = useState("g")
  const [view, setView] = useState("list")
  const [narrow, setNarrow] = useState(false)
  const [draft, setDraft] = useState("")
  const [fly, setFly] = useState(false)
  const [viewer, setViewer] = useState(null)
  const [chip, setChip] = useState(null)
  const [hl, setHl] = useState(false)

  const mainRef = useRef(null), demoRef = useRef(null), listRef = useRef(null), msgsRef = useRef(null), inputRef = useRef(null), backRef = useRef(null)
  const tops = useRef({}), stick = useRef(true), reduced = useRef(false), seen = useRef(false)
  const timers = useRef(new Set()), amb = useRef({ timers: new Set(), cids: new Set(), stopped: false, played: false })
  const seq = useRef(100), ix = useRef({})
  const live = useRef({}), cref = useRef([]), L = useRef(lang)
  live.current = { active, view, narrow }; cref.current = convos; L.current = lang

  const later = (fn, ms, set = timers.current) => { const id = setTimeout(() => { set.delete(id); fn() }, ms); set.add(id) }
  const upd = (cid, f) => setConvos(cs => cs.map(c => (c.id === cid ? f(c) : c)))
  const bump = (cid, f) => setConvos(cs => { const c = cs.find(x => x.id === cid); return c ? [f(c), ...cs.filter(x => x !== c)] : cs })
  const isOpen = cid => { const v = live.current; return v.active === cid && (!v.narrow || v.view === "chat") }
  const now = () => new Date().toLocaleTimeString(L.current === "ar" ? "ar-EG" : "en-US", { hour: "numeric", minute: "2-digit" })

  // Outgoing message: clock -> sent -> delivered -> read, then the other side types and answers.
  const send = (cid, msg) => {
    const id = ++seq.current
    stick.current = true
    bump(cid, c => ({ ...c, msgs: [...c.msgs, { id, who: null, st: "clock", time: now(), born: Date.now(), s: id % 6, ...msg }] }))
    const st = s => upd(cid, c => ({ ...c, msgs: c.msgs.map(x => (x.id === id ? { ...x, st: s } : x)) }))
    later(() => st("sent"), 500); later(() => st("delivered"), 1100); later(() => st("read"), 2100)
    later(() => incoming(cid, nextReply(cid, msg.kind), 1900), 2300)
  }
  const nextReply = (cid, kind) => {
    const c = cref.current.find(x => x.id === cid)
    const r = kind === "photos" ? c.rp : kind === "voice" ? c.rv : c.replies[(ix.current[cid] = (ix.current[cid] || 0) + 1) % c.replies.length]
    return { who: c.group ? r.from : "them", kind: "text", text: r.text }
  }
  // Incoming message: typing indicator (header + list row), then the bubble; row jumps to the top.
  const incoming = (cid, msg, ms, set = timers.current) => {
    upd(cid, c => ({ ...c, typing: true, typer: typeof msg.who === "number" ? msg.who : 0 }))
    later(() => {
      const open = isOpen(cid), id = ++seq.current
      bump(cid, c => ({ ...c, typing: false, unread: open ? 0 : c.unread + 1, msgs: [...c.msgs, { id, st: null, time: now(), born: Date.now(), s: 0, ...msg }] }))
    }, ms, set)
  }

  const stop = () => {
    const a = amb.current
    if (a.stopped) return
    a.stopped = true
    a.timers.forEach(clearTimeout); a.timers.clear()
    a.cids.forEach(cid => upd(cid, c => (c.typing ? { ...c, typing: false } : c))); a.cids.clear()
  }
  const ambient = () => {
    const a = amb.current
    a.played = true
    const say = cid => { a.cids.add(cid); incoming(cid, cref.current.find(x => x.id === cid).amb, 2000, a.timers) }
    say("n"); later(() => say("g"), 4600, a.timers)
  }

  const open = cid => {
    setViewer(null); setActive(cid); setView("chat")
    upd(cid, c => (c.unread ? { ...c, unread: 0 } : c))
  }

  // Language change (or first mount): reset the demo, arm the one-shot ambient sequence.
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const a = amb.current
    setConvos(seed(lang)); setActive("g"); setView("list"); setViewer(null); setDraft(""); tops.current = {}; ix.current = {}
    if (!a.stopped && !a.played) later(ambient, 4000, a.timers)
    return () => { timers.current.forEach(clearTimeout); timers.current.clear(); a.timers.forEach(clearTimeout); a.timers.clear(); a.cids.clear() }
  }, [lang]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { mainRef.current.inert = !!viewer }, [viewer])
  useEffect(() => {
    const el = demoRef.current
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < 600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // FLIP: rows slide to their new slot with a spring-ish ease.
  useLayoutEffect(() => {
    const ul = listRef.current
    if (!ul) return
    if (!ul.offsetParent) { tops.current = {}; return }
    ul.querySelectorAll("[data-cid]").forEach(el => {
      const id = el.dataset.cid, y = el.offsetTop, p = tops.current[id]
      if (p != null && p !== y && !reduced.current) el.animate([{ transform: `translateY(${p - y}px)` }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.34,1.3,.5,1)" })
      tops.current[id] = y
    })
  })

  // Keep the message list pinned to the bottom (new bubbles, typing, a stack opening) unless the visitor scrolled up.
  useLayoutEffect(() => {
    const el = msgsRef.current
    if (el) { el.scrollTop = el.scrollHeight; stick.current = true }
  }, [active, view, narrow])
  useEffect(() => {
    const el = msgsRef.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (stick.current) el.scrollTo({ top: el.scrollHeight, behavior: reduced.current ? "auto" : "smooth" }) })
    ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [active, view, narrow])

  // On narrow screens the list and the chat swap; move focus along so keyboard users are not dropped.
  useEffect(() => {
    if (!seen.current) { seen.current = true; return }
    if (!narrow) return
    if (view === "chat") backRef.current?.focus({ preventScroll: true })
    else listRef.current?.querySelector("[aria-current=true]")?.focus({ preventScroll: true })
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = e => {
    e.preventDefault()
    const v = draft.trim()
    if (!v) return
    send(active, { kind: "text", text: v }); setDraft(""); setFly(true); later(() => setFly(false), 650)
  }

  const run = id => {
    stop(); setChip(id); setHl(false)
    if (id === "lang") return setLang(lang === "en" ? "ar" : "en")
    if (id === "groups") return open("g")
    const cid = active
    open(cid)
    if (id === "ticks") { send(cid, { kind: "text", text: D.tickMsg }); setHl(true); later(() => setHl(false), 4200) }
    if (id === "typing") incoming(cid, nextReply(cid, "text"), 2600)
    if (id === "photos") send(cid, { kind: "photos", n: 4 })
    if (id === "voice") send(cid, { kind: "voice", dur: 14 })
  }

  const c = convos.find(x => x.id === active)
  const total = convos.reduce((s, x) => s + x.unread, 0)
  const lastMine = [...c.msgs].reverse().find(x => x.who === null)
  const chipInfo = t.try.chips.find(x => x.id === chip)
  const rtl = lang === "ar"
  const hasText = draft.trim().length > 0

  const preview = x => {
    const m = x.msgs[x.msgs.length - 1]
    const who = x.group && typeof m.who === "number" ? x.members[m.who].n + ": " : ""
    if (m.kind === "photos") return <><Ic d={I.image} cls="demo-pi" />{D.photos(m.n)}</>
    if (m.kind === "voice") return <><Ic d={I.mic2} cls="demo-pi" />{D.voiceMsg}</>
    return <>{who}{m.text}</>
  }
  const status = x => x.typing
    ? <span className="demo-st typing"><Dots />{x.group ? D.typingOf(x.members[x.typer].n) : D.typing}</span>
    : x.group ? <span className="demo-st">{x.sub}</span> : x.online ? <span className="demo-st on">{D.online}</span> : null

  const msg = (m, i, arr) => {
    const mine = m.who === null
    const mem = typeof m.who === "number" ? c.members[m.who] : null
    const showName = mem && arr[i - 1]?.who !== m.who
    const fresh = m.born && Date.now() - m.born < 800
    const meta = <span className="demo-meta">{m.time}{mine && <Ticks st={m.st} />}</span>
    return (
      <div key={m.id} className={"demo-r" + (mine ? " me" : "") + (fresh ? " demo-new" : "") + (hl && m.id === lastMine?.id ? " hl" : "")}>
        {c.group && !mine && <Av name={mem.n} ci={mem.ci} s={28} ring="var(--d0)" />}
        <div className="demo-m">
          {showName && <b className="demo-who" style={{ color: `var(--n${mem.ci})` }}>{mem.n}</b>}
          {m.kind === "text" && <div className="demo-b"><span dir="auto" className="demo-t">{m.text}</span>{meta}</div>}
          {m.kind === "voice" && <div className="demo-b"><Voice dur={m.dur} mine={mine} label={D.play} />{meta}</div>}
          {m.kind === "photos" && (
            <div className="demo-pw">
              <Stack m={m} label={D.photos(m.n)} toggle={D.spread} onOpen={i => setViewer({ n: Math.min(m.n, 4), s: m.s, i })} />
              <div className="demo-b demo-bmeta">{meta}</div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <section className="lp-hero lp-wrap" aria-labelledby="lp-h1" onPointerDown={stop} onKeyDown={stop} onFocus={stop}>
      <div className="lp-hero-grid">
        <div className="lp-hero-text">
          <h1 id="lp-h1" className="lp-h1">
            {t.hero.h1.split(" ").map((w, i) => <span key={i}><span className="lp-w" style={{ "--i": i }}>{w}</span>{" "}</span>)}
          </h1>
          <p className="lp-lead lp-in" style={{ "--d": "380ms" }}>{t.hero.sub}</p>
          <div className="lp-cta lp-in" style={{ "--d": "480ms" }}>
            {signed
              ? <Link href="/chat" className="lp-btn lp-btn-primary">{t.hero.open}</Link>
              : <>
                  <Link href="/signup" className="lp-btn lp-btn-primary">{t.hero.cta}</Link>
                  <Link href="/login" className="lp-btn lp-btn-ghost">{t.hero.login}</Link>
                </>}
          </div>
        </div>

        <div className="demo-slot lp-in" style={{ "--d": "300ms" }}>
          <div className="demo" ref={demoRef} data-view={view} data-hl={hl} role="group" aria-label={D.aria}>
            <div className="demo-main" ref={mainRef}>
              <div className="demo-rail" aria-hidden="true">
                <span className="demo-rail-logo"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.500c5.200 0 9.500 3.800 9.500 8.600S17.200 19.700 12 19.700c-.9 0-1.800-.1-2.600-.3L5 21.500l1-3.900C4 16 2.500 13.700 2.500 11.100 2.500 6.300 6.800 2.500 12 2.500z" /></svg></span>
                <span className="demo-rail-btn on"><Ic d={I.chat} />{total > 0 && <b key={total} className="demo-badge">{total}</b>}</span>
                <span className="demo-rail-btn"><Ic d={I.search} /></span>
                <span className="demo-rail-btn"><Ic d={I.plus} /></span>
                <span className="demo-rail-me"><Av name={D.you} ci={2} s={34} ring="var(--rail)" /></span>
              </div>

              <div className="demo-list">
                <h2 className="demo-h">{D.chats}</h2>
                <ul className="demo-rows" ref={listRef}>
                  {convos.map(x => (
                    <li key={x.id} data-cid={x.id}>
                      <button type="button" className="demo-row" aria-current={x.id === active} onClick={() => open(x.id)}>
                        <Av name={x.name} ci={x.ci} group={x.group} members={x.members} online={x.online} s={44} />
                        <span className="demo-rb">
                          <span className="demo-rn"><bdi dir="auto">{x.name}</bdi><time>{x.msgs[x.msgs.length - 1].time}</time></span>
                          <span className="demo-rp">
                            <span className={"demo-pv" + (x.typing ? " typing" : "")}>{x.typing ? <><Dots />{D.typing}</> : preview(x)}</span>
                            {x.unread > 0 && <b key={x.unread} className="demo-badge" aria-label={D.unread(x.unread)}>{x.unread}</b>}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="demo-pane">
                <div className="demo-pane-in" key={c.id}>
                  <div className="demo-head">
                    <button type="button" ref={backRef} className="demo-iconbtn demo-back" aria-label={D.back} onClick={() => setView("list")}><Ic d={I.back} cls="flip" /></button>
                    <Av name={c.name} ci={c.ci} group={c.group} members={c.members} online={c.online} s={40} ring="var(--d1)" />
                    <span className="demo-ht"><b dir="auto">{c.name}</b>{status(c)}</span>
                  </div>
                  <div className="demo-msgs" ref={msgsRef} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48 }}>
                    <div className="demo-msgs-in">
                      {c.msgs.map(msg)}
                      {c.typing && (
                        <div className="demo-r demo-new">
                          {c.group && <Av name={c.members[c.typer].n} ci={c.members[c.typer].ci} s={28} ring="var(--d0)" />}
                          <div className="demo-m"><div className="demo-b demo-tb" aria-hidden="true"><Dots lg /></div></div>
                        </div>
                      )}
                    </div>
                  </div>
                  <form className="demo-bar" onSubmit={submit}>
                    <button type="button" className="demo-circ" aria-label={D.attach} onClick={() => { stop(); send(active, { kind: "photos", n: 4 }) }}><Ic d={I.plus} /></button>
                    <input ref={inputRef} className="demo-in" value={draft} onChange={e => setDraft(e.target.value)} placeholder={D.placeholder} aria-label={D.placeholder} maxLength={200} enterKeyHint="send" autoComplete="off" dir="auto" />
                    <button type={hasText ? "submit" : "button"} className="demo-circ demo-go" data-has={hasText || fly} aria-label={hasText ? D.send : D.mic}
                      onClick={hasText ? undefined : () => { stop(); send(active, { kind: "voice", dur: 9 }) }}>
                      <span className="demo-icw mic"><Ic d={I.mic} /></span>
                      <span className={"demo-icw send" + (fly ? " fly" : "")}><Ic d={I.send} cls="flip" /></span>
                    </button>
                  </form>
                </div>
              </div>
            </div>
            {viewer && <Viewer v={viewer} rtl={rtl} D={D} onClose={() => setViewer(null)} onGo={i => setViewer(v => ({ ...v, i }))} />}
          </div>
        </div>

        <div className="lp-try lp-in" style={{ "--d": "560ms" }}>
          <p className="lp-try-l">{t.try.label}</p>
          <div className="lp-chips" role="group" aria-label={t.try.label}>
            {t.try.chips.map(x => (
              <button key={x.id} type="button" className="lp-tchip" aria-pressed={chip === x.id} onClick={() => run(x.id)}>{x.l}</button>
            ))}
          </div>
          <div className="lp-explain" aria-live="polite">
            {chipInfo ? <p><b>{chipInfo.l}</b> {chipInfo.d}</p> : <p>{t.try.idle}</p>}
            {chip === "ticks" && (
              <div className="lp-legend" aria-hidden="true">
                {t.try.ticks.map((s, i) => <span key={s} data-on={rank[lastMine?.st ?? "clock"] >= i}>{s}</span>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
