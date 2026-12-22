// montage.mjs out.png cols scaleDivisor files... : nearest-neighbour contact sheet of still images.
import { decode, encode } from "./png.mjs"
const [out, cols, div, ...files] = process.argv.slice(2), C = +cols, D = +div
const imgs = files.map(f => decode(f)), w = Math.floor(imgs[0].W / D), h = Math.floor(imgs[0].H / D), R = Math.ceil(imgs.length / C)
const o = new Uint8Array(w * C * h * R * 3).fill(40)
imgs.forEach((im, i) => { const ox = (i % C) * w, oy = Math.floor(i / C) * h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((y * D) * im.W + x * D) * im.bpp, d = ((oy + y) * w * C + ox + x) * 3; o[d] = im.data[s]; o[d + 1] = im.data[s + 1]; o[d + 2] = im.data[s + 2] } })
encode(out, w * C, h * R, o)
