import { launch, login, BASE, st } from "./lib.mjs"
import fs from "node:fs"
const ROOT = "E:/web Projects/Messenger/docs/screenshots/"
const bot = (p, q) => fetch(`http://127.0.0.1:8120/${p}?` + new URLSearchParams(q))
const step = async (label, fn) => { try { await fn() } catch (e) { console.log("FAILED", label, e.message.split("\n")[0]) } }

async function run(kind) {
  const mobile = kind === "mobile", OUT = ROOT + kind + "/"
  const { browser, ctx } = await launch(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
    : {})
  const page = await ctx.newPage()
  const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + name + ".png" }); console.log(kind, name) }
  const row = t => page.locator(".side .row", { hasText: t }).first()
  const back = async () => { if (mobile) await page.locator(".chat-head .back").click(); await page.waitForTimeout(700) }
  const n = (d, m) => mobile ? m : d

  // loader: hold the session request so the boot screen stays visible
  await page.goto(BASE + "/"); await page.waitForTimeout(2200); await shot(n("01-landing-hero", "01-landing"), 1200)
  if (!mobile) { await page.evaluate(() => document.querySelector("#features")?.scrollIntoView()); await shot("02-landing-features", 1800) }
  await page.goto(BASE + "/login"); await shot(n("03-login", "02-login"))
  if (!mobile) { await page.goto(BASE + "/signup"); await shot("04-signup") }

  await login(page); await ctx.storageState({ path: "E:/web Projects/Messenger/video/scripts/state.json" }); await page.waitForTimeout(1500)
  await shot(n("05-chat-list", "03-chat-list"), 1200)

  await step("group", async () => {
    await row("Flat 4B").click(); await page.waitForTimeout(1500)
    await shot(n("06-group-conversation", "04-group-conversation"), 1500)
    await step("viewer", async () => {
      const img = page.locator(".m-row img").first()
      await img.click(); await page.waitForTimeout(900)
      if (!mobile) await shot("10-photo-stack-expanded", 300)
      await page.locator(".m-row img").first().click(); await shot(n("11-photo-viewer", "05-photo-viewer"), 1400)
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(500)
      await page.locator(".v-x").click().catch(() => page.keyboard.press("Escape")); await page.waitForTimeout(600)
    })
    if (!mobile) await step("info", async () => { await page.locator(".chat-head .iconbtn").last().click(); await shot("07-chat-info", 1200); await page.locator(".info .iconbtn").first().click() })
    if (!mobile) await step("menu", async () => {
      const msg = page.locator(".m-row", { hasText: "Dinner is on me tonight" }).first()
      await msg.hover(); await msg.locator(".m-more, .more").first().click(); await shot("12-message-actions", 800); await page.keyboard.press("Escape")
    })
    await back()
  })
  await step("direct", async () => { await row("Nadia").click(); await shot(n("08-direct-conversation", "06-direct-conversation"), 1500)
    await bot("typing", { who: "nadia", conv: "nadia", on: 1 }); await shot(n("09-live-typing", "07-live-typing"), 1000)
    await bot("send", { who: "nadia", conv: "nadia", text: "Okay, I'm here. Sharing my screen now." }); await bot("typing", { who: "nadia", conv: "nadia", on: 0 })
    await shot(n("09b-live-message", "07b-live-message"), 1200); await back() })
  await step("arabic-chat", async () => { await row("ليلى").click(); await shot(n("13-arabic-conversation", "08-arabic-conversation"), 1500); await back() })
  if (!mobile) {
    await step("search", async () => { await page.locator("#q").fill("na"); await shot("14-search", 1200); await page.locator("#q").fill("") })
    await step("unread", async () => { await page.locator(".side .tab", { hasText: "Unread" }).click(); await shot("15-unread-filter", 900); await page.locator(".side .tab", { hasText: "All" }).click() })
    await step("newgroup", async () => { await page.locator(".newchat").click(); await page.waitForTimeout(600); await page.getByText("New group", { exact: true }).click(); await shot("16-new-group", 1200); await page.keyboard.press("Escape"); await page.keyboard.press("Escape") })
    await step("ctx", async () => { await row("Ethan").click({ button: "right" }); await shot("17-conversation-menu", 800); await page.keyboard.press("Escape") })
    await step("settings", async () => { await page.locator(".rbtn.me").click(); await shot("18-settings-menu", 800); await page.keyboard.press("Escape") })
    await step("arabic-ui", async () => { await page.locator(".rail .rbtn:not(.me)").last().click(); await page.waitForTimeout(900); await row("Nadia").click(); await shot("19-arabic-interface", 1500) })
  } else {
    await step("search", async () => { await page.locator("#q").fill("na"); await shot("09-search", 1200) })
  }
  await browser.close()
}
fs.mkdirSync(ROOT + "desktop", { recursive: true }); fs.mkdirSync(ROOT + "mobile", { recursive: true })
for (const f of fs.readdirSync(ROOT + "desktop")) fs.rmSync(ROOT + "desktop/" + f)
await run("desktop"); await run("mobile")

// the boot screen: delay the session lookup so the rope loader is on screen
{
  const { browser, ctx } = await launch({ storageState: "E:/web Projects/Messenger/video/scripts/state.json" }); const page = await ctx.newPage()
  await page.route("**/api/auth/session*", async r => { await new Promise(s => setTimeout(s, 4000)); r.continue() })
  await page.goto(BASE + "/chat", { waitUntil: "commit" }); await page.waitForSelector(".boot")
  for (const [i, ms] of [[0, 700], [1, 450], [2, 450]]) { await page.waitForTimeout(ms); await page.screenshot({ path: ROOT + `desktop/00-loader-${i}.png`, clip: { x: 520, y: 270, width: 400, height: 360 } }) }
  await browser.close()
}
