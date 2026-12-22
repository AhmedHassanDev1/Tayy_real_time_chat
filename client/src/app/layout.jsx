import { Rubik, Outfit } from "next/font/google"
import Providers from "../components/providers/index"
import "./globals.css"

const rubik = Rubik({ subsets: ["latin", "arabic"], weight: ["400", "500", "600"], variable: "--font-rubik", display: "swap" })
const outfit = Outfit({ subsets: ["latin"], weight: ["500"], variable: "--font-outfit", display: "swap" })

export const metadata = {
  title: "Tayy — chat that keeps up",
  description: "Fast, private-feeling messaging for people and groups. Photos, voice notes, live typing, read receipts. English and Arabic."
}
export const viewport = { themeColor: "#09090a", colorScheme: "dark" }

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${rubik.variable} ${outfit.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
