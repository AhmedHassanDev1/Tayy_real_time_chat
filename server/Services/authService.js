import { randomBytes } from "node:crypto";
import { compare, hash } from "bcrypt";
import { query } from "../models/index.js";
import { IS_PROD, COOKIE_DOMAIN } from "../exports.js";
import { AppError } from "../utils/errors.js";
import { log } from "../utils/log.js";
import { rateLimit } from "../utils/rateLimit.js";
import { SESSION_MS, createSession, authenticate, revokeSession, tokenFromRequest } from "../utils/session.js";

const BCRYPT_COST = 12;
const MINUTE = 60 * 1000;
const RATE_MSG = "too many attempts, try again later";
const INVALID_LOGIN = "invalid email or password";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Compared against when the email is unknown so both paths spend one bcrypt cost.
let dummyHash;
const getDummyHash = () => (dummyHash ??= hash(randomBytes(16).toString("hex"), BCRYPT_COST));

const bad = message => new AppError("BAD_USER_INPUT", message);

const readName = v => {
  const name = typeof v === "string" ? v.trim() : "";
  if (name.length < 1 || name.length > 50) throw bad("name must be 1 to 50 characters");
  return name;
};
const readEmail = v => {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL_RE.test(email)) throw bad("email is not valid");
  return email;
};
const readPassword = v => {
  const password = typeof v === "string" ? v.trim() : "";
  const bytes = Buffer.byteLength(password, "utf8");
  if (bytes < 8 || bytes > 72) throw bad("password must be 8 to 72 bytes");
  return password;
};

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: IS_PROD,
  path: "/",
  maxAge: SESSION_MS,
  ...(COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : {}),
});

// clearCookie must not carry maxAge: Max-Age would override the expiry and the cookie would survive.
const clearOptions = () => {
  const { maxAge, ...options } = cookieOptions();
  return options;
};

const currentSession = req => authenticate(tokenFromRequest(req));

export async function Signup(req, res) {
  const body = req.body ?? {};
  const name = readName(body.name);
  const email = readEmail(body.email);
  const password = readPassword(body.password);

  if (!(await rateLimit(`signup:${req.ip}`, 20, 60 * MINUTE))) throw new AppError("RATE_LIMITED", RATE_MSG);

  const hashed = await hash(password, BCRYPT_COST);
  let user;
  try {
    ({ rows: [user] } = await query(
      "INSERT INTO users (name,password,email) VALUES ($1,$2,$3) RETURNING image",
      [name, hashed, email]
    ));
  } catch (err) {
    // unique index on lower(email) raises 23505 for a duplicate
    if (err.code === "23505") throw bad("email is already exist");
    throw err;
  }
  res.status(200).json({ name, email, image: user.image });
}

export async function Login(req, res) {
  const body = req.body ?? {};
  const email = readEmail(body.email);
  const password = readPassword(body.password);

  const allowed = (await rateLimit(`login:${req.ip}:${email}`, 10, 15 * MINUTE))
    && (await rateLimit(`login-ip:${req.ip}`, 50, 15 * MINUTE));
  if (!allowed) throw new AppError("RATE_LIMITED", RATE_MSG);

  const { rows: [user] } = await query(
    "SELECT _id,name,email,image,password FROM users WHERE lower(email)=$1",
    [email]
  );
  const matches = await compare(password, user?.password || (await getDummyHash()));
  if (!user || !user.password || !matches) throw new AppError("UNAUTHENTICATED", INVALID_LOGIN);

  // Fresh session on every login (no fixation); drop the one this request already carried.
  const previous = await currentSession(req);
  if (previous) await revokeSession(previous.sid);

  const { token } = await createSession(user._id);
  res.cookie("access-token", token, cookieOptions());
  res.json({ _id: user._id, name: user.name, email: user.email, image: user.image ?? null });
}

export async function LogOut(req, res) {
  const session = await currentSession(req);
  if (session) await revokeSession(session.sid);
  res.clearCookie("access-token", clearOptions());
  res.json({ message: "logged out" });
}

export async function Me(req, res) {
  const session = await currentSession(req);
  if (!session) throw new AppError("UNAUTHENTICATED", "authentication required");
  const { rows: [user] } = await query("SELECT _id,name,email,image FROM users WHERE _id=$1", [session.user_id]);
  if (!user) throw new AppError("UNAUTHENTICATED", "authentication required");
  res.json({ _id: user._id, name: user.name, email: user.email, image: user.image ?? null });
}
