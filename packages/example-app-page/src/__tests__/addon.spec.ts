import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddonContext, AddonDataPlane, AddonDataPlaneServeOptions } from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { ExampleAppPageAddon, PAGES } from '../example-app-page.addon.js'
import { infoHandler } from '../info-route.js'

const ManifestShape = z.object({
  dominevo: z.object({ addons: z.array(z.object({ pages: z.array(z.unknown()) })) }),
})

/** A data plane that records what the addon registers, with no listener. */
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

describe('example-app-page addon', () => {
  it('registers the page and the app, and serves the info route behind the hub login', async () => {
    const served: AddonDataPlaneServeOptions[] = []
    const base = createFakeAddonContext({ id: 'example-app-page' }).ctx
    const ctx: AddonContext = { ...base, dataPlane: recordingDataPlane(served) }
    const result = await new ExampleAppPageAddon().initialize(ctx)
    const names = (result?.providers ?? []).map((entry) => entry.capability.name)
    expect(names).toEqual(['addon-pages-source', 'app-source'])
    expect(served.map((s) => [s.prefix, s.access])).toEqual([['backend', 'authenticated']])
  })

  it('declares the same page in the code and in the manifest', () => {
    const raw: unknown = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    )
    const manifest = ManifestShape.parse(raw)
    expect(manifest.dominevo.addons[0]?.pages).toEqual(PAGES)
  })
})

describe('info route', () => {
  /** The handler on a real loopback listener: the same Node req/res the hub proxies to. */
  async function call(method: string, path: string): Promise<{ status: number; body: string }> {
    const server = createServer(infoHandler('hub'))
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

  it('answers the node id and a timestamp', async () => {
    const out = await call('GET', '/info')
    expect(out.status).toBe(200)
    expect(JSON.parse(out.body)).toMatchObject({ nodeId: 'hub' })
  })

  it('refuses anything else with 404', async () => {
    expect((await call('GET', '/other')).status).toBe(404)
    expect((await call('POST', '/info')).status).toBe(404)
  })
})
