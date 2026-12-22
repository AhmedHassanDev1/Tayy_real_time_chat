import { launch, login, BASE } from "./lib.mjs"
const OUT = "E:/web Projects/Messenger/docs/screenshots/desktop/"
const { browser, ctx } = await launch(); const page = await ctx.newPage()
const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + name + ".png" }); console.log("shot", name) }
const row = text => page.locator(".side .row", { hasText: text }).first()
const step = async (label, fn) => { try { await fn() } catch (e) { console.log("FAILED", label, e.message.split("\n")[0]) } }
await login(page); await page.waitForTimeout(1500)

await step("viewer", async () => {
  await row("Flat 4B").click(); await page.waitForTimeout(1200)
  await page.locator(".m-row img").first().click(); await shot("10-photo-viewer", 1400)
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(600); await page.keyboard.press("Escape")
})
await step("menu", async () => {
  const msg = page.locator(".m-row", { hasText: "Dinner is on me tonight" }).first()
  await msg.hover(); await msg.locator(".m-more, .more").first().click(); await shot("11-message-actions", 800); await page.keyboard.press("Escape")
})
await step("search", async () => { await page.locator("#q").fill("na"); await shot("12-search", 1200); await page.locator("#q").fill(""); })
await step("newchat", async () => { await page.locator(".newchat").click(); await shot("13-new-chat", 1000); await page.keyboard.press("Escape") })
await step("unread", async () => { await page.locator(".side .tab", { hasText: "Unread" }).click(); await shot("14-unread-filter", 900); await page.locator(".side .tab", { hasText: "All" }).click() })
await step("settings", async () => { await page.locator(".rbtn.me").click(); await shot("15-settings-menu", 800); await page.keyboard.press("Escape") })
await step("ctx", async () => { await row("Ethan").click({ button: "right" }); await shot("16-conversation-menu", 800); await page.keyboard.press("Escape") })
await step("arabic", async () => { await page.locator('.rail .rbtn[aria-label*="anguage"], .rail .rbtn[data-tip*="anguage"]').first().click(); await row("ليلى").click().catch(()=>{}); await shot("17-arabic-interface", 1600) })
await browser.close()
