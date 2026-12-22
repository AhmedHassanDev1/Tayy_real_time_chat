"use client"
import { useId, useState } from "react"

const Eye = ({ off }) => (
  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
)

// Label + input + inline error. `reg` is the react-hook-form register() result.
export default function Field({ label, type = "text", reg, error, autoComplete, ltr, toggle }) {
  const id = useId(), errId = id + "-e"
  const [shown, setShown] = useState(false)
  const pw = type === "password"
  return (
    <div className="a-field">
      <label htmlFor={id}>{label}</label>
      <div className={"a-input" + (error ? " bad" : "")}>
        <input id={id} type={pw && shown ? "text" : type} autoComplete={autoComplete} dir={ltr ? "ltr" : undefined}
          inputMode={type === "email" ? "email" : undefined} spellCheck={false} autoCapitalize="none"
          aria-invalid={!!error} aria-describedby={error ? errId : undefined} {...reg} />
        {pw && (
          <button type="button" className="a-eye" onClick={() => setShown(s => !s)} aria-label={shown ? toggle.hide : toggle.show} aria-pressed={shown}>
            <Eye off={shown} />
          </button>
        )}
      </div>
      <p id={errId} className="a-err">{error || ""}</p>
    </div>
  )
}
