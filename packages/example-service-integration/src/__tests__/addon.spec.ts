import { makeInMemoryRecords, REDACTED_SECRET } from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { ExampleServiceIntegrationAddon } from '../addon.js'
import { FAKE_WEBHOOK_HOST } from '../fake-webhook.js'
import { nextWebhookId, webhookKind } from '../instances.js'

const SECRET = 'service-secret-token'
const URL = `${FAKE_WEBHOOK_HOST}logs`

interface LogWrite {
  write(entry: {
    timestamp: Date
    level: 'debug' | 'info' | 'warn' | 'error'
    scope: string[]
    message: string
  }): Promise<void>
}

interface Instances {
  createInstance(input: { name: string }): Promise<{ id: string }>
  updateInstance(input: { id: string; values: Record<string, unknown> }): Promise<{ ok: true }>
  setInstanceEnabled(input: { id: string; enabled: boolean }): Promise<{ ok: true }>
  deleteInstance(input: { id: string }): Promise<{ ok: true }>
  testInstance(input: {
    id: string | null
    values: Record<string, unknown>
  }): Promise<{ success: boolean; status?: string }>
  listInstances(): Promise<readonly { id: string; status?: { state: string } }[]>
}

function isLogWrite(value: object): value is LogWrite {
  return 'write' in value && typeof value.write === 'function'
}

function isInstances(value: object): value is Instances {
  return 'createInstance' in value && typeof value.createInstance === 'function'
}

async function start() {
  const mem = makeInMemoryRecords('example-service-integration')
  const harness = createFakeAddonContext({
    id: 'example-service-integration',
    records: mem.records,
  })
  const addon = new ExampleServiceIntegrationAddon()
  const result = await addon.initialize(harness.ctx)
  const providers = result?.providers ?? []
  const sink = providers.find((entry) => entry.capability.name === 'log-destination')?.provider
  const instances = providers.find(
    (entry) => entry.capability.name === 'integration-instances',
  )?.provider
  if (sink === undefined || !isLogWrite(sink)) throw new Error('expected a log destination')
  if (instances === undefined || !isInstances(instances)) throw new Error('expected instances')
  return { mem, harness, addon, sink, instances }
}

function line(level: 'debug' | 'info', message: string) {
  return { timestamp: new Date(), level, scope: ['spec'], message }
}

describe('webhook instance record', () => {
  it('declares the token a secret by type', () => {
    expect(webhookKind.declaration.secretPaths).toContain('token')
  })

  it('mints the first free id', () => {
    expect(nextWebhookId(new Set(['wh_001', 'wh_003']))).toBe('wh_002')
  })
})

describe('ExampleServiceIntegrationAddon', () => {
  it('mints ids, keeps the token off the row and out of the log, and tests with the stored token', async () => {
    const { mem, harness, instances } = await start()
    const first = await instances.createInstance({ name: 'Ops' })
    const second = await instances.createInstance({ name: 'Audit' })
    expect([first.id, second.id]).toEqual(['wh_001', 'wh_002'])
    await instances.updateInstance({ id: first.id, values: { url: URL, token: SECRET } })

    const stored = JSON.stringify([...(mem.tables.get('webhooks') ?? new Map()).values()])
    expect(stored).not.toContain(SECRET)

    // The form sends the redaction token for an untouched secret: the stored one is used.
    const kept = await instances.testInstance({
      id: first.id,
      values: { url: URL, token: REDACTED_SECRET },
    })
    expect(kept).toMatchObject({ success: true, status: 'validated' })
    const bad = await instances.testInstance({ id: null, values: { url: URL, token: 'short' } })
    expect(bad).toMatchObject({ success: false, status: 'rejected' })
    expect(JSON.stringify(harness.lines)).not.toContain(SECRET)
  })

  it('applies an edit on the next line, without a respawn', async () => {
    const { addon, sink, instances } = await start()
    const { id } = await instances.createInstance({ name: 'Ops' })
    await instances.updateInstance({ id, values: { url: URL, token: SECRET } })

    await sink.write(line('info', 'first'))
    await sink.write(line('debug', 'below the default minimum level'))
    expect(addon.remote.deliveries.map((d) => d.body)).toEqual([
      JSON.stringify({ level: 'info', message: 'first' }),
    ])

    await instances.setInstanceEnabled({ id, enabled: false })
    await sink.write(line('info', 'while off'))
    await instances.setInstanceEnabled({ id, enabled: true })
    await sink.write(line('info', 'back on'))
    expect(addon.remote.deliveries).toHaveLength(2)

    await instances.deleteInstance({ id })
    await sink.write(line('info', 'after delete'))
    expect(addon.remote.deliveries).toHaveLength(2)
  })

  it('reports a refused delivery as the instance health', async () => {
    const { harness, sink, instances } = await start()
    const { id } = await instances.createInstance({ name: 'Ops' })
    await instances.updateInstance({ id, values: { url: URL, token: 'short' } })
    await sink.write(line('info', 'refused'))
    const [view] = await instances.listInstances()
    expect(view?.status?.state).toBe('error')
    expect(JSON.stringify(harness.lines)).toContain('bad-token')
    expect(JSON.stringify(harness.lines)).not.toContain('"short"')
  })
})
