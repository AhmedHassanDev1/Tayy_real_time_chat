import { newPage, startRecording, wait, row, openChat } from "./clip-lib.mjs"
const A = await newPage({ who: "me" }), B = await newPage({ who: "nadia" })
await Promise.all([openChat(A.page), openChat(B.page)])
await A.page.locator(".side .row", { hasText: "Nadia" }).first().click(); await wait(800)
const ra = await startRecording(A.page, "call-me"), rb = await startRecording(B.page, "call-nadia")
const end = async () => { await ra.click(".call-btn.end"); await wait(1600) }
await wait(900)
// voice call
await ra.click('.call-b[aria-label*="oice"]'); await B.page.waitForSelector(".call-in", { timeout: 15000 }); await wait(1500)
await rb.click(".call-btn.acc"); await wait(4200); await end()
// video call
await ra.click('.call-b[aria-label*="ideo"]'); await B.page.waitForSelector(".call-in", { timeout: 15000 }); await wait(1500)
await rb.click(".call-btn.acc"); await wait(5500); await end()
await Promise.all([ra.stop(), rb.stop()])
await (await (await import("./clip-lib.mjs")).browserP).close()
