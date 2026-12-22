import { launch, login, BASE } from "./lib.mjs"
const OUT = "E:/web Projects/Messenger/docs/screenshots/desktop/"
const { browser, ctx } = await launch(); const page = await ctx.newPage()
const shot = async (name, opts = {}) => { await page.waitForTimeout(opts.wait ?? 900); await page.screenshot({ path: OUT + name + ".png", ...opts.s }); console.log("shot", name) }
const row = text => page.locator(".side .row", { hasText: text }).first()

// landing + auth (signed out)
await page.goto(BASE + "/"); await page.waitForTimeout(2500); await shot("01-landing-hero", { wait: 1500 })
await page.evaluate(() => document.querySelector("#features")?.scrollIntoView()); await shot("02-landing-features", { wait: 1800 })
await page.goto(BASE + "/login"); await shot("03-login")
await page.goto(BASE + "/signup"); await shot("04-signup")

await login(page); await page.waitForTimeout(1500)
await shot("05-chat-list")
await row("Flat 4B").click(); await page.waitForTimeout(1500)
await shot("06-group-conversation", { wait: 1500 })
await page.locator(".chat-head .iconbtn").last().click(); await shot("07-chat-info", { wait: 1200 })
await page.locator(".chat-head .iconbtn").last().click().catch(() => {}); 
await row("Nadia").click(); await shot("08-direct-conversation", { wait: 1500 })
await row("ليلى").click(); await shot("09-arabic-conversation", { wait: 1500 })
await browser.close()
