import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Readable } from "node:stream"
import { v2 as cloudinary } from "cloudinary"

// Must be set before exports.js is loaded, so uploads go to a private temp dir.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uploads-test-"))
process.env.LOCAL_PATH_UPLOAD_FILES = tmpDir + path.sep
const { uploadAll, detectKind, destroyAssets, MAX_FILES, MAX_FILE_BYTES } = await import("../utils/uploads.js")

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)])
const fakeFile = (buf, filename = "a.png", mimetype = "image/png") =>
  Promise.resolve({ filename, mimetype, createReadStream: () => Readable.from([buf]) })
const isAppError = (code) => (err) => err?.extensions?.code === code

let uploadCalls, destroyCalls
const okUpload = async (p, opts) => {
  uploadCalls.push({ p, opts })
  return { public_id: `messenger/${uploadCalls.length}`, secure_url: `https://res.example/${uploadCalls.length}`, width: 1, height: 1, format: "png", resource_type: opts.resource_type }
}
beforeEach(() => {
  uploadCalls = []
  destroyCalls = []
  cloudinary.uploader.upload = okUpload
  cloudinary.uploader.destroy = async (id, opts) => { destroyCalls.push({ id, opts }) }
  for (const f of fs.readdirSync(tmpDir)) fs.rmSync(path.join(tmpDir, f), { force: true })
})

test("detectKind recognises magic bytes only", () => {
  const b = (...bytes) => Buffer.from([...bytes, ...Buffer.alloc(12)])
  assert.equal(detectKind(PNG).type, "image")
  assert.equal(detectKind(b(0xff, 0xd8, 0xff, 0xe0)).type, "image")
  assert.equal(detectKind(Buffer.from("GIF89a" + "\0".repeat(10))).type, "image")
  assert.equal(detectKind(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")).type, "image")
  assert.deepEqual(detectKind(Buffer.from("\0\0\0\x18ftypmp42")), { type: "video", resource_type: "video" })
  assert.equal(detectKind(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])).type, "video")
  assert.equal(detectKind(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]), "audio/webm").type, "audio")
  assert.equal(detectKind(Buffer.from("OggS\0\0\0\0")).resource_type, "video")
  assert.equal(detectKind(Buffer.from("RIFF\0\0\0\0WAVEfmt ")).type, "audio")
  assert.equal(detectKind(Buffer.from("ID3\x03\0\0\0\0\0\0")).type, "audio")
  assert.equal(detectKind(b(0xff, 0xfb, 0x90, 0x00)).type, "audio")
  assert.equal(detectKind(Buffer.from("<svg xmlns=")), null)
  assert.equal(detectKind(Buffer.from("<html><script>")), null)
  assert.equal(detectKind(Buffer.from("%PDF-1.4 ")), null)
  assert.equal(detectKind(Buffer.from("ab")), null)
})

test("accepts a valid png and uploads it to the messenger folder", async () => {
  const out = await uploadAll([fakeFile(PNG)])
  assert.equal(out.length, 1)
  assert.equal(out[0].type, "image")
  assert.equal(out[0].url, "https://res.example/1")
  assert.equal(out[0].public_id, "messenger/1")
  assert.equal(uploadCalls[0].opts.resource_type, "image")
  assert.equal(uploadCalls[0].opts.folder, "messenger")
})

test("rejects html sent with an image mimetype", async () => {
  await assert.rejects(uploadAll([fakeFile(Buffer.from("<html><script>x</script></html>"))]), isAppError("BAD_USER_INPUT"))
  assert.equal(uploadCalls.length, 0)
})

test("rejects a file over the size limit", async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(MAX_FILE_BYTES)])
  await assert.rejects(uploadAll([fakeFile(big)]), isAppError("BAD_USER_INPUT"))
  assert.equal(uploadCalls.length, 0)
  assert.equal(fs.readdirSync(tmpDir).length, 0)
})

test("rejects an empty file", async () => {
  await assert.rejects(uploadAll([fakeFile(Buffer.alloc(0))]), isAppError("BAD_USER_INPUT"))
})

test("rejects more than MAX_FILES", async () => {
  const many = Array.from({ length: MAX_FILES + 1 }, () => fakeFile(PNG))
  await assert.rejects(uploadAll(many), isAppError("BAD_USER_INPUT"))
  assert.equal(uploadCalls.length, 0)
})

test("client filename never reaches the disk", async () => {
  const out = await uploadAll([fakeFile(PNG, "../../x.png")])
  assert.equal(out.length, 1)
  assert.equal(path.dirname(uploadCalls[0].p), tmpDir)
  assert.ok(!path.basename(uploadCalls[0].p).includes("x.png"))
  assert.equal(fs.existsSync(path.resolve(tmpDir, "../../x.png")), false)
})

test("temp files are removed after success", async () => {
  await uploadAll([fakeFile(PNG), fakeFile(PNG)])
  assert.equal(uploadCalls.length, 2)
  assert.equal(fs.readdirSync(tmpDir).length, 0)
})

test("a second invalid file destroys the first uploaded asset", async () => {
  await assert.rejects(
    uploadAll([fakeFile(PNG), fakeFile(Buffer.from("<html></html>"))]),
    isAppError("BAD_USER_INPUT")
  )
  assert.equal(uploadCalls.length, 1)
  assert.equal(destroyCalls.length, 1)
  assert.equal(destroyCalls[0].id, "messenger/1")
  // invalidate keeps a deleted attachment from being served out of the CDN cache
  assert.deepEqual(destroyCalls[0].opts, { resource_type: "image", invalidate: true })
  assert.equal(fs.readdirSync(tmpDir).length, 0)
})

test("cloudinary failure rejects with a generic message and leaves no temp file", async () => {
  cloudinary.uploader.upload = async () => { throw new Error("boom") }
  await assert.rejects(uploadAll([fakeFile(PNG)]), (err) => isAppError("BAD_USER_INPUT")(err) && err.message === "upload failed")
  assert.equal(fs.readdirSync(tmpDir).length, 0)
})

test("destroyAssets never throws", async () => {
  cloudinary.uploader.destroy = async () => { throw new Error("down") }
  await destroyAssets([{ public_id: "messenger/9", type: "video" }, null, {}])
  assert.ok(true)
})
