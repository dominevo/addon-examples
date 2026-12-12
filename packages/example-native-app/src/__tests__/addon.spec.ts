import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddonContext, AddonDataPlane, AddonDataPlaneServeOptions } from '@dominevo/types'
import { AppDeclarationSchema } from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { buildApp } from '../app-source.js'
import { ExampleNativeAppAddon } from '../example-native-app.addon.js'
import { parseStatus } from '../items-contract.js'
import { PLUGIN_NATIVE_ASSET, PLUGIN_WEB_ASSET, readPluginVersion } from '../plugin-version.js'
import { buildStatus, statusHandler } from '../status-route.js'

const ManifestShape = z.object({
  version: z.string(),
  dominevo: z.object({ addons: z.array(z.object({ capabilities: z.array(z.object({ name: z.string() })) })) }),
})

function recordingDataPlane(served: AddonDataPlaneServeOptions[]): AddonDataPlane {
  return {
    serve: async (options) => {
      served.push(options)
      return { baseUrl: 'http://127.0.0.1:0', prefix: options.prefix, dispose: async () => {} }
    },
    proxy: async () => {
      throw new Error('this example serves its own route')
    },
  }
}

/** A package directory with (or without) the two built bundles. */
function packageDirWithBundles(built: boolean, native = 'native v1', web = 'web v1'): string {
  const dir = mkdtempSync(join(tmpdir(), 'native-app-pkg-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.2.3' }))
  if (built) {
    mkdirSync(join(dir, 'dist', 'rn-app'), { recursive: true })
    writeFileSync(join(dir, PLUGIN_NATIVE_ASSET), native)
    writeFileSync(join(dir, PLUGIN_WEB_ASSET), web)
  }
  return dir
}

describe('example-native-app addon', () => {
  it('registers app-source and serves its route behind the hub login', async () => {
    const served: AddonDataPlaneServeOptions[] = []
    const base = createFakeAddonContext({ id: 'example-native-app' }).ctx
    const ctx: AddonContext = { ...base, dataPlane: recordingDataPlane(served) }
    const result = await new ExampleNativeAppAddon().initialize(ctx)
    expect((result?.providers ?? []).map((entry) => entry.capability.name)).toEqual(['app-source'])
    expect(served.map((s) => [s.prefix, s.access])).toEqual([['backend', 'authenticated']])
  })

  it('declares the capability the manifest names', () => {
    const manifest = ManifestShape.parse(
      JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')),
    )
    expect(manifest.dominevo.addons[0]?.capabilities.map((c) => c.name)).toEqual(['app-source'])
  })
})

describe('app declaration', () => {
  it('is a valid rn-plugin entry for host API 4, pointing at the two built bundles', () => {
    const [app] = buildApp('1.2.3+abc')
    expect(AppDeclarationSchema.parse(app)).toMatchObject({
      id: 'example-native-app',
      entry: { kind: 'rn-plugin', native: PLUGIN_NATIVE_ASSET, web: PLUGIN_WEB_ASSET, hostApi: 4, version: '1.2.3+abc' },
    })
  })

  it('declares no app until the bundles are built', () => {
    expect(buildApp(null)).toEqual([])
    const dir = packageDirWithBundles(false)
    try {
      expect(readPluginVersion(dir)).toBeNull()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('changes the cache key when a bundle is rebuilt under the same package version', () => {
    const a = packageDirWithBundles(true, 'native v1')
    const b = packageDirWithBundles(true, 'native v2')
    try {
      const first = readPluginVersion(a)
      const second = readPluginVersion(b)
      expect(first).toMatch(/^1\.2\.3\+[0-9a-f]{12}$/)
      expect(second).not.toBe(first)
    } finally {
      rmSync(a, { recursive: true, force: true })
      rmSync(b, { recursive: true, force: true })
    }
  })
})

describe('status route', () => {
  const snapshot = { nodeId: 'hub', platform: 'linux', uptimeSeconds: 3725, rssBytes: 150 * 1024 * 1024, now: new Date('2026-12-12T10:00:00Z') }

  it('builds the rows the app lists, and the app parses what the route sends', () => {
    const payload = buildStatus(snapshot)
    expect(payload.items.map((i) => [i.id, i.value])).toEqual([
      ['node', 'hub'],
      ['platform', 'linux'],
      ['uptime', '62 min'],
      ['memory', '150 MB'],
    ])
    expect(parseStatus(JSON.parse(JSON.stringify(payload)))).toEqual(payload)
  })

  it('refuses a body that is not the payload instead of listing half of it', () => {
    expect(parseStatus({ items: [{ id: 'a', title: 'A' }], generatedAt: 'x' })).toBeNull()
    expect(parseStatus('<html>')).toBeNull()
    expect(parseStatus({ items: [], generatedAt: 5 })).toBeNull()
  })

  async function call(method: string, path: string): Promise<{ status: number; body: string }> {
    const server = createServer(statusHandler('hub', () => snapshot.now))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (address === null || typeof address === 'string') throw new Error('no port')
      const response = await fetch(`http://127.0.0.1:${address.port}${path}`, { method })
      return { status: response.status, body: await response.text() }
    } finally {
      server.close()
    }
  }

  it('answers the rows on a real listener and refuses anything else with 404', async () => {
    const ok = await call('GET', '/items')
    expect(ok.status).toBe(200)
    expect(parseStatus(JSON.parse(ok.body))?.items[0]).toMatchObject({ id: 'node', value: 'hub' })
    expect((await call('GET', '/other')).status).toBe(404)
    expect((await call('POST', '/items')).status).toBe(404)
  })
})
