import { applyVersion, compareVersions, parseVersion } from '../set-version'

const manifests = () => ({
  app: { expo: { name: 'jugaMUS', version: '1.8.4' } },
  pkg: { name: 'jugamus', version: '1.8.4' },
  lock: {
    name: 'jugamus',
    version: '1.8.4',
    packages: { '': { name: 'jugamus', version: '1.8.4' }, 'node_modules/x': { version: '1.0.0' } },
  },
})

describe('set-version', () => {
  it('parses plain semver and rejects anything else', () => {
    expect(parseVersion('1.8.4')).toEqual([1, 8, 4])
    expect(() => parseVersion('v1.8.4')).toThrow('Invalid semver')
    expect(() => parseVersion('1.8.4-beta.1')).toThrow('Invalid semver')
  })

  it('compares numerically, not lexically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0)
    expect(compareVersions('1.8.4', '1.8.4')).toBe(0)
    expect(compareVersions('1.8.4', '2.0.0')).toBeLessThan(0)
  })

  it('writes the version into app.json, package.json and the lockfile root', () => {
    const next = applyVersion(manifests(), '1.9.0')
    expect(next?.app.expo).toEqual({ name: 'jugaMUS', version: '1.9.0' })
    expect(next?.pkg.version).toBe('1.9.0')
    expect(next?.lock.version).toBe('1.9.0')
    expect(next?.lock.packages['']).toEqual({ name: 'jugamus', version: '1.9.0' })
    expect(next?.lock.packages['node_modules/x']).toEqual({ version: '1.0.0' })
  })

  it('does not mutate the input', () => {
    const input = manifests()
    applyVersion(input, '1.9.0')
    expect(input).toEqual(manifests())
  })

  it('never downgrades or rewrites the same version', () => {
    expect(applyVersion(manifests(), '1.8.4')).toBeNull()
    expect(applyVersion(manifests(), '1.8.3')).toBeNull()
  })

  it('works without a lockfile', () => {
    const { app, pkg } = manifests()
    expect(applyVersion({ app, pkg }, '1.8.5')?.lock).toBeUndefined()
  })
})
