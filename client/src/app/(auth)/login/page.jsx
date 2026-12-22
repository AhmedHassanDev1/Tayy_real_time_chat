"use client"
import { chatRoute, SignUpRoute } from "@/constants/router"
import { signIn } from "next-auth/react"
import { useForm } from "react-hook-form"
import { LogIn } from "@/utils/auth"
import { useState } from "react"
import Link from "next/link"
import Field from "@/components/auth/Field"
import { T, rules } from "@/components/auth/i18n"
import { useLang } from "@/utils/lang"

function Page() {
  const [lang] = useLang()
  const t = T[lang], r = rules(t.e)
  const { register, handleSubmit, formState: { errors } } = useForm()
  const [formError, setFormError] = useState("")
  const [loading, setLoading] = useState(false)

  const submit = async data => {
    try {
      setLoading(true); setFormError("")
      const { email, password } = data
      const { _id, name, image } = await LogIn(email, password)
      await signIn("credentials", { name, email, _id, image, redirect: true, callbackUrl: chatRoute })
    } catch (error) {
      setFormError(error?.message || "")
      setLoading(false)
    }
  }

  return (
    <>
      <h1 className="a-h">{t.loginTitle}</h1>
      <p className="a-sub">{t.loginSub}</p>
      <form className="a-form" onSubmit={handleSubmit(submit)} noValidate>
        <Field label={t.email} type="email" ltr autoComplete="email" reg={register("email", r.email)} error={errors.email?.message} />
        <Field label={t.password} type="password" autoComplete="current-password" toggle={t} reg={register("password", r.loginPassword)} error={errors.password?.message} />
        {formError && <div className="a-form-err" role="alert">{formError}</div>}
        <button className="a-btn" type="submit" disabled={loading}>
          {loading && <span className="a-spin" aria-hidden="true" />}{loading ? t.loggingIn : t.login}
        </button>
      </form>
      <p className="a-alt">{t.noAccount} <Link href={SignUpRoute}>{t.toSignup}</Link></p>
    </>
  )
}
export default Page
