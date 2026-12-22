import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import * as h from "./helpers.js"

before(h.start)
after(h.stop)

// Regression: a scripted edit once made block_user call unblockUser.
test("block_user blocks and unblock_user unblocks", async () => {
  const a = await h.createUser("Alice"), b = await h.createUser("Bob")
  const blocked = async () => (await h.gql(a, "{ blocked_users { _id } }")).data.blocked_users.map(u => u._id)
  assert.equal((await h.gql(a, "mutation($u:ID!){ block_user(user_id:$u) }", { u: b._id })).data.block_user, "blocked")
  assert.deepEqual(await blocked(), [b._id])
  assert.equal((await h.gql(a, "mutation($u:ID!){ unblock_user(user_id:$u) }", { u: b._id })).data.unblock_user, "unblocked")
  assert.deepEqual(await blocked(), [])
})
