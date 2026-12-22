import { chromium } from "playwright-core"
import { BASE, CHROME, st } from "./lib.mjs"
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
for (const who of ["me", "nadia"]) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await ctx.newPage()
  await p.goto(BASE + "/login"); await p.fill('input[type="email"]', st.emails[who]); await p.fill('input[type="password"]', st.password)
  await Promise.all([p.waitForURL("**/chat**"), p.click('button[type="submit"]')]); await p.waitForSelector(".app")
  await ctx.storageState({ path: `E:/web Projects/Messenger/video/scripts/state-${who}.json` }); console.log("state", who)
}
await browser.close()
