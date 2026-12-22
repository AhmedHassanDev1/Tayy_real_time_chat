// Only rules that catch silent bugs. A duplicate object key is overwritten without warning
// (it once turned block_user into unblock_user), so it fails the build.
export default [
  {
    files: ["**/*.js"],
    ignores: ["node_modules/**"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    rules: { "no-dupe-keys": "error", "no-dupe-class-members": "error", "no-dupe-else-if": "error", "no-duplicate-case": "error" }
  }
]
