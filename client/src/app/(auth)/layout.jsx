import AuthShell from "@/components/auth/AuthShell"
import "./auth.css"

export default function Layout({ children }) {
  return <AuthShell>{children}</AuthShell>
}
