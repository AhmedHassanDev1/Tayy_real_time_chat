// Chat prototype: list + conversation, fake data, working send / receive / typing.
;(function () {
  "use strict"
  const D = window.CHAT_DATA
  const qs = new URLSearchParams(location.search)
  const RM = matchMedia("(prefers-reduced-motion: reduce)")
  const clean = qs.has("clean")
  const stored = k => { try { return localStorage.getItem(k) } catch { return null } }
  const S = { lang: qs.get("lang") || stored("chat.lang") || "en",
    active: null, tab: "all", q: "", info: false, pending: [], rec: null, convs: D.convs, unseen: 0, flash: null }
  const $ = (s, r = document) => r.querySelector(s)
  const T = () => D.t[S.lang]
  const fmt = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "")
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
  const user = id => id === "me" ? D.me : D.users[id]
  const get = id => S.convs.find(c => c.id === id)
  const last = c => c.msgs[c.msgs.length - 1]
  const uid = () => "m" + Math.random().toString(36).slice(2, 9)
  const tail = fn => setTimeout(fn, 0)

  // ---------- icons ----------
  const P = {
    search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-3.5-3.5", plus: "M12 5v14M5 12h14", back: "M15 5l-7 7 7 7",
    info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8v.01", send: "M21 3L10 14M21 3l-7 18-4-8-8-4 19-6z",
    mic: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3", more: "M5 12h.01M12 12h.01M19 12h.01",
    close: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5", checks: "M18 6L7 17l-5-5M22 10l-7.5 7.5L13 16",
    clock: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2", alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
    camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 100-6 3 3 0 000 6z", group: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM17 11a3 3 0 100-6M21 19v-1a4 4 0 00-3-3.9",
    trash: "M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
    moon: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z", logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9", edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
    ban: "M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8", userplus: "M15 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M8.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19 8v6M16 11h6",
    chat: "M20 12a8 8 0 01-11.6 7.1L4 20l1-3.9A8 8 0 1120 12z", bolt: "M13 3L5 14h6l-1 7 8-11h-6z", sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
    palette: "M12 3a9 9 0 100 18c1.4 0 2-1 2-2 0-1.5-1.5-1.5-1.5-3 0-1 1-2 2-2H17a3 3 0 003-3C20 7 16.5 3 12 3zM7.5 11h.01M10 7.5h.01M15 7.5h.01",
    hide: "M4 4l16 16M10 6.3A9 9 0 0121 12a9 9 0 01-2.2 3.2M6.2 8A9 9 0 003 12a9 9 0 009 6 9 9 0 003.3-.6"
  }
  const ic = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`
  const fill = (n, d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
  const PLAY = fill("play", "M8 5v14l11-7z"), PAUSE = fill("pause", "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z")

  // ---------- formatting ----------
  const loc = () => S.lang === "ar" ? "ar-EG-u-nu-latn" : "en-US"
  const clock = at => new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit" }).format(at)
  const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return +x }
  const dayDiff = at => Math.round((sod(Date.now()) - sod(at)) / 864e5)
  function listTime(at) {
    const d = dayDiff(at)
    if (d <= 0) return clock(at)
    if (d === 1) return T().yesterday
    if (d < 7) return new Intl.DateTimeFormat(loc(), { weekday: "short" }).format(at)
    return new Intl.DateTimeFormat(loc(), { day: "numeric", month: "short" }).format(at)
  }
  function dayLabel(at) {
    const d = dayDiff(at)
    if (d <= 0) return T().today
    if (d === 1) return T().yesterday
    return new Intl.DateTimeFormat(loc(), { weekday: "long", day: "numeric", month: "short" }).format(at)
  }
  function initials(name) {
    if (/[\u0600-\u06FF]/.test(name)) return [...name][0]
    const w = name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, "").split(/[\s\-·]+/).filter(Boolean)
    return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase()
  }
  const name = c => c.type === "group" ? c.name : user(c.with).name
  const src = k => D.photos[k] || k
  // remote photo failed (offline?): avatars fall back to initials, pictures to the bundled illustrations
  document.addEventListener("error", e => { const t = e.target; if (t.tagName !== "IMG") return; if (t.dataset.av != null) t.remove(); else if (t.dataset.k && !t.dataset.f) { t.dataset.f = 1; t.src = D.fb[D.fbOf[t.dataset.k]] } }, true)
  const mm = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")

  const phImg = u => u.ph ? `<img class="ph" src="https://randomuser.me/api/portraits/${u.ph}.jpg" alt="" loading="lazy" data-av>` : ""
  function avatar(c, extra = "") {
    if (c.type === "group") {
      const cells = c.members.filter(m => m[0] !== "me").slice(0, 4).map(m => `<i data-tone="${user(m[0]).tone}">${esc(initials(user(m[0]).name))}${phImg(user(m[0]))}</i>`).join("")
      return `<span class="av g" ${extra}>${cells}</span>`
    }
    const u = user(c.with)
    return `<span class="av" data-tone="${u.tone}" ${extra}>${esc(initials(u.name))}${phImg(u)}${c.online ? '<i class="dot"></i>' : ""}</span>`
  }
  const uAvatar = id => `<span class="av" data-tone="${user(id).tone}">${esc(initials(user(id).name))}${phImg(user(id))}</span>`
  const tick = s => s === "read" ? `<span class="tick read">${ic("checks")}</span>` : s === "delivered" ? `<span class="tick">${ic("checks")}</span>`
    : s === "sent" ? `<span class="tick">${ic("check")}</span>` : s === "failed" ? `<span class="tick failed">${ic("alert")}</span>` : s === "sending" ? `<span class="tick">${ic("clock")}</span>` : ""

  // ---------- list ----------
  function preview(c) {
    const t = T(), m = last(c)
    if (c.typing) return `<span class="pv typ"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(t.typing)}</span></span>`
    let body
    if (m.deleted) body = `<span dir="auto">${esc(m.from === "me" ? t.deletedMe : t.deleted)}</span>`
    else if (m.kind === "images") body = `${ic("camera")}<span dir="auto">${esc(m.text || (m.imgs.length > 1 ? fmt(t.photos, { n: m.imgs.length }) : t.photo))}</span>`
    else if (m.kind === "voice") body = `${ic("mic")}<span dir="auto">${esc(t.voiceMsg)} · ${mm(m.dur)}</span>`
    else body = `<span dir="auto">${esc(m.text)}</span>`
    const lead = m.from === "me" ? (c.type === "group" ? `<span class="by">${esc(t.you)}:</span>` : tick(m.status))
      : c.type === "group" ? `<span class="by"><bdi>${esc(user(m.from).name)}</bdi>:</span>` : ""
    return `<span class="pv">${lead}${body}</span>`
  }
  function rowHTML(c) {
    const unr = c.unread > 0, m = last(c)
    return `<li><button class="row ${unr ? "unr" : ""} ${S.flash === c.id ? "flash" : ""}" data-id="${c.id}" ${S.active === c.id ? 'aria-current="true"' : ""}>
      ${avatar(c)}<span class="who"><span class="nm" dir="auto">${esc(name(c))}</span>${preview(c)}</span>
      <span class="end"><time>${esc(listTime(m.at))}</time>${unr ? `<span class="badge ${c.popped ? "pop" : ""}" aria-label="${c.unread}">${c.unread}</span>` : ""}</span></button></li>`
  }
  const visible = () => S.convs.filter(c => c.msgs.length).sort((a, b) => last(b).at - last(a).at)
  function renderList() {
    const el = $("#list"), first = new Map()
    el.querySelectorAll(".row").forEach(r => first.set(r.dataset.id, r.getBoundingClientRect().top))
    let l = visible()
    if (S.tab === "unread") l = l.filter(c => c.unread)
    if (S.tab === "groups") l = l.filter(c => c.type === "group")
    el.innerHTML = l.length ? l.map(rowHTML).join("") : `<li class="empty-s"><b>${esc(T().empty)}</b><span>${esc(T().emptyD)}</span></li>`
    if (!RM.matches) el.querySelectorAll(".row").forEach(r => {
      const was = first.get(r.dataset.id), dy = was == null ? 0 : was - r.getBoundingClientRect().top
      if (Math.abs(dy) > 1) r.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 650, easing: getComputedStyle(document.documentElement).getPropertyValue("--settle") || "ease-out" })
    })
    S.convs.forEach(c => c.popped = false); S.flash = null
    renderTabs(); renderOnline()
  }
  function renderTabs() {
    const v = visible(), t = T(), n = { all: v.length, unread: v.filter(c => c.unread).length, groups: v.filter(c => c.type === "group").length }
    const tot = visible().reduce((a, c) => a + c.unread, 0), rb = $("#railbadge"); if (rb) { rb.hidden = !tot; rb.textContent = tot }
    $("#tabs").innerHTML = ["all", "unread", "groups"].map(k => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${esc(t[k])}<b>${n[k]}</b></button>`).join("")
  }
  function renderOnline() {
    const on = visible().filter(c => c.type === "direct" && c.online)
    $("#online").hidden = !on.length
    $("#online").setAttribute("aria-label", T().online)
    $("#online").innerHTML = on.map(c => `<button class="on-item" data-id="${c.id}">${avatar(c, 'style="--s:56px"')}<span class="n">${esc(name(c).split(" ")[0])}</span></button>`).join("")
  }

  // ---------- search ----------
  function renderResults() {
    const q = S.q.trim().toLowerCase(), t = T(), box = $("#results")
    $(".search").classList.toggle("has-q", !!S.q)
    const searching = !!q
    ;["#online", "#tabs", "#list"].forEach(s => $(s).hidden = searching || (s === "#online" && !visible().some(c => c.type === "direct" && c.online)))
    box.hidden = !searching
    if (!searching) return
    const chats = visible().filter(c => name(c).toLowerCase().includes(q))
    const have = new Set(S.convs.filter(c => c.type === "direct").map(c => c.with))
    const people = Object.keys(D.users).filter(id => !have.has(id) && D.users[id].name.toLowerCase().includes(q)).map(id => ({ id }))
    const sec = (h, n, body) => n ? `<div class="sec">${esc(h)} <b>${n}</b></div><ul>${body}</ul>` : ""
    box.innerHTML = sec(t.chatsH, chats.length, chats.map(rowHTML).join("")) +
      sec(t.people, people.length, people.map(p => `<li><button class="row person" data-person="${p.id}">${uAvatar(p.id)}<span class="who"><span class="nm" dir="auto">${esc(user(p.id).name)}</span><span class="pv"><span dir="auto">${esc(t.newChatD)}</span></span></span><span class="end"><span class="btn-s">${esc(t.startChat)}</span></span></button></li>`).join("")) +
      (chats.length + people.length ? "" : `<div class="empty-s"><b>${esc(fmt(t.noMatch, { q: S.q.trim() }))}</b><span>${esc(t.noMatchD)}</span></div>`)
  }

  // ---------- conversation ----------
  const sameRun = (a, b) => a && b && a.from === b.from && dayDiff(a.at) === dayDiff(b.at) && Math.abs(b.at - a.at) < 5 * 6e4 && !a.deleted === !b.deleted
  function posOf(c, i) {
    const p = sameRun(c.msgs[i - 1], c.msgs[i]), n = sameRun(c.msgs[i], c.msgs[i + 1])
    return !p && !n ? "single" : !p ? "first" : !n ? "last" : "mid"
  }
  function bubbleBody(m) {
    const t = T(), meta = `<span class="meta"><time>${esc(clock(m.at))}</time>${m.from === "me" ? tick(m.status) : ""}</span>`
    if (m.deleted) return { cls: "", html: `<p class="del">${ic("hide", "")}<bdi>${esc(m.from === "me" ? t.deletedMe : t.deleted)}</bdi></p>` }
    if (m.kind === "images") {
      const shown = m.imgs.slice(0, 4), extra = m.imgs.length - 4
      const imgs = shown.map(k => `<img src="${esc(src(k))}" data-k="${esc(k)}" alt="${esc(t.photo)}" loading="lazy" draggable="false">`).join("")
      const stack = `<div class="stack" role="button" tabindex="0" aria-expanded="false" aria-label="${esc(m.imgs.length > 1 ? fmt(t.photos, { n: m.imgs.length }) : t.photo)}">${imgs}${extra > 0 ? `<span class="more">+${extra}</span>` : ""}${m.imgs.length > 1 ? `<span class="cnt">${esc(fmt(t.photos, { n: m.imgs.length }))}</span>` : ""}${m.text ? "" : `<span class="tm"><time>${esc(clock(m.at))}</time>${m.from === "me" ? tick(m.status) : ""}</span>`}</div>`
      return { cls: "stackb", html: stack + (m.text ? `<div class="capt"><p dir="auto">${esc(m.text)}</p>${meta}</div>` : "") }
    }
    if (m.kind === "voice") {
      let seed = [...m.id].reduce((a, ch) => a + ch.charCodeAt(0), 7)
      const bars = Array.from({ length: 28 }, () => { seed = (seed * 9301 + 49297) % 233280; return `<i style="height:${6 + Math.round(seed / 233280 * 20)}px"></i>` }).join("")
      return { cls: "", html: `<div class="voice" data-dur="${m.dur}"><button type="button" class="play" aria-label="${esc(t.voiceMsg)}">${PLAY}</button><span class="wave" aria-hidden="true">${bars}</span><span class="vdur">${mm(m.dur)}</span></div>` + meta }
    }
    return { cls: "", html: `<p dir="auto">${esc(m.text)}</p>` + meta }
  }
  function msgHTML(c, i, extra = "") {
    const m = c.msgs[i], pos = posOf(c, i), out = m.from === "me", g = c.type === "group" && !out, b = bubbleBody(m), t = T()
    const showName = g && (pos === "first" || pos === "single"), showAv = g && (pos === "last" || pos === "single")
    return `<div class="msg ${out ? "out" : "in"} ${g ? "g" : ""} ${m.status === "sending" ? "sending" : ""} ${extra}" data-id="${m.id}" data-pos="${pos}">
      ${showName ? `<div class="m-name" style="color:var(--n${user(m.from).tone})"><bdi>${esc(user(m.from).name)}</bdi></div>` : ""}
      <div class="m-row">${g ? `<span class="m-av">${showAv ? uAvatar(m.from) : ""}</span>` : ""}
        <div class="bubble ${b.cls}">${b.html}</div>
        ${m.deleted ? "" : `<button type="button" class="m-more" aria-label="${esc(t.info)}" data-more>${ic("more")}</button>`}</div>
      ${m.status === "failed" ? `<div class="m-fail" role="alert">${esc(t.notSent)}<button type="button" data-retry>${esc(t.retry)}</button></div>` : ""}</div>`
  }
  function renderMessages(c, opening) {
    const sc = $("#scroll"); let html = "", n = 0
    c.msgs.forEach((m, i) => {
      if (!i || dayDiff(c.msgs[i - 1].at) !== dayDiff(m.at)) html += `<div class="day" style="--i:${Math.min(n++, 14)}">${esc(dayLabel(m.at))}</div>`
      html += msgHTML(c, i).replace('class="msg', `style="--i:${Math.min(n++, 14)}" class="msg`)
    })
    if (!c.msgs.length) html = `<div class="empty-s" style="margin:auto"><b>${esc(name(c))}</b><span>${esc(fmt(T().emptyD, {}))}</span></div>`
    sc.innerHTML = html
    sc.classList.toggle("opening", !!opening && !RM.matches)
    if (opening) setTimeout(() => sc.classList.remove("opening"), 900)
    sc.scrollTop = sc.scrollHeight; S.stick = true
    if (c.typing) typingEl(c, true)
    S.unseen = 0; updateJump()
  }
  function renderHead(c) {
    const t = T()
    $(".chat-head .hav").innerHTML = avatar(c)
    $(".chat-head .ttl b").innerHTML = `<bdi>${esc(name(c))}</bdi>`
    const base = c.type === "group" ? fmt(t.members, { n: c.members.length }) : c.online ? t.onlineS : t.offlineS
    const who = c.type === "group" ? user(c.replyFrom).name + " " : ""
    $(".st").innerHTML = `<span class="s-base ${c.online && c.type === "direct" ? "s-on" : ""}">${esc(base)}</span><span class="s-typ"><bdi>${esc(who)}</bdi>${esc(t.typing)}</span>`
    $("#chat").dataset.typing = !!c.typing
  }
  function openChat(id, instant) {
    const c = get(id); if (!c) return
    S.active = id; c.unread = 0
    $("#app").dataset.active = id; $("#app").dataset.view = "chat"
    renderHead(c); renderMessages(c, !instant)
    renderList(); if (S.q) renderResults()
    if (S.info) renderInfo()
    if (matchMedia("(pointer:fine)").matches) tail(() => $("#ta").focus({ preventScroll: true }))
  }
  function closeChat() { $("#app").dataset.view = "list"; if (S.info) toggleInfo(false) }

  // ---------- sending & receiving ----------
  const nearBottom = () => { const s = $("#scroll"); return s.scrollHeight - s.scrollTop - s.clientHeight < 140 }
  function updateJump() {
    const s = $("#scroll"), far = s.scrollHeight - s.scrollTop - s.clientHeight > 260, j = $("#jump")
    j.classList.toggle("show", far)
    j.innerHTML = (S.unseen ? `<span class="badge">${S.unseen}</span>` : "") + `<span>${S.unseen ? esc(fmt(T().newMsgs, { n: S.unseen }).replace(/^\d+\s*/, "")) : ""}</span>` + `<svg class="ic" viewBox="0 0 24 24" style="transform:rotate(-90deg)"><path d="${P.back}"/></svg>`
  }
  function appendMsg(c, m, how) {
    const sc = $("#scroll"), i = c.msgs.length - 1
    const bottom = nearBottom() || how === "send"
    if (i === 0 || dayDiff(c.msgs[i - 1].at) !== dayDiff(m.at)) sc.insertAdjacentHTML("beforeend", `<div class="day">${esc(dayLabel(m.at))}</div>`)
    const typ = $(".typ-row", sc)
    const prevEl = $(`[data-id="${c.msgs[i - 1]?.id}"]`, sc)
    sc.insertAdjacentHTML("beforeend", msgHTML(c, i, how === "in" ? "arrive" : ""))
    const el = sc.lastElementChild
    if (typ) { typ.remove(); sc.appendChild(el) }
    if (prevEl) prevEl.outerHTML = msgHTML(c, i - 1)
    if (bottom) sc.scrollTop = sc.scrollHeight
    else if (how === "in") { S.unseen++; updateJump() }
    if (how === "send" && !RM.matches) {
      const f = $(".field").getBoundingClientRect(), b = el.getBoundingClientRect()
      el.animate([{ transform: `translateY(${f.top - b.top + 6}px) scale(.82,.7)`, opacity: .2, transformOrigin: "bottom " + (S.lang === "ar" ? "left" : "right") }, { transform: "none", opacity: 1 }], { duration: 650, easing: getComputedStyle(document.documentElement).getPropertyValue("--spring") || "ease-out" })
    }
    return el
  }
  function setStatus(c, m, s) {
    m.status = s
    if (S.active === c.id) {
      const el = $(`.msg[data-id="${m.id}"]`); if (!el) return
      el.classList.toggle("sending", s === "sending")
      const meta = $(".meta", el); if (meta) { const old = $(".tick", meta); if (old) old.remove(); meta.insertAdjacentHTML("beforeend", tick(s).replace('class="tick', 'class="tick new')) }
      const f = $(".m-fail", el); if (f && s !== "failed") f.remove()
    }
    if (last(c) === m) renderList()
  }
  function send() {
    const c = get(S.active), ta = $("#ta"), text = ta.value.trim()
    if (!c || (!text && !S.pending.length)) return
    const msgs = []
    if (S.pending.length) msgs.push({ kind: "images", imgs: S.pending.map(p => p.url), text })
    else msgs.push({ kind: "text", text })
    ta.value = ""; S.pending = []; autosize(); renderTray()
    const act = $(".act"); act.classList.add("fly"); syncAct(); setTimeout(() => act.classList.remove("fly"), 620)
    msgs.forEach(x => deliver(c, { id: uid(), from: "me", at: Date.now(), status: "sending", ...x }))
  }
  function deliver(c, m) {
    c.msgs.push(m); S.flash = c.id
    appendMsg(c, m, "send"); renderList()
    const step = (s, ms) => setTimeout(() => { if (m.deleted || !c.msgs.includes(m)) return; setStatus(c, m, s) }, ms)
    step("sent", 700); step("delivered", 1500)
    if (!clean) setTimeout(() => botReply(c, m), 1900)
  }
  function botReply(c, after) {
    if (!c.reply || !c.msgs.includes(after)) return
    setStatus(c, after, "read")
    c.msgs.filter(x => x.from === "me" && x.status !== "failed" && x.status !== "read").forEach(x => setStatus(c, x, "read"))
    c.typing = true; typingUI(c)
    setTimeout(() => { c.typing = false; typingUI(c); receive(c, { id: uid(), from: c.type === "group" ? c.replyFrom : c.with, at: Date.now(), kind: "text", text: c.reply }) }, 1700)
  }
  function typingEl(c, quiet) {
    const sc = $("#scroll"); if ($(".typ-row", sc)) return
    const g = c.type === "group"
    sc.insertAdjacentHTML("beforeend", `<div class="typ-row" aria-hidden="true">${g ? `<span class="m-av">${uAvatar(c.replyFrom)}</span>` : ""}<div class="typ-b"><i></i><i></i><i></i></div></div>`)
    if (!quiet || nearBottom()) sc.scrollTop = sc.scrollHeight
  }
  function typingUI(c) {
    if (S.active === c.id) {
      $("#chat").dataset.typing = !!c.typing
      if (c.typing) typingEl(c); else $(".typ-row")?.remove()
    }
    renderList()
  }
  function receive(c, m) {
    c.msgs.push(m); S.flash = c.id
    c.msgs.filter(x => x.from === "me" && x.status !== "failed").forEach(x => x.status = "read")
    if (S.active === c.id) appendMsg(c, m, "in")
    else { c.unread++; c.popped = true }
    renderList(); if (S.q) renderResults()
  }

  // ---------- composer ----------
  function autosize() { const ta = $("#ta"); ta.style.height = "46px"; ta.style.height = Math.min(ta.scrollHeight, 132) + "px" }
  const syncAct = () => $(".act").classList.toggle("ready", !!$("#ta").value.trim() || S.pending.length > 0 || !!S.rec)
  function renderTray() {
    $("#tray").innerHTML = S.pending.map((p, i) => `<div class="chip"><img src="${p.url}" alt=""><button type="button" data-rm="${i}" aria-label="${esc(T().close)}">${ic("close")}</button></div>`).join("")
  }
  let recTimer
  function startRec() {
    S.rec = { t0: Date.now() }; $("#composer").classList.add("is-rec"); syncAct()
    const w = $(".rec .wave"); w.innerHTML = Array.from({ length: 22 }, () => "<i></i>").join("")
    const tick = () => { const s = Math.floor((Date.now() - S.rec.t0) / 1000); $(".rec .tm").textContent = mm(s); if (!RM.matches) w.querySelectorAll("i").forEach(b => b.style.height = 4 + Math.random() * 18 + "px") }
    tick(); recTimer = setInterval(tick, 160)
  }
  function stopRec(send) {
    clearInterval(recTimer)
    const dur = Math.max(1, Math.round((Date.now() - S.rec.t0) / 1000)); S.rec = null
    $("#composer").classList.remove("is-rec"); syncAct()
    if (send) { const c = get(S.active); deliver(c, { id: uid(), from: "me", at: Date.now(), status: "sending", kind: "voice", dur }) }
  }

  // ---------- info panel ----------
  function renderInfo() {
    const c = get(S.active), t = T(); if (!c) return
    const imgs = c.msgs.filter(m => m.kind === "images" && !m.deleted).flatMap(m => m.imgs)
    const sub = c.type === "group" ? fmt(t.members, { n: c.members.length }) : c.online ? t.onlineS : t.offlineS
    const mem = c.type === "group" ? `<h3>${esc(t.memberH)} <b>${c.members.length}</b></h3>${c.members.map(([id, role]) => `<div class="mem">${uAvatar(id)}<span class="n"><bdi>${esc(user(id).name)}</bdi></span>${id === "me" ? `<span class="tag plain">${esc(t.youTag)}</span>` : ""}${role === "admin" ? `<span class="tag">${esc(t.admin)}</span>` : ""}</div>`).join("")}` : ""
    const acts = c.type === "group"
      ? `<button class="lbtn" data-soon>${ic("userplus")}${esc(t.add)}</button><button class="lbtn" data-soon>${ic("edit")}${esc(t.rename)}</button><button class="lbtn danger" data-soon>${ic("logout")}${esc(t.leave)}</button>`
      : `<button class="lbtn danger" data-soon>${ic("ban")}${esc(t.block)}</button>`
    $("#info").innerHTML = `<div class="info-in"><div class="info-top"><b>${esc(t.info)}</b><button class="iconbtn" data-act="info" aria-label="${esc(t.close)}">${ic("close")}</button></div>
      <div class="info-hero">${avatar(c)}<b dir="auto">${esc(name(c))}</b><span>${esc(sub)}</span></div>
      ${imgs.length ? `<h3>${esc(t.sharedMedia)} <b>${imgs.length}</b></h3><div class="media-g">${imgs.slice(0, 6).map(k => `<img src="${esc(src(k))}" data-k="${esc(k)}" alt="${esc(t.photo)}" tabindex="0">`).join("")}</div>` : ""}
      ${mem}<h3></h3>${acts}</div>`
  }
  function toggleInfo(on) {
    S.info = on ?? !S.info; $("#app").classList.toggle("info-open", S.info)
    if (S.info) renderInfo()
  }

  // ---------- media viewer ----------
  const convImgs = c => c.msgs.filter(m => m.kind === "images" && !m.deleted).flatMap(m => m.imgs)
  function viewer(list, i, from) {
    const t = T(), rtl = S.lang === "ar"; let cur = i
    const el = document.createElement("div"); el.className = "viewer"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", t.photo)
    el.innerHTML = `<button class="v-x" aria-label="${esc(t.close)}">${ic("close")}</button><div class="v-count"></div>
      <button class="v-nav prev" aria-label="prev">${ic("back", "flip")}</button><div class="v-stage"><img alt="${esc(t.photo)}" draggable="false"></div><button class="v-nav next" aria-label="next">${ic("back", "flip")}</button>
      <div class="v-strip">${list.map((k, n) => `<button data-n="${n}" aria-label="${n + 1}"><img src="${esc(src(k))}" data-k="${esc(k)}" alt="" draggable="false"></button>`).join("")}</div>`
    $("#layer").appendChild(el)
    const img = $(".v-stage img", el)
    const show = (n, dir) => {
      cur = (n + list.length) % list.length; img.dataset.k = list[cur]; img.src = src(list[cur]).replace("/640/480", "/1400/1050")
      $(".v-count", el).textContent = (cur + 1) + " / " + list.length
      el.querySelectorAll(".v-strip button").forEach((b, k) => b.classList.toggle("on", k === cur))
      $(".v-strip .on", el)?.scrollIntoView({ inline: "center", block: "nearest" })
      if (dir && !RM.matches) img.animate([{ transform: `translateX(${dir * 60}px) scale(.94)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: getComputedStyle(document.documentElement).getPropertyValue("--spring") })
    }
    show(cur)
    // fly out of the thumbnail that was tapped
    if (from && !RM.matches) img.decode?.().catch(() => {}).then(() => {
      const a = from.getBoundingClientRect(), b = img.getBoundingClientRect()
      img.animate([{ transform: `translate(${a.left - b.left + (a.width - b.width) / 2}px, ${a.top - b.top + (a.height - b.height) / 2}px) scale(${a.width / b.width})`, borderRadius: "10px" }, { transform: "none", borderRadius: "18px" }], { duration: 650, easing: getComputedStyle(document.documentElement).getPropertyValue("--settle") })
    })
    const go = d => show(cur + d, d * (rtl ? -1 : 1))
    const close = () => { el.classList.add("out"); document.removeEventListener("keydown", key, true); setTimeout(() => el.remove(), 220) }
    const key = e => {
      if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("stack")) { e.preventDefault(); e.target.click(); return }
    if (e.key === "Escape") { e.stopPropagation(); close() }
      else if (e.key === "ArrowRight") go(rtl ? -1 : 1); else if (e.key === "ArrowLeft") go(rtl ? 1 : -1)
    }
    document.addEventListener("keydown", key, true)
    el.addEventListener("click", e => {
      if (e.target.closest(".v-x") || e.target === el || e.target.classList.contains("v-stage")) close()
      else if (e.target.closest(".next")) go(1); else if (e.target.closest(".prev")) go(-1)
      else { const b = e.target.closest("[data-n]"); if (b) show(+b.dataset.n, +b.dataset.n > cur ? 1 : -1) }
    })
    let x0 = null
    el.addEventListener("pointerdown", e => { x0 = e.clientX })
    el.addEventListener("pointerup", e => { if (x0 != null && Math.abs(e.clientX - x0) > 50 && e.target.closest(".v-stage")) go((e.clientX < x0 ? 1 : -1) * (rtl ? -1 : 1)); x0 = null })
    $(".v-x", el).focus()
  }

  // ---------- menus & sheets ----------
  function toast(msg) { const el = $("#toast"); el.innerHTML = `<span>${esc(msg)}</span>`; clearTimeout(toast.t); toast.t = setTimeout(() => el.innerHTML = "", 2200) }
  function menu(anchor, items) {
    closeMenu()
    const el = document.createElement("div"); el.className = "menu"; el.setAttribute("role", "menu")
    el.innerHTML = items.map(i => i === "-" ? "<hr>" : `<button role="menuitem" class="${i.danger ? "danger" : ""}" data-m="${i.key}">${ic(i.icon)}${esc(i.label)}</button>`).join("")
    $("#layer").appendChild(el)
    const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, rtl = S.lang === "ar"
    let x = rtl ? r.right - w : r.left; x = Math.max(8, Math.min(x, innerWidth - w - 8))
    let y = r.bottom + 6; if (y + h > innerHeight - 8) { y = r.top - h - 6; el.style.transformOrigin = "bottom" }
    el.style.left = x + "px"; el.style.top = Math.max(8, y) + "px"
    el.onclick = e => { const b = e.target.closest("[data-m]"); if (!b) return; const it = items.find(i => i.key === b.dataset.m); closeMenu(); it.run() }
    el.querySelector("button")?.focus()
    setTimeout(() => document.addEventListener("pointerdown", outside), 0)
    function outside(e) { if (!el.contains(e.target)) { closeMenu(); document.removeEventListener("pointerdown", outside) } }
  }
  const closeMenu = () => $("#layer .menu")?.remove()
  function sheet() {
    const t = T()
    $("#layer").insertAdjacentHTML("beforeend", `<div class="scrim" data-close-sheet><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t.newChat)}">
      <button class="opt" data-opt="chat"><span class="oi">${ic("chat")}</span><span><b>${esc(t.newChat)}</b><span>${esc(t.newChatD)}</span></span></button>
      <button class="opt" data-opt="group"><span class="oi">${ic("group")}</span><span><b>${esc(t.newGroup)}</b><span>${esc(t.newGroupD)}</span></span></button>
      <button class="cancel" data-close-sheet>${esc(t.cancel)}</button></div></div>`)
    $(".opt").focus()
  }
  const closeSheet = () => $(".scrim")?.remove()
  function msgMenu(el) {
    const c = get(S.active), m = c.msgs.find(x => x.id === el.dataset.id), t = T()
    const items = [{ key: "me", icon: "trash", label: t.delMe, run: () => { c.msgs.splice(c.msgs.indexOf(m), 1); renderMessages(c); renderList() } }]
    if (m.from === "me") items.push({ key: "all", icon: "trash", danger: true, label: t.delAll, run: () => { m.deleted = true; renderMessages(c); renderList() } })
    menu($(".bubble", el), items)
  }
  function settings(anchor) {
    const t = T()
    menu(anchor, [
      { key: "lang", icon: "globe", label: S.lang === "en" ? "العربية" : "English", run: () => { S.lang = S.lang === "en" ? "ar" : "en"; persist(); boot(true) } },
      "-", { key: "edit", icon: "edit", label: t.edit, run: () => toast(t.soon) }, { key: "out", icon: "logout", label: t.logout, run: () => toast(t.soon) }])
  }
  const persist = () => { try { localStorage.setItem("chat.lang", S.lang) } catch {} }
  
  // ---------- shell ----------
  function shell() {
    const t = T()
    const rb = (cls, act, icon, tip, extra = "") => `<button class="rbtn ${cls}" ${act ? `data-act="${act}"` : ""} data-tip="${esc(tip)}" aria-label="${esc(tip)}" ${extra}>${ic(icon)}</button>`
    $("#app").innerHTML = `
    <nav class="rail" aria-label="${esc(t.tChats)}">
      <div class="logo" aria-hidden="true"><svg viewBox="0 0 24 24"><defs></defs><path fill="var(--on-b)" d="M12 2.5c5.2 0 9.5 3.8 9.5 8.6S17.2 19.7 12 19.7c-.9 0-1.8-.1-2.6-.3L5 21.5l1-3.9C4 16 2.5 13.700 2.500 11.100 2.500 6.300 6.800 2.500 12 2.500z"/><circle cx="8.3" cy="11" r="1.3" fill="var(--b1)"/><circle cx="12" cy="11" r="1.3" fill="var(--b1)"/><circle cx="15.7" cy="11" r="1.3" fill="var(--b1)"/></svg></div>
      <button class="rbtn on" data-act="home" data-tip="${esc(t.tChats)}" aria-label="${esc(t.tChats)}" aria-current="page">${ic("chat")}<span class="badge" id="railbadge" hidden></span></button>
      ${rb("", "focusq", "search", t.tSearch)}${rb("", "newchat", "plus", t.tNew)}
      <span class="grow"></span>
      ${clean ? "" : rb("demo", "", "bolt", t.tRecv, 'data-demo="recv"') + rb("demo", "", "more", t.tTyp, 'data-demo="typ"')}
      ${rb("", "lang", "globe", t.tLang)}
      <button class="rbtn me" data-act="settings" data-tip="${esc(t.settings)}" aria-label="${esc(t.settings)}" aria-haspopup="menu">${uAvatar("me")}</button>
    </nav>
    <aside class="side" aria-label="${esc(t.chats)}">
      <div class="hero">
        <header class="side-head"><h1>${esc(t.chats)}</h1><button class="iconbtn me-btn" data-act="settings" aria-label="${esc(t.settings)}" aria-haspopup="menu">${uAvatar("me")}</button></header>
        <label class="search">${ic("search")}<input id="q" type="search" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" autocomplete="off" enterkeyhint="search"><kbd>/</kbd><button type="button" class="clear" data-act="clearq" aria-label="${esc(t.close)}">${ic("close")}</button></label>
        <div class="online" id="online"></div>
      </div>
      <div class="body">
        <div class="tabs" role="tablist" id="tabs"></div>
        <ul class="list" id="list"></ul>
        <div class="results" id="results" hidden></div>
      </div>
      <button class="newchat" data-act="newchat">${ic("plus")}${esc(t.newChat)}</button>
    </aside>
    <main class="chat" id="chat" data-typing="false">
      <div class="pane-empty"><svg width="120" height="96" viewBox="0 0 120 96" aria-hidden="true"><rect x="6" y="10" width="76" height="50" rx="22" fill="var(--bubble-in)" stroke="var(--hair)"/><rect x="38" y="36" width="76" height="50" rx="22" fill="var(--bubble-out)"/><circle cx="62" cy="61" r="4" fill="var(--bubble-in)"/><circle cx="76" cy="61" r="4" fill="var(--bubble-in)"/><circle cx="90" cy="61" r="4" fill="var(--accent)"/></svg><b>${esc(t.pick)}</b><span>${esc(t.pickD)}</span></div>
      <header class="chat-head"><button class="iconbtn back" data-act="back" aria-label="${esc(t.back)}">${ic("back", "flip")}</button><span class="hav"></span>
        <button class="ttl" data-act="info" aria-label="${esc(t.info)}"><b></b><span class="st"></span></button>
        <button class="iconbtn" data-act="info" aria-label="${esc(t.info)}">${ic("info")}</button></header>
      <div class="scroll" id="scroll" role="log" aria-live="polite"></div>
      <button class="jump" id="jump" type="button"></button>
      <form class="composer" id="composer">
        <div class="tray" id="tray"></div>
        <div class="c-row">
          <label class="attach" aria-label="${esc(t.attach)}" tabindex="0">${ic("plus")}<input type="file" id="file" accept="image/*" multiple hidden></label>
          <div class="field"><textarea id="ta" rows="1" dir="auto" placeholder="${esc(t.reply)}" aria-label="${esc(t.reply)}"></textarea></div>
          <div class="rec"><span class="rd"></span><span class="tm">0:00</span><span class="wave"></span><button type="button" class="discard" data-act="discard">${esc(t.cancelRec)}</button></div>
          <div class="act"><button type="button" class="mic" data-act="mic" aria-label="${esc(t.voice)}">${ic("mic")}</button><button type="submit" class="send" aria-label="${esc(t.send)}">${ic("send", "flip")}</button></div>
        </div>
      </form>
    </main>
    <aside class="info" id="info" aria-label="${esc(t.info)}"></aside>`
  }
  function boot(keep) {
    document.documentElement.lang = S.lang; document.documentElement.dir = T().dir;
    shell(); renderTabs(); renderList()
    const L = $("#list"); L.classList.add("intro"); L.querySelectorAll(".row").forEach((r, i) => r.style.setProperty("--n", i)); setTimeout(() => L.classList.remove("intro"), 1200)
    $("#online").hidden = !visible().some(c => c.type === "direct" && c.online)
    if (keep && S.active) openChat(S.active, true)
    else $("#app").removeAttribute("data-active")
    if (S.info && S.active) { $("#app").classList.add("info-open"); renderInfo() }
    updateJump()
  }

  // ---------- events ----------
  document.addEventListener("click", e => {
    const t = e.target
    const row = t.closest(".row[data-id]"), on = t.closest(".on-item"), person = t.closest("[data-person]")
    if (row || on) { S.q = ""; renderResults(); openChat((row || on).dataset.id); return }
    if (person) {
      const id = person.dataset.person, c = { id: "n" + id, type: "direct", with: id, online: false, unread: 0, msgs: [], reply: "Hi! Good to hear from you." }
      S.convs.push(c); $("#q").value = ""; S.q = ""; renderResults(); openChat(c.id); return
    }
    const tab = t.closest("[data-tab]"); if (tab) { S.tab = tab.dataset.tab; renderList(); return }
    const act = t.closest("[data-act]")
    if (act) {
      const a = act.dataset.act
      if (a === "back") closeChat()
      else if (a === "info") toggleInfo()
      else if (a === "newchat") sheet()
      else if (a === "focusq") { closeChat(); $("#q").focus() }
      else if (a === "home") { closeChat(); $("#list").scrollTo({ top: 0, behavior: "smooth" }) }
      else if (a === "lang") { S.lang = S.lang === "en" ? "ar" : "en"; persist(); boot(true) }
      else if (a === "settings") settings(act)
      else if (a === "clearq") { $("#q").value = ""; S.q = ""; renderResults(); $("#q").focus() }
      else if (a === "mic") startRec()
      else if (a === "discard") stopRec(false)
      return
    }
    if (t.closest("[data-close-sheet]") && (!t.closest(".sheet") || t.closest(".cancel"))) { closeSheet(); return }
    const opt = t.closest("[data-opt]")
    if (opt) { closeSheet(); if (opt.dataset.opt === "chat") { closeChat(); $("#app").removeAttribute("data-active"); $("#q").focus() } else toast(T().soon); return }
    if (t.closest("[data-soon]")) return toast(T().soon)
    const stk = t.closest(".stack")
    if (stk) {
      const pic = t.closest(".stack.open img")
      if (pic) { const c = get(S.active), list = convImgs(c); return viewer(list, Math.max(0, list.indexOf(pic.dataset.k)), pic) }
      const o = stk.classList.toggle("open"); stk.setAttribute("aria-expanded", o); return
    }
    const gm = t.closest(".media-g img")
    if (gm) { const list = convImgs(get(S.active)); return viewer(list, Math.max(0, list.indexOf(gm.dataset.k)), gm) }
    const rm = t.closest("[data-rm]"); if (rm) { S.pending.splice(+rm.dataset.rm, 1); renderTray(); syncAct(); return }
    const more = t.closest("[data-more]"); if (more) return msgMenu(more.closest(".msg"))
    const retry = t.closest("[data-retry]")
    if (retry) { const c = get(S.active), m = c.msgs.find(x => x.id === retry.closest(".msg").dataset.id); setStatus(c, m, "sending"); setTimeout(() => setStatus(c, m, "sent"), 700); setTimeout(() => setStatus(c, m, "delivered"), 1500); return }
    const play = t.closest(".play")
    if (play) {
      const v = play.closest(".voice"), bars = [...v.querySelectorAll(".wave i")], dur = +v.dataset.dur
      if (v._t) { clearInterval(v._t); v._t = null; play.innerHTML = PLAY; return }
      play.innerHTML = PAUSE; let p = v._p || 0
      v._t = setInterval(() => { p += 1 / (dur * 10); bars.forEach((b, i) => b.classList.toggle("on", i / bars.length < p)); v._p = p; if (p >= 1) { clearInterval(v._t); v._t = null; v._p = 0; play.innerHTML = PLAY; bars.forEach(b => b.classList.remove("on")) } }, 100)
      return
    }
    if (t.closest("#jump")) { const s = $("#scroll"); s.scrollTo({ top: s.scrollHeight, behavior: RM.matches ? "auto" : "smooth" }); return }
    const demo = t.closest("[data-demo]")
    if (demo) { const c = get(S.active) || visible()[0]; if (demo.dataset.demo === "recv") receive(c, { id: uid(), from: c.type === "group" ? c.replyFrom : c.with, at: Date.now(), kind: "text", text: c.reply || "Hello!" }); else { c.typing = !c.typing; typingUI(c) } }
  })
  document.addEventListener("input", e => {
    if (e.target.id === "q") { S.q = e.target.value; renderResults() }
    if (e.target.id === "ta") { autosize(); syncAct() }
  })
  document.addEventListener("change", e => {
    if (e.target.id === "file") { [...e.target.files].forEach(f => S.pending.push({ url: URL.createObjectURL(f) })); e.target.value = ""; renderTray(); syncAct() }
  })
  document.addEventListener("submit", e => { e.preventDefault(); if (S.rec) stopRec(true); else send() })
  document.addEventListener("keydown", e => {
    const inField = /INPUT|TEXTAREA/.test(document.activeElement.tagName)
    if (e.target.id === "ta" && e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches && !e.isComposing) { e.preventDefault(); send(); return }
    if (e.target.id === "q" && e.key === "Enter") { const f = $("#results .row"); if (f) f.click() }
    if ((e.key === "/" && !inField) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); $("#q").focus(); return }
    if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("stack")) { e.preventDefault(); e.target.click(); return }
    if (e.key === "Escape") {
      if ($(".menu")) closeMenu(); else if ($(".scrim")) closeSheet(); else if (S.q) { $("#q").value = ""; S.q = ""; renderResults() }
      else if (S.info) toggleInfo(false); else if (S.active && innerWidth < 760) closeChat()
    }
    if (e.target.matches?.("[data-tab]") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { const tabs = [...document.querySelectorAll("[data-tab]")], i = tabs.indexOf(e.target) + ((e.key === "ArrowRight") === (S.lang === "en") ? 1 : -1); tabs[(i + 3) % 3]?.click(); tail(() => document.querySelector("[aria-selected=true]")?.focus()) }
  })
  document.addEventListener("scroll", e => { if (e.target.id === "scroll") { S.stick = nearBottom(); if (S.stick) S.unseen = 0; updateJump() } }, true)
  // late layout (fonts, photos) must not strand the thread above its last message
  const restick = () => { const sc = $("#scroll"); if (S.stick && sc) sc.scrollTop = sc.scrollHeight }
  document.addEventListener("load", e => { if (e.target.tagName === "IMG") restick() }, true)
  document.fonts?.ready.then(restick)
  // long press opens the message menu on touch screens
  let lp
  document.addEventListener("pointerdown", e => { const b = e.target.closest(".bubble"); if (b && e.pointerType === "touch" && !b.querySelector(".del")) lp = setTimeout(() => msgMenu(b.closest(".msg")), 480) })
  ;["pointerup", "pointermove", "pointercancel"].forEach(ev => document.addEventListener(ev, () => clearTimeout(lp)))

  boot()
  const open = qs.get("open")
  if (open && open !== "none") { openChat(open, true); if (qs.has("info")) toggleInfo(true) }
  if (qs.has("q")) { $("#q").value = qs.get("q"); S.q = qs.get("q"); renderResults() }
  if (qs.has("sheet")) sheet()
  if (qs.has("menu")) tail(() => settings($(".me-btn")))
  if (!clean) setTimeout(() => { const c = get("karim"); if (c.typing) { c.typing = false; typingUI(c); receive(c, { id: uid(), from: "karim", at: Date.now(), kind: "text", text: c.reply }) } }, 7000)
})()
