// One JSON object per line. Never pass passwords, tokens or message text.
export const log = (level, message, fields = {}) =>
  console[level === "error" ? "error" : "log"](JSON.stringify({ time: new Date().toISOString(), level, message, ...fields }))
