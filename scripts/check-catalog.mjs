// Compare the devDependency versions with the shared catalog of
// @pebois/pnpm-plugin-tools. Fails on drift for packages present in both.
// Usage: node scripts/check-catalog.mjs [path/to/catalog.mjs]
// Without an argument, the published package is fetched with `npm pack`.
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const PACKAGE = "@pebois/pnpm-plugin-tools@0.1.0"

/** Download and unpack the published package, return its catalog module path. */
function fetchCatalogPath() {
	const dir = mkdtempSync(join(tmpdir(), "catalog-"))
	const [{ filename }] = JSON.parse(
		execFileSync("npm", ["pack", PACKAGE, "--json", "--pack-destination", dir], {
			encoding: "utf8",
		}),
	)
	execFileSync("tar", ["-xzf", join(dir, filename), "-C", dir])
	return join(dir, "package", "catalog.mjs")
}

const catalogPath = process.argv[2] ? resolve(process.argv[2]) : fetchCatalogPath()
const { catalog } = await import(pathToFileURL(catalogPath).href)
const pkg = JSON.parse(readFileSync("package.json", "utf8"))

const drift = []
for (const [name, spec] of Object.entries(pkg.devDependencies ?? {})) {
	if (!(name in catalog)) continue
	if (spec !== catalog[name]) drift.push(`${name}: package.json has "${spec}", catalog has "${catalog[name]}"`)
}

if (drift.length > 0) {
	console.error("devDependencies drift from the shared catalog:\n" + drift.join("\n"))
	process.exit(1)
}
console.log("devDependencies match the shared catalog.")
