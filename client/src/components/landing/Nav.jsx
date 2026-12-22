"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import LogoMark from "./LogoMark"

export default function Nav({ t, lang, setLang, signed }) {
  const [open, setOpen] = useState(false)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const on = () => setStuck(window.scrollY > 8)
    on()
    window.addEventListener("scroll", on, { passive: true })
    return () => window.removeEventListener("scroll", on)
  }, [])
  const close = () => setOpen(false)
  const links = [["#features", t.nav.features], ["#faq", t.nav.faq]]
  return (
    <header className="lp-nav" data-stuck={stuck || open}>
      <div className="lp-wrap lp-nav-in">
        <Link href="/" className="lp-brand" aria-label={t.brand}>
          <LogoMark />
          <span>{t.brand}</span>
        </Link>
        <nav className="lp-links" aria-label="Primary">
          {links.map(([h, l]) => <a key={h} href={h}>{l}</a>)}
        </nav>
        <div className="lp-nav-end">
          <div className="lp-lang" role="group" aria-label={t.nav.lang}>
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">EN</button>
            <button type="button" aria-pressed={lang === "ar"} onClick={() => setLang("ar")} lang="ar">عربي</button>
          </div>
          {signed ? (
            <Link href="/chat" className="lp-btn lp-btn-primary lp-btn-sm lp-hide-s">{t.nav.open}</Link>
          ) : (
            <>
              <Link href="/login" className="lp-nav-login">{t.nav.login}</Link>
              <Link href="/signup" className="lp-btn lp-btn-primary lp-btn-sm lp-hide-s">{t.nav.start}</Link>
            </>
          )}
          <button type="button" className="lp-burger" aria-expanded={open} aria-controls="lp-menu" aria-label={t.nav.menu} onClick={() => setOpen(o => !o)}>
            <svg viewBox="0 0 24 24" className="ic" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      <div id="lp-menu" className="lp-menu" hidden={!open}>
        <div className="lp-wrap">
          {links.map(([h, l]) => <a key={h} href={h} onClick={close}>{l}</a>)}
          {signed ? (
            <Link href="/chat" className="lp-btn lp-btn-primary" onClick={close}>{t.nav.open}</Link>
          ) : (
            <>
              <Link href="/login" onClick={close}>{t.nav.login}</Link>
              <Link href="/signup" className="lp-btn lp-btn-primary" onClick={close}>{t.nav.start}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
