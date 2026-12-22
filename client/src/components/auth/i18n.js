// Bilingual copy for the auth pages. validation rules mirror utils/Input_validation.js.
export const T = {
  en: {
    brand: "Tayy", loginTitle: "Welcome back", loginSub: "Log in to pick up your conversations.",
    signupTitle: "Create your account", signupSub: "Takes a minute. No card, no phone number.",
    fullName: "Full name", email: "Email", password: "Password", confirm: "Confirm password",
    show: "Show password", hide: "Hide password",
    login: "Log in", loggingIn: "Logging in…", signup: "Create account", signingUp: "Creating account…",
    noAccount: "New to Tayy?", haveAccount: "Already have an account?", toSignup: "Create an account", toLogin: "Log in",
    successTitle: "Account created", successSub: "Taking you to the login page…",
    panelTitle: "Your conversations, in one calm place.", panelSub: "Photos, voice notes, typing and read receipts, in English and Arabic.",
    langLabel: "Language", back: "Home", shot: "Screenshot of the Tayy chat app",
    e: {
      nameRequired: "Enter your name", nameMax: "Keep it to 20 characters or fewer",
      emailRequired: "Enter your email", emailInvalid: "That email doesn't look right",
      passRequired: "Enter your password", passMin: "Use at least 9 characters",
      confirmRequired: "Confirm your password", mismatch: "Passwords don't match",
    },
  },
  ar: {
    brand: "Tayy", loginTitle: "أهلاً بعودتك", loginSub: "سجّل دخولك وكمّل محادثاتك.",
    signupTitle: "أنشئ حسابك", signupSub: "دقيقة واحدة. بدون بطاقة وبدون رقم هاتف.",
    fullName: "الاسم الكامل", email: "البريد الإلكتروني", password: "كلمة المرور", confirm: "تأكيد كلمة المرور",
    show: "إظهار كلمة المرور", hide: "إخفاء كلمة المرور",
    login: "تسجيل الدخول", loggingIn: "جارٍ تسجيل الدخول…", signup: "إنشاء الحساب", signingUp: "جارٍ إنشاء الحساب…",
    noAccount: "جديد على Tayy؟", haveAccount: "عندك حساب بالفعل؟", toSignup: "أنشئ حساباً", toLogin: "سجّل دخولك",
    successTitle: "تم إنشاء الحساب", successSub: "جارٍ تحويلك إلى صفحة تسجيل الدخول…",
    panelTitle: "محادثاتك كلها في مكان واحد هادئ.", panelSub: "صور ورسائل صوتية وإشعار الكتابة وتأكيد القراءة، بالعربية والإنجليزية.",
    langLabel: "اللغة", back: "الرئيسية", shot: "لقطة شاشة من تطبيق Tayy",
    e: {
      nameRequired: "اكتب اسمك", nameMax: "الاسم لا يزيد عن ٢٠ حرفاً",
      emailRequired: "اكتب بريدك الإلكتروني", emailInvalid: "البريد الإلكتروني غير صحيح",
      passRequired: "اكتب كلمة المرور", passMin: "كلمة المرور لا تقل عن ٩ أحرف",
      confirmRequired: "أكّد كلمة المرور", mismatch: "كلمتا المرور غير متطابقتين",
    },
  },
}

// Same rules as Input_validation.js; messages looked up per render so a language switch re-translates.
export const EMAIL_RE = /^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/
export const rules = (e, getValues) => ({
  full_name: { required: e.nameRequired, maxLength: { value: 20, message: e.nameMax } },
  email: { required: e.emailRequired, pattern: { value: EMAIL_RE, message: e.emailInvalid } },
  password: { required: e.passRequired, minLength: { value: 9, message: e.passMin } },
  loginPassword: { required: e.passRequired },
  confirm_password: { required: e.confirmRequired, validate: v => getValues("password") === v || e.mismatch },
})
