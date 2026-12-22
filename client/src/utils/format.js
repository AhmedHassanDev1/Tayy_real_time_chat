const RTL = /[\u0600-\u06FF]/
const locale = lang => (lang === "ar" ? "ar-EG-u-nu-latn" : "en-US")

export const clock = (at, lang) => new Intl.DateTimeFormat(locale(lang), { hour: "numeric", minute: "2-digit" }).format(at)
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return +x }
export const dayDiff = at => Math.round((sod(Date.now()) - sod(at)) / 864e5)

export function listTime(at, lang, t) {
  const d = dayDiff(at)
  if (d <= 0) return clock(at, lang)
  if (d === 1) return t.yesterday
  if (d < 7) return new Intl.DateTimeFormat(locale(lang), { weekday: "short" }).format(at)
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short" }).format(at)
}
export function dayLabel(at, lang, t) {
  const d = dayDiff(at)
  if (d <= 0) return t.today
  if (d === 1) return t.yesterday
  return new Intl.DateTimeFormat(locale(lang), { weekday: "long", day: "numeric", month: "short" }).format(at)
}
export function initials(name = "") {
  if (RTL.test(name)) return [...name.trim()][0] || "?"
  const w = name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, "").split(/[\s\-·]+/).filter(Boolean)
  return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase()
}
// stable colour per person, 0..5
export const tone = (id = "") => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 6 }
export const fmt = (s = "", v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "")
export const mm = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0")
export const ts = value => (typeof value === "number" ? value : /^\d+$/.test(value) ? Number(value) : Date.parse(value) || Date.now())
