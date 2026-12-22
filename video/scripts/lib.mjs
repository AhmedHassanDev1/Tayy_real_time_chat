import { chromium } from "playwright-core"
import fs from "node:fs"
export const st = JSON.parse(fs.readFileSync(new URL("./demo-state.json", import.meta.url)))
export const BASE = "http://localhost:3000"
export const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
export async function launch(opts = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--disable-features=TranslateUI", "--autoplay-policy=no-user-gesture-required"] })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark", locale: "en-US", ...opts })
  return { browser, ctx }
}
export async function login(page, who = "me") {
  await page.goto(BASE + "/login")
  await page.fill('input[type="email"], input[name="email"]', st.emails[who])
  await page.fill('input[type="password"], input[name="password"]', st.password)
  await Promise.all([page.waitForURL("**/chat**", { timeout: 20000 }), page.click('button[type="submit"]')])
  await page.waitForSelector(".app", { timeout: 20000 })
}

// Stand-in camera and microphone (panning photo + tremolo tone) so recording and calls work without hardware.
const ASSETS = "http://localhost:8110"
export const fakeMedia = photo => `(() => {
  const mk = () => {
    const c = Object.assign(document.createElement("canvas"), { width: 640, height: 480 }), x = c.getContext("2d")
    const img = new Image(); img.crossOrigin = "anonymous"; img.src = "${ASSETS}/${photo}"
    const t0 = performance.now()
    ;(function draw() { const t = (performance.now() - t0) / 1000
      if (img.complete && img.naturalWidth) { const s = 480 / img.naturalHeight * 1.4, w = img.naturalWidth * s, off = (w - 640) * (.5 + .5 * Math.sin(t * .6)); x.drawImage(img, -off, -(img.naturalHeight * s - 480) / 2, w, img.naturalHeight * s) } else { x.fillStyle = "#222"; x.fillRect(0, 0, 640, 480) }
      requestAnimationFrame(draw) })()
    return c.captureStream(30)
  }
  const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  navigator.mediaDevices.getUserMedia = async cons => {
    const out = new MediaStream()
    if (cons.video) mk().getVideoTracks().forEach(t => out.addTrack(t))
    if (cons.audio) { const ac = new AudioContext(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination(); g.gain.value = .35; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 2.6; lg.gain.value = .3; l.connect(lg).connect(g.gain); l.start(); o.connect(g).connect(d); o.start(); d.stream.getAudioTracks().forEach(t => out.addTrack(t)) }
    return out
  }
})()`

