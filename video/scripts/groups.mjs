// Group flows (create, members, admin actions), mobile calls/recording, and the rope loader.
import { launch, login, BASE, fakeMedia } from "./lib.mjs"
const ROOT = "E:/web Projects/Messenger/docs/screenshots/"
const bot = (p, q) => fetch(`http://127.0.0.1:8120/${p}?` + new URLSearchParams(q))
const step = async (l, fn) => { try { await fn() } catch (e) { console.log("FAILED", l, e.message.split("\n")[0]) } }

{ // desktop
  const { browser, ctx } = await launch(); const page = await ctx.newPage()
  const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: ROOT + "desktop/" + name + ".png" }); console.log("shot", name) }
  await login(page); await page.waitForTimeout(1200)
  await ctx.storageState({ path: "E:/web Projects/Messenger/video/scripts/state.json" })
  await step("create group", async () => {
    await page.locator(".newchat").click(); await page.waitForTimeout(500); await page.getByText("New group", { exact: true }).click(); await page.waitForTimeout(700)
    await page.locator(".sheet .txt").fill("Launch week")
    for (const q of ["Nadia", "Omar", "Sara"]) { await page.locator(".sheet-search input").fill(q); await page.waitForTimeout(900); await page.locator(".pick-list .person").first().click(); await page.waitForTimeout(250) }
    await page.locator(".sheet-search input").fill(""); await shot("30-group-create", 900)
    await page.locator(".sheet .cta").click(); await page.waitForTimeout(1800)
  })
  await step("group chat", async () => {
    await page.locator("textarea[aria-label]").first().fill("Welcome to launch week. Build goes out Thursday.")
    await page.keyboard.press("Enter"); await page.waitForTimeout(900)
    await bot("typing", { who: "nadia", conv: "nadia", on: 0 })
    await shot("31-group-created", 1200)
  })
  await step("group info", async () => {
    await page.locator(".chat-head .iconbtn").last().click(); await page.waitForTimeout(1000)
    await page.locator(".info .mem .more, .info .mem button").nth(1).click().catch(() => {}); await shot("32-group-members-admin", 900); await page.keyboard.press("Escape")
    await page.getByText(/Add members/i).first().click(); await page.waitForTimeout(700)
    await page.locator(".sheet-search input").fill("Yara"); await shot("33-group-add-members", 1200); await page.keyboard.press("Escape")
  })
  await browser.close()
}
{ // mobile: voice recording, group, call
  const { browser, ctx } = await launch({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, storageState: "E:/web Projects/Messenger/video/scripts/state.json", permissions: ["microphone", "camera"] })
  await ctx.addInitScript(fakeMedia("p1043.jpg")); const page = await ctx.newPage()
  const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: ROOT + "mobile/" + name + ".png" }); console.log("shot", name) }
  await page.goto(BASE + "/chat"); await page.waitForSelector(".app"); await page.waitForTimeout(1200)
  await step("mobile group list", async () => { await page.locator(".side .tab", { hasText: "Groups" }).click(); await shot("10-groups-tab", 900); await page.locator(".side .tab", { hasText: "All" }).click() })
  await step("mobile recording", async () => { await page.locator(".side .row", { hasText: "Omar" }).first().click(); await page.waitForTimeout(1500); await shot("11-voice-message", 600)
    await page.locator(".mic").click(); await shot("12-voice-recording", 2500); await page.locator(".discard").dispatchEvent("click").catch(() => {}) })
  await step("mobile video msg", async () => { await page.locator(".chat-head .back").click(); await page.waitForTimeout(600); await page.locator(".side .row", { hasText: "Nadia" }).first().click(); await page.waitForTimeout(1800); await page.locator("video.vid").first().scrollIntoViewIfNeeded(); await shot("13-video-message", 1200); await page.locator(".chat-head .back").click() })
  await browser.close()
}
{ // the boot screen
  const { browser, ctx } = await launch({ storageState: "E:/web Projects/Messenger/video/scripts/state.json" }); const page = await ctx.newPage()
  await page.route("**/api/auth/session*", async r => { await new Promise(s => setTimeout(s, 5000)); r.continue() })
  await page.goto(BASE + "/chat", { waitUntil: "commit" }); await page.waitForSelector(".boot")
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(380); await page.screenshot({ path: ROOT + `desktop/00-loader-${i}.png`, clip: { x: 520, y: 270, width: 400, height: 360 } }) }
  console.log("loader ok"); await browser.close()
}
