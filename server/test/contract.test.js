import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import { buildSchema, parse, validate } from "graphql"
import typeDefs from "../schema/index.js"

// The documents the frontend really sends must stay valid against the server schema.
const schema = buildSchema(typeDefs)
for (const file of ["queries.js", "mutations.js"]) {
  const source = fs.readFileSync(new URL(`../../client/src/graphql/${file}`, import.meta.url), "utf8")
  // plain `const NAME = \`...\`` fragments are spliced into documents that interpolate them
  const parts = Object.fromEntries([...source.matchAll(/const (\w+) = ("[^"]*"|`[^`$]*`)/g)].map(m => [m[1], m[2].slice(1, -1)]))
  const documents = [...source.matchAll(/gql`([^`]*)`/g)].map(m => m[1].replace(/\$\{(\w+)\}/g, (_, name) => parts[name] ?? `UNRESOLVED_${name}`))
  test(`client ${file} is valid against the schema`, () => {
    assert.ok(documents.length)
    for (const document of documents) assert.deepEqual(validate(schema, parse(document)).map(e => e.message), [])
  })
}
