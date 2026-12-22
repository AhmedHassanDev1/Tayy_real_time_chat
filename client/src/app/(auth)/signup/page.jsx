"use client"
import { useForm } from "react-hook-form"
import { SignUp } from "@/utils/auth"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { LogInRoute } from "@/constants/router"
import Link from "next/link"
import Field from "@/components/auth/Field"
import { T, rules } from "@/components/auth/i18n"
import { useLang } from "@/utils/lang"

function Page() {
  const [lang] = useLang()
  const t = T[lang]
  const { getValues, register, handleSubmit, formState: { errors } } = useForm()
  const r = rules(t.e, getValues)
  const router = useRouter()
  const [formError, setFormError] = useState("")
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async data => {
    try {
      setLoading(true); setFormError("")
      await SignUp(data)
      setDone(true)
      setTimeout(() => router.push(LogInRoute), 1400)
    } catch (error) {
      setFormError(error?.message || "")
      setLoading(false)
    }
  }

  if (done) return (
    <div className="a-done" role="status">
      <svg viewBox="0 0 24 24" className="a-tick" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--b1)" /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--on-b)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <h1 className="a-h">{t.successTitle}</h1>
      <p className="a-sub">{t.successSub}</p>
    </div>
  )

  return (
    <>
      <h1 className="a-h">{t.signupTitle}</h1>
      <p className="a-sub">{t.signupSub}</p>
      <form className="a-form" onSubmit={handleSubmit(submit)} noValidate>
        <Field label={t.fullName} autoComplete="name" reg={register("full_name", r.full_name)} error={errors.full_name?.message} />
        <Field label={t.email} type="email" ltr autoComplete="email" reg={register("email", r.email)} error={errors.email?.message} />
        <Field label={t.password} type="password" autoComplete="new-password" toggle={t} reg={register("password", r.password)} error={errors.password?.message} />
        <Field label={t.confirm} type="password" autoComplete="new-password" toggle={t} reg={register("confirm_password", r.confirm_password)} error={errors.confirm_password?.message} />
        {formError && <div className="a-form-err" role="alert">{formError}</div>}
        <button className="a-btn" type="submit" disabled={loading}>
          {loading && <span className="a-spin" aria-hidden="true" />}{loading ? t.signingUp : t.signup}
        </button>
      </form>
      <p className="a-alt">{t.haveAccount} <Link href={LogInRoute}>{t.toLogin}</Link></p>
    </>
  )
}
export default Page
