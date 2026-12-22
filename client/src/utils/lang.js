"use client"
import { useCallback, useEffect, useSyncExternalStore } from "react"

// One language for the whole app ("en" | "ar"), kept in localStorage and mirrored on <html lang dir>.
const KEY = "lamma.lang"
const listeners = new Set()
const read = () => { try { return localStorage.getItem(KEY) === "ar" ? "ar" : "en" } catch { return "en" } }

export function applyLang(lang) {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"
}

export function useLang() {
  const lang = useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    read,
    () => "en"
  )
  useEffect(() => { applyLang(lang) }, [lang])
  const setLang = useCallback(next => {
    try { localStorage.setItem(KEY, next) } catch {}
    listeners.forEach(cb => cb())
  }, [])
  return [lang, setLang]
}
