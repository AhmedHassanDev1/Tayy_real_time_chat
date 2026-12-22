"use client"
import "./landing.css"
import { useEffect, useRef } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useLang } from "@/utils/lang"
import { T } from "@/components/landing/copy"
import Nav from "@/components/landing/Nav"
import Hero from "@/components/landing/Hero"
import LogoMark from "@/components/landing/LogoMark"

const PHONES = ["/shots/3-mobile-list.png", "/shots/4-mobile-chat.png", "/shots/5-mobile-viewer.png"]

export default function Home() {
  const [lang, setLang] = useLang()
  const { data } = useSession()
  const signed = !!data?.user
  const t = T[lang]
  const root = useRef(null)

  // Scroll reveals below the fold: content stays visible unless this effect arms them.
  useEffect(() => {
    const r = root.current
    if (!r || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add("in"); io.unobserve(e.target) }
    }), { rootMargin: "0px 0px -8% 0px" })
    r.querySelectorAll(".rv").forEach(n => io.observe(n))
    r.dataset.rv = "on"
    return () => { io.disconnect(); delete r.dataset.rv }
  }, [])

  return (
    <div className="lp" ref={root}>
      <Nav t={t} lang={lang} setLang={setLang} signed={signed} />
      <main>
        <Hero t={t} lang={lang} setLang={setLang} signed={signed} />

        <section id="features" className="lp-more lp-wrap" aria-labelledby="lp-more-h">
          <div className="lp-more-in rv">
            <div className="lp-more-text">
              <h2 id="lp-more-h" className="lp-h2">{t.more.h2}</h2>
              <p className="lp-lead">{t.more.p}</p>
            </div>
            <div className="lp-phones">
              {PHONES.map((src, i) => (
                <div key={src} className="lp-phone">
                  <img src={src} width="390" height="844" alt={t.more.alts[i]} loading="lazy" decoding="async" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="lp-faq-sec lp-wrap" aria-labelledby="lp-faq-h">
          <h2 id="lp-faq-h" className="lp-h2 rv">{t.faq.h2}</h2>
          <div className="lp-faq rv">
            {t.faq.items.map((f, i) => (
              <details key={i}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-wrap lp-close-sec" aria-labelledby="lp-close-h">
          <div className="lp-close rv">
            <h2 id="lp-close-h" className="lp-h2">{t.cta.h2}</h2>
            <p className="lp-lead">{t.cta.p}</p>
            <div className="lp-cta lp-cta-c">
              {signed
                ? <Link href="/chat" className="lp-btn lp-btn-primary">{t.cta.open}</Link>
                : <>
                    <Link href="/signup" className="lp-btn lp-btn-primary">{t.cta.btn}</Link>
                    <Link href="/login" className="lp-btn lp-btn-ghost">{t.cta.login}</Link>
                  </>}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <div className="lp-foot-brand">
            <Link href="/" className="lp-brand" aria-label={t.brand}><LogoMark /><span>{t.brand}</span></Link>
            <p>{t.foot.tag}</p>
          </div>
          <nav aria-label="Footer" className="lp-foot-links">
            <a href="#features">{t.nav.features}</a>
            <a href="#faq">{t.nav.faq}</a>
            {signed ? <Link href="/chat">{t.nav.open}</Link> : <><Link href="/signup">{t.foot.signup}</Link><Link href="/login">{t.foot.login}</Link></>}
          </nav>
        </div>
      </footer>
    </div>
  )
}
