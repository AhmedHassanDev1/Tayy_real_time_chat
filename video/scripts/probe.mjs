import { launch, login } from "./lib.mjs"
const { browser, ctx } = await launch(); const page = await ctx.newPage()
page.on("console", m => m.type() === "error" && console.log("console error:", m.text().slice(0, 200)))
await login(page); await page.waitForTimeout(2500)
await page.screenshot({ path: "probe.png" })
await browser.close()
