import { chromium } from "playwright-core"
import { BASE, CHROME, st, fakeMedia } from "./lib.mjs"
import { startRecording } from "./rec.mjs"
export { BASE, st, startRecording }
export const STATE = who => `E:/web Projects/Messenger/video/scripts/state-${who}.json`
export const browserP = chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] })
export async function newPage({ who, mobile = false, noState = false } = {}) {
  const browser = await browserP
  const ctx = await browser.newContext({
    ...(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }),
    colorScheme: "dark", locale: "en-US", permissions: ["camera", "microphone"], ...(noState ? {} : { storageState: STATE(who ?? "me") })
  })
  await ctx.addInitScript(fakeMedia(who === "nadia" ? "p1060.jpg" : "p1043.jpg"))
  const page = await ctx.newPage(); return { page, ctx }
}
export const bot = (p, q) => fetch(`http://127.0.0.1:8120/${p}?` + new URLSearchParams(q))
export const wait = ms => new Promise(r => setTimeout(r, ms))
export const row = (page, t) => page.locator(".side .row", { hasText: t }).first()
export async function openChat(page) { await page.goto(BASE + "/chat"); await page.waitForSelector(".app"); await page.waitForTimeout(1200) }
