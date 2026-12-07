#!/usr/bin/env node
/**
 * CI wrapper around `npm audit --audit-level=high`.
 *
 * Expo SDK 54 toolchain advisories (build-time DoS only) whose fixes break the
 * current Metro / Expo CLI pin and cannot land without an SDK upgrade:
 *
 * - `image-size` (via Metro): fix 2.0.3+ breaks `metro@0.83.3` (string path vs
 *   ArrayBuffer/TypedArray API). Needs Metro 0.87+.
 * - `minimatch` (eslint/jest/Expo): fix 11.0.1+ breaks minimatch@3 CJS default
 *   export consumers (`test-exclude`).
 * - `glob` (Expo CLI/config): fix 14.0.2+ while Expo 54 pins `glob@13.x`.
 * - `tar` (only via `@expo/cli`, overridden to the last 7.x): the advisories below
 *   are fixed only in tar 8.x (Node >=22, ESM-first), while Expo CLI 54 depends on
 *   tar 7. Expo CLI only extracts npm-registry template tarballs at build time and
 *   tries the system `tar` binary first. Remove these entries on the next SDK upgrade.
 *
 * Allowlist is per GHSA id (not per package): a new advisory on the same
 * package still fails the job. Any other high/critical advisory also fails.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ALLOWED_GHSA = new Set([
  'GHSA-w3rx-r6r6-pgpr', // image-size ICNS infinite loop
  'GHSA-5p2g-fcmc-qvqq', // image-size JXL/HEIF infinite loop
  'GHSA-g3hv-75wg-m249', // minimatch globparts amplification
  'GHSA-3g3m-2fjr-6pw4', // glob AbortSignal cancellation bypass
  // tar 7.x (fixed only in 8.x) — symlink/linkpath containment
  'GHSA-3wwj-8j6r-q339',
  'GHSA-4pf9-5fpx-xmr6',
  'GHSA-6wwr-g865-f46r',
  'GHSA-gvrf-jx37-rjv5',
  'GHSA-hqgx-p3r3-2cfg',
  'GHSA-jmj2-9c5q-vw73',
  'GHSA-mhqm-9wj8-w7r4',
  // tar 7.x — PAX/ustar header parsing differentials
  'GHSA-ffhw-4r4q-5cwv',
  'GHSA-mpg7-vg3p-wc3m',
  'GHSA-p96f-8xj2-g85p',
  'GHSA-qv2w-fc3h-pm27',
  'GHSA-rgjp-p5j7-w36x',
  'GHSA-wpwg-r92p-fjjh',
  // tar 7.x — memory/CPU exhaustion, deadlocks and crashes (DoS)
  'GHSA-25mm-r35j-6hgm',
  'GHSA-343g-5v7x-x325',
  'GHSA-5qxq-cgm8-6j7r',
  'GHSA-72fp-85cc-g945',
  'GHSA-7c32-79xj-j3jp',
  'GHSA-9239-v992-p74f',
  'GHSA-98v3-7xjr-fg83',
  'GHSA-9hmx-4f52-v64x',
  'GHSA-xm6h-2993-3ch9',
])

const ALLOWED_PACKAGES = new Set(['image-size', 'minimatch', 'glob', 'tar'])

/**
 * Check if an advisory hit is blocking (not allowlisted).
 * Only the GHSA ids above on their Expo-toolchain packages are skipped.
 * @param {Object} hit - Advisory hit object with package, ghsa, etc.
 * @returns {boolean} - true if the hit should block the build
 */
export function isBlocking(hit) {
  if (!hit.ghsa || !ALLOWED_GHSA.has(hit.ghsa)) return true
  return !ALLOWED_PACKAGES.has(hit.package)
}

function main() {
  const result = spawnSync('npm', ['audit', '--json', '--audit-level=high'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    shell: process.platform === 'win32',
  })

  const stdout = result.stdout || ''
  let report
  try {
    report = JSON.parse(stdout)
  } catch {
    console.error('npm audit did not return JSON')
    console.error(stdout || result.stderr)
    process.exit(1)
  }

  if (result.status === 0) {
    console.log('npm audit: no high/critical vulnerabilities')
    process.exit(0)
  }

  const advisoryHits = []
  for (const [name, vuln] of Object.entries(report.vulnerabilities || {})) {
    if (!['high', 'critical'].includes(vuln.severity)) continue
    for (const via of vuln.via || []) {
      if (typeof via !== 'object' || !via) continue
      const match = String(via.url || '').match(/GHSA-[\w-]+/)
      const ghsa = match ? match[0] : null
      advisoryHits.push({
        package: name,
        severity: vuln.severity,
        ghsa,
        title: via.title || via.name || 'unknown',
        url: via.url || null,
      })
    }
  }

  const blocking = advisoryHits.filter(isBlocking)

  if (blocking.length === 0) {
    const allowed = [...new Set(advisoryHits.map((h) => h.ghsa).filter(Boolean))]
    console.log(
      `npm audit: only allowlisted build-toolchain advisories remain (${allowed.join(', ')}; no upstream patch on Expo SDK 54).`,
    )
    process.exit(0)
  }

  console.error('npm audit: blocking high/critical advisories:')
  for (const hit of blocking) {
    console.error(`- ${hit.severity} ${hit.package}: ${hit.title}${hit.ghsa ? ` (${hit.ghsa})` : ''}`)
  }
  process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main()
}
