import { newPage, startRecording, BASE, st, bot, wait, row, openChat } from "./clip-lib.mjs"
const only = process.argv.slice(2)
const want = n => !only.length || only.includes(n)
const safe = async (n, fn) => { if (!want(n)) return; try { await fn() } catch (e) { console.log("FAILED", n, e.message.split("\n")[0]) } }
const scroll = async (page, r, dy, steps = 6) => { for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await page.waitForTimeout(60) } }

await safe("landing", async () => {
  const { page, ctx } = await newPage({ noState: true }); await page.goto(BASE + "/"); await page.waitForTimeout(1200)
  const r = await startRecording(page, "landing"); await page.waitForTimeout(900)
  await r.click(page.getByRole("button", { name: "Photo stacks" })); await page.waitForTimeout(1400)
  await r.click(page.getByRole("button", { name: "Voice notes" })); await page.waitForTimeout(1400)
  await r.go(1000, 700, 500); await scroll(page, r, 950, 14); await page.waitForTimeout(1300)
  await r.stop(); await ctx.close()
})

await safe("login", async () => {
  const { page, ctx } = await newPage({ noState: true }); await page.goto(BASE + "/login"); await page.waitForTimeout(900)
  await page.route("**/api/auth/session*", async route => { await new Promise(s => setTimeout(s, 1700)); route.continue() })
  const r = await startRecording(page, "login"); await page.waitForTimeout(700)
  await r.type('input[type="email"]', st.emails.me, 38); await r.type('input[type="password"]', st.password, 38)
  await r.click('button[type="submit"]'); await page.waitForSelector(".boot", { timeout: 15000 }).catch(() => {})
  await page.waitForSelector(".app", { timeout: 20000 }); await page.waitForTimeout(900)
  await r.hover(row(page, "Nadia"), { ms: 800 }); await page.waitForTimeout(900)
  await r.stop(); await ctx.close()
})

await safe("group", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "group"); await page.waitForTimeout(700)
  await r.click(row(page, "Flat 4B")); await page.waitForTimeout(1500)
  await r.go(1300, 560, 500); await scroll(page, r, -500, 8); await page.waitForTimeout(500); await scroll(page, r, 700, 10); await page.waitForTimeout(600)
  const img = page.locator(".m-row img").first(); await img.scrollIntoViewIfNeeded()
  await r.click(img); await page.waitForTimeout(1100)
  await r.click(page.locator(".m-row img").first()); await page.waitForTimeout(1300)
  await r.click(".v-nav.next"); await page.waitForTimeout(700); await r.click(".v-nav.next"); await page.waitForTimeout(900)
  await r.click(".v-x"); await page.waitForTimeout(900)
  await r.stop(); await ctx.close()
})

await safe("realtime", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "realtime"); await page.waitForTimeout(600)
  await r.click(row(page, "Nadia")); await page.waitForTimeout(1500)
  await r.type("textarea[aria-label]", "Perfect, sharing the build link now.", 42); await page.waitForTimeout(350); await page.keyboard.press("Enter")
  await page.waitForTimeout(900); await bot("read", { who: "nadia", conv: "nadia" }); await page.waitForTimeout(1400)
  await bot("typing", { who: "nadia", conv: "nadia", on: 1 }); await page.waitForTimeout(2200)
  await bot("send", { who: "nadia", conv: "nadia", text: "Got it. Opening it now." }); await bot("typing", { who: "nadia", conv: "nadia", on: 0 }); await page.waitForTimeout(2000)
  await r.stop(); await ctx.close()
})

await safe("voice", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "voice"); await page.waitForTimeout(500)
  await r.click(row(page, "Omar")); await page.waitForTimeout(1500)
  await r.click(".m-row .play"); await page.waitForTimeout(3400); await r.click(".m-row .play"); await page.waitForTimeout(500)
  await r.click(".mic"); await page.waitForTimeout(3600)
  await r.click(".discard"); await page.waitForTimeout(900)
  await r.stop(); await ctx.close()
})

await safe("videomsg", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "videomsg"); await page.waitForTimeout(500)
  await r.click(row(page, "Nadia")); await page.waitForTimeout(1500)
  const v = page.locator("video.vid").first(); await v.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  await r.click(v); await page.waitForTimeout(3800)
  await r.stop(); await ctx.close()
})

await safe("newgroup", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "newgroup"); await page.waitForTimeout(500)
  await r.click(".newchat"); await page.waitForTimeout(700); await r.click(page.getByText("New group", { exact: true })); await page.waitForTimeout(800)
  await r.type(".sheet .txt", "Launch week", 50)
  for (const q of ["Nadia", "Omar", "Sara"]) { await r.type(".sheet-search input", q, 45); await page.waitForTimeout(950); await r.click(".pick-list .person"); await page.locator(".sheet-search input").fill(""); await page.waitForTimeout(200) }
  await page.waitForTimeout(500); await r.click(".sheet .cta"); await page.waitForTimeout(1600)
  await r.type("textarea[aria-label]", "Welcome to launch week. Build goes out Thursday.", 36); await page.keyboard.press("Enter"); await page.waitForTimeout(1000)
  await r.click(".chat-head .iconbtn:last-child"); await page.waitForTimeout(1200)
  await r.hover(".info .mem:nth-of-type(2)", { ms: 500 }).catch(() => {}); await page.waitForTimeout(900)
  await r.stop(); await ctx.close()
})

await safe("arabic", async () => {
  const { page, ctx } = await newPage({}); await openChat(page)
  const r = await startRecording(page, "arabic"); await page.waitForTimeout(700)
  await r.click(row(page, "ليلى")); await page.waitForTimeout(1500)
  await r.click(".rail .rbtn:not(.me) >> nth=-1"); await page.waitForTimeout(1800)
  await r.stop(); await ctx.close()
})
const b = await (await import("./clip-lib.mjs")).browserP; await b.close()
