import { launch, login, BASE } from "./lib.mjs"
import { startRecording } from "./rec.mjs"
const { browser, ctx } = await launch({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }); const page = await ctx.newPage()
await login(page); await page.waitForTimeout(1500)
const r = await startRecording(page, "test")
await r.click(page.locator(".side .row", { hasText: "Flat 4B" }).first()); await page.waitForTimeout(1500)
await r.click(page.locator(".m-row img").first()); await page.waitForTimeout(1500)
await r.stop(); await browser.close()
