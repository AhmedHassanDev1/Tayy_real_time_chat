import { randomUUID } from "node:crypto";
import { query } from "../models/index.js";
import { sign, verify } from "./jwt.js";
import { disconnectSession } from "./realtime.js";

export const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

// A JWT only identifies a session row; the row is the source of truth, so revoking it kills the token.
export async function createSession(userId) {
  const sid = randomUUID();
  const expiresAt = Date.now() + SESSION_MS;
  await query("DELETE FROM sessions WHERE user_id=$1 AND expires_at<now()", [userId]);
  await query("INSERT INTO sessions (id,user_id,expires_at) VALUES ($1,$2,$3)", [sid, userId, new Date(expiresAt)]);
  const token = sign({ _id: userId, sid }, SESSION_MS / 1000);
  return { token, sid, expiresAt };
}

export async function authenticate(token) {
  if (typeof token !== "string" || !token) return null;
  let payload;
  try {
    payload = verify(token);
  } catch {
    return null;
  }
  if (typeof payload?._id !== "string" || typeof payload.sid !== "string") return null;
  const { rows: [row] } = await query(
    "SELECT user_id, expires_at FROM sessions WHERE id=$1 AND user_id=$2 AND expires_at>now()",
    [payload.sid, payload._id]
  );
  if (!row) return null;
  return { user_id: row.user_id, sid: payload.sid, expiresAt: new Date(row.expires_at).getTime() };
}

export async function revokeSession(sid) {
  await query("DELETE FROM sessions WHERE id=$1", [sid]);
  disconnectSession(sid);
}

// Works for raw Node requests (socket.io handshake), so cookies are parsed by hand.
export function tokenFromRequest(req) {
  for (const part of (req.headers?.cookie ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== "access-token") continue;
    try {
      const value = decodeURIComponent(part.slice(eq + 1).trim());
      if (value) return value;
    } catch {
      // malformed cookie encoding: ignore this cookie and fall through to the header
    }
  }
  const header = req.headers?.["access-token"];
  return typeof header === "string" && header ? header : null;
}
