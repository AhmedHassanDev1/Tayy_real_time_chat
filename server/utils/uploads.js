import fs from "node:fs"
import fsp from "node:fs/promises"
import { join } from "node:path"
import { randomUUID } from "node:crypto"
import { Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { v2 as cloudinary } from "cloudinary"
import { LOCAL_PATH_UPLOAD_FILES, CLOUD_NAME, CLOUD_API_KEY, CLOUD_API_SECRET } from "../exports.js"
import { AppError } from "./errors.js"
import { log } from "./log.js"

cloudinary.config({
  cloud_name: CLOUD_NAME,
  api_key: CLOUD_API_KEY,
  api_secret: CLOUD_API_SECRET,
  secure: true
})

export const MAX_FILES = 10
export const MAX_FILE_BYTES = 10 * 1024 * 1024

const IMAGE = { type: "image", resource_type: "image" }
const AUDIO = { type: "audio", resource_type: "video" }
const VIDEO = { type: "video", resource_type: "video" }
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const EBML = Buffer.from([0x1a, 0x45, 0xdf, 0xa3])

const at = (buf, offset, text) => buf.length >= offset + text.length && buf.toString("latin1", offset, offset + text.length) === text

// Magic bytes only. The filename and client mimetype are never trusted, except
// that a container (mp4/webm) claiming audio/* is kept as audio.
export function detectKind(buf, mimetype = "") {
  if (buf.length < 4) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return IMAGE
  if (buf.subarray(0, 8).equals(PNG)) return IMAGE
  if (at(buf, 0, "GIF87a") || at(buf, 0, "GIF89a")) return IMAGE
  if (at(buf, 0, "RIFF") && at(buf, 8, "WEBP")) return IMAGE
  if (at(buf, 0, "RIFF") && at(buf, 8, "WAVE")) return AUDIO
  if (at(buf, 0, "OggS")) return AUDIO
  if (at(buf, 0, "ID3") || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return AUDIO
  if (at(buf, 4, "ftyp") || buf.subarray(0, 4).equals(EBML)) return String(mimetype).startsWith("audio/") ? AUDIO : VIDEO
  return null
}

// Streams the file to a temp path, enforcing the size limit; returns the first bytes for sniffing.
async function saveTemp(src, path) {
  let size = 0
  let head = Buffer.alloc(0)
  const limit = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length
      if (size > MAX_FILE_BYTES) return cb(new AppError("BAD_USER_INPUT", "file exceeds 10 MB"))
      if (head.length < 16) head = Buffer.concat([head, chunk]).subarray(0, 16)
      cb(null, chunk)
    }
  })
  try {
    await pipeline(src, limit, fs.createWriteStream(path))
  } catch (err) {
    if (err instanceof AppError) throw err
    log("error", "upload read failed", { reason: err.message })
    throw new AppError("BAD_USER_INPUT", "could not read file")
  }
  if (src.truncated) throw new AppError("BAD_USER_INPUT", "file was truncated")
  if (size === 0) throw new AppError("BAD_USER_INPUT", "file is empty")
  return head
}

async function uploadOne(file) {
  // The temp name is a random UUID: the client filename never reaches the disk.
  const path = join(LOCAL_PATH_UPLOAD_FILES, randomUUID())
  try {
    const head = await saveTemp(file.createReadStream(), path)
    const kind = detectKind(head, file.mimetype)
    if (!kind) throw new AppError("BAD_USER_INPUT", "unsupported file type")
    let info
    try {
      info = await cloudinary.uploader.upload(path, { resource_type: kind.resource_type, folder: "messenger" })
    } catch (err) {
      log("error", "cloudinary upload failed", { reason: err.message })
      throw new AppError("BAD_USER_INPUT", "upload failed")
    }
    if (!info?.public_id) {
      log("error", "cloudinary upload returned no public_id")
      throw new AppError("BAD_USER_INPUT", "upload failed")
    }
    const { public_id, secure_url, width, height, format } = info
    return { public_id, url: secure_url, type: kind.type, width, height, format }
  } finally {
    await fsp.rm(path, { force: true }).catch(err => log("error", "temp file removal failed", { reason: err.message }))
  }
}

// Forwarded copies share one Cloudinary asset. The chat service registers a check so an asset is destroyed
// only once no message row references it (kept out of here so this module needs no database).
let isReferenced = async () => false
export const setAssetGuard = guard => { isReferenced = guard }

// Best-effort cleanup of uploaded assets; never throws. Call it after the rows are gone.
export async function destroyAssets(media) {
  for (const item of media ?? []) {
    if (!item?.public_id) continue
    try {
      if (await isReferenced(item.public_id)) continue
      // invalidate: otherwise the CDN keeps serving a deleted attachment from cache
      await cloudinary.uploader.destroy(item.public_id, { resource_type: item.type === "image" ? "image" : "video", invalidate: true })
    } catch (err) {
      log("error", "cloudinary destroy failed", { reason: err.message })
    }
  }
}

export async function uploadAll(files) {
  // Awaiting every entry consumes them all, so no rejected file promise goes unhandled.
  const list = await Promise.all(files)
  if (list.length > MAX_FILES) throw new AppError("BAD_USER_INPUT", `at most ${MAX_FILES} files per upload`)
  await fsp.mkdir(LOCAL_PATH_UPLOAD_FILES, { recursive: true })
  const done = []
  try {
    for (const file of list) done.push(await uploadOne(file))
    return done
  } catch (err) {
    await destroyAssets(done)
    throw err
  }
}
