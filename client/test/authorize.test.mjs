// Regression: the NextAuth credentials provider once accepted whatever identity the browser posted.
import { test } from "node:test"
import assert from "node:assert/strict"
import { registerHooks } from "node:module"

// next-auth is stubbed so only our authorize() runs.
const stubs = {
  "next-auth": "export default () => () => {}",
  "next-auth/providers/credentials": "export default options => options"
}
registerHooks({
  resolve: (specifier, context, next) => stubs[specifier]
    ? { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true }
    : next(specifier, context)
})

process.env.NEXT_PUBLIC_AUTH_URL = "http://backend.test/auth"
const { AuthOptions } = await import("../src/app/api/auth/[...nextauth]/route.js")
const { authorize } = AuthOptions.providers[0]
const forged = { _id: "someone-else", name: "Mallory", email: "mallory@example.test" }

test("posted identity is ignored: no backend session, no login", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 401 }))
  assert.equal(await authorize(forged, { headers: {} }), null)
})

test("identity comes from the backend session the cookie belongs to", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ _id: "u1", name: "Alice", email: "a@example.test", image: null }))
  const user = await authorize(forged, { headers: { cookie: "access-token=abc" } })
  assert.equal(user._id, "u1")
  assert.equal(fetch.mock.calls[0].arguments[0], "http://backend.test/auth/me")
  assert.equal(fetch.mock.calls[0].arguments[1].headers.cookie, "access-token=abc")
})
