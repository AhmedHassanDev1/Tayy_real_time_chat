import JWT from "jsonwebtoken";

import { JWT_SECRET } from "../exports.js";

// Algorithm is pinned on both sides so a token cannot pick its own (e.g. "none").
export const sign = (payload, expiresInSeconds) =>
  JWT.sign(payload, JWT_SECRET, { algorithm: "HS256", expiresIn: expiresInSeconds });

export const verify = token => JWT.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
