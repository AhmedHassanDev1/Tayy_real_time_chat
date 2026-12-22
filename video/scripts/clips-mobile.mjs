import { newPage, startRecording, wait, row, openChat, bot } from "./clip-lib.mjs"
const { page } = await newPage({ who: "me", mobile: true }); await openChat(page)
const r = await startRecording(page, "m-phone"); await wait(900)
const tap = async t => { await r.click(t, { ms: 420 }); }
await tap(row(page, "Flat 4B")); await wait(1500)
await page.mouse.wheel(0, -300); await wait(700); await page.mouse.wheel(0, 500); await wait(600)
const img = page.locator(".m-row img").first(); await img.scrollIntoViewIfNeeded(); await tap(img); await wait(900); await tap(page.locator(".m-row img").first()); await wait(1300)
await wait(900); await tap(".v-x"); await wait(700)
await tap(".chat-head .back"); await wait(800); await tap(row(page, "Nadia")); await wait(1300)
await bot("typing", { who: "nadia", conv: "nadia", on: 1 }); await wait(1800)
await bot("send", { who: "nadia", conv: "nadia", text: "Okay, I am here. Sharing my screen now." }); await bot("typing", { who: "nadia", conv: "nadia", on: 0 }); await wait(1800)
await r.stop(); await (await (await import("./clip-lib.mjs")).browserP).close()
