// Voice recording, voice/video messages, 1:1 voice + video calls (two real browsers, real WebRTC) and group flows.
import { chromium } from "playwright-core"
import { BASE, CHROME, st, fakeMedia } from "./lib.mjs"
const OUT = "E:/web Projects/Messenger/docs/screenshots/"

// Stand-in camera and microphone: a panning photo on a canvas and a quiet tone, so calls work without hardware.
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--autoplay-policy=no-user-gesture-required"] })
async function session(who, photo) {
  // log in once per persona; fresh context each run
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark", locale: "en-US", permissions: ["camera", "microphone"] })
  await c.addInitScript(fakeMedia(photo)); const p = await c.newPage()
  await p.goto(BASE + "/login"); await p.fill('input[type="email"]', st.emails[who]); await p.fill('input[type="password"]', st.password)
  await Promise.all([p.waitForURL("**/chat**"), p.click('button[type="submit"]')]); await p.waitForSelector(".app"); return { c, p }
}
const step = async (l, fn) => { try { await fn() } catch (e) { console.log("FAILED", l, e.message.split("\n")[0]) } }
const me = await session("me", "p1043.jpg"), nadia = await session("nadia", "p1060.jpg")
const P = me.p, N = nadia.p
const shot = async (page, name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + name + ".png" }); console.log("shot", name) }
const row = (p, t) => p.locator(".side .row", { hasText: t }).first()
await P.waitForTimeout(1500)

await step("video message", async () => { await row(P, "Nadia").click(); await P.waitForTimeout(1800)
  const v = P.locator("video.vid").first(); await v.scrollIntoViewIfNeeded(); await shot(P, "desktop/20-video-message", 1200) })
await step("voice message", async () => { await row(P, "Omar").click(); await P.waitForTimeout(1500)
  await P.locator(".m-row .play").first().click(); await shot(P, "desktop/21-voice-message-playing", 2500); await P.locator(".m-row .play").first().click() })
await step("recording", async () => { await P.locator(".mic").click(); await shot(P, "desktop/22-voice-recording", 3000) ; await P.locator(".discard").click().catch(() => P.keyboard.press("Escape")) })

await step("voice call", async () => {
  await row(P, "Nadia").click(); await P.locator('.call-b[aria-label*="oice"]').click()
  await N.waitForSelector(".call-in", { timeout: 15000 }); await shot(N, "desktop/23-incoming-voice-call", 1200)
  await shot(P, "desktop/24-calling-voice", 100)
  const accept = N.locator(".call-btn.acc"); await accept.click()
  await P.waitForTimeout(4500); await shot(P, "desktop/25-voice-call-active", 500)
  await P.locator(".call-btn.end").click(); await P.waitForTimeout(1500)
})
await step("video call", async () => {
  await row(P, "Nadia").click(); await P.locator('.call-b[aria-label*="ideo"]').click()
  await N.waitForSelector(".call-in", { timeout: 15000 }); await shot(N, "desktop/26-incoming-video-call", 1200)
  await N.locator(".call-btn.acc").click()
  await P.waitForTimeout(6000); await shot(P, "desktop/27-video-call-active", 500); await shot(N, "desktop/28-video-call-peer", 100)
  await P.locator(".call-btn.end").click(); await P.waitForTimeout(1800)
  await shot(P, "desktop/29-call-in-history", 500)
})
await browser.close()
