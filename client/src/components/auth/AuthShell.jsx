"use client"
import Logo from "./Logo"
import { useLang } from "@/utils/lang"
import { T } from "./i18n"

export default function AuthShell({ children }) {
  const [lang, setLang] = useLang()
  const t = T[lang]
  return (
    <main className="a-page">
      <section className="a-side">
        <div className="a-card">
          <header className="a-top">
            <span className="a-brand"><Logo size={36} /><b>{t.brand}</b></span>
            <div className="a-lang" role="group" aria-label={t.langLabel}>
              {["en", "ar"].map(l => (
                <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "en" ? "EN" : "عربي"}</button>
              ))}
            </div>
          </header>
          {children}
        </div>
      </section>
      <aside className="a-panel" aria-hidden="false">
        <div className="a-copy">
          <h2>{t.panelTitle}</h2>
          <p>{t.panelSub}</p>
        </div>
        <figure className="a-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/shots/1-desktop-chat.png" alt={t.shot} />
        </figure>
      </aside>
    </main>
  )
}
