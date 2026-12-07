#!/usr/bin/env node
/**
 * Writes a release version into app.json (expo.version), package.json and package-lock.json.
 *
 * The version itself is decided by semantic-release (see .releaserc.json) in .github/workflows/eas.yml.
 * This script only applies it: before `eas build` (uncommitted; EAS uploads the working tree because
 * eas.json does not set `requireCommit`) and when syncing the released version back to develop.
 *
 * Never downgrades: if app.json is already at or ahead of the given version, nothing is written.
 *
 * Usage: node scripts/set-version.js 1.9.0
 */
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')

/** @param {string} version @returns {[number, number, number]} */
function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) throw new Error(`Invalid semver: "${version}"`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** @param {string} a @param {string} b @returns {number} */
function compareVersions(a, b) {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i]
  }
  return 0
}

/**
 * Returns updated copies of the manifests, or null when `version` is not ahead of app.json.
 * @param {{ app: any, pkg: any, lock?: any }} manifests
 * @param {string} version
 */
function applyVersion({ app, pkg, lock }, version) {
  if (compareVersions(version, app.expo.version) <= 0) return null
  const next = {
    app: { ...app, expo: { ...app.expo, version } },
    pkg: { ...pkg, version },
    lock: lock ? { ...lock, version } : undefined,
  }
  if (next.lock && next.lock.packages && next.lock.packages['']) {
    next.lock.packages = {
      ...next.lock.packages,
      '': { ...next.lock.packages[''], version },
    }
  }
  return next
}

/** @param {string} file */
function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'))
}

/** @param {string} file @param {unknown} data */
function writeJson(file, data) {
  fs.writeFileSync(path.join(ROOT, file), `${JSON.stringify(data, null, 2)}\n`)
}

/** @param {string[]} argv */
function main(argv) {
  const version = argv[0]
  if (!version) throw new Error('Usage: node scripts/set-version.js <version>')
  parseVersion(version)

  const hasLock = fs.existsSync(path.join(ROOT, 'package-lock.json'))
  const next = applyVersion(
    {
      app: readJson('app.json'),
      pkg: readJson('package.json'),
      lock: hasLock ? readJson('package-lock.json') : undefined,
    },
    version
  )
  if (!next) {
    process.stdout.write(`app.json already at ${version} or ahead; nothing to do\n`)
    return
  }
  writeJson('app.json', next.app)
  writeJson('package.json', next.pkg)
  if (next.lock) writeJson('package-lock.json', next.lock)
  process.stdout.write(`version set to ${version}\n`)
}

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`set-version: ${error instanceof Error ? error.message : error}\n`)
    process.exit(1)
  }
}

module.exports = { parseVersion, compareVersions, applyVersion }
