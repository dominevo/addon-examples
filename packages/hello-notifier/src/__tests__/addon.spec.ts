import { EventCategory, makeInMemoryRecords } from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { HelloNotifierAddon } from '../addon.js'
import { HELLO_DESTINATION_FORM, helloDestinationKind } from '../instances.js'

const SECRET = 'super-secret-value'
const ADDON_ID = 'hello-notifier'

interface LogWrite {
  write(entry: {
    timestamp: Date
    level: 'info'
    scope: string[]
    message: string
    tags?: Record<string, string>
  }): Promise<void>
}

interface Instances {
  createInstance(input: { id?: string; name: string }): Promise<{ id: string }>
  updateInstance(input: {
    id: string
    values: Record<string, unknown>
  }): Promise<{ ok: true }>
}

function isLogWrite(value: object): value is LogWrite {
  return 'write' in value && typeof value.write === 'function'
}

function isInstances(value: object): value is Instances {
  return 'createInstance' in value && typeof value.createInstance === 'function'
}

async function start() {
  const mem = makeInMemoryRecords(ADDON_ID)
  const harness = createFakeAddonContext({ id: ADDON_ID, records: mem.records })
  const result = await new HelloNotifierAddon().initialize(harness.ctx)
  const providers = result?.providers ?? []
  const sink = providers.find((entry) => entry.capability.name === 'log-destination')?.provider
  const instances = providers.find(
    (entry) => entry.capability.name === 'integration-instances',
  )?.provider
  if (sink === undefined || !isLogWrite(sink)) throw new Error('expected a log destination')
  if (instances === undefined || !isInstances(instances)) {
    throw new Error('expected an integration-instances provider')
  }
  return { mem, harness, sink, instances }
}

describe('hello-notifier destination record', () => {
  it('declares the token a secret by type, and the form shows it as a password field', () => {
    expect(helloDestinationKind.declaration.secretPaths).toContain('token')
    const field = HELLO_DESTINATION_FORM.sections
      .flatMap((section) => section.fields)
      .find((item) => item.key === 'token')
    if (field === undefined || field.type !== 'password') {
      throw new Error('token field must be type password')
    }
    expect(field.storage).toBeUndefined()
  })
})

describe('HelloNotifierAddon', () => {
  it('emits provider.started, keeps the token off the row and out of the log', async () => {
    const { mem, harness, sink, instances } = await start()
    const { id } = await instances.createInstance({ name: 'Office' })
    await instances.updateInstance({
      id,
      values: { endpoint: 'https://example.invalid/hook', token: SECRET },
    })
    await sink.write({
      timestamp: new Date(),
      level: 'info',
      scope: ['example'],
      message: 'ping',
      tags: { deviceId: '7' },
    })

    expect(harness.events.some((event) => event.category === EventCategory.ProviderStarted)).toBe(
      true,
    )
    expect(JSON.stringify([...(mem.tables.get('destinations') ?? new Map()).values()])).not.toContain(
      SECRET,
    )
    const dumped = JSON.stringify(harness.lines)
    expect(dumped).not.toContain(SECRET)
    expect(dumped).toContain('ping')
    expect(dumped).toContain('"deviceId":7')
    expect(dumped).toContain(id)
  })

  it('says so when no destination is enabled instead of dropping the line silently', async () => {
    const { harness, sink } = await start()
    await sink.write({ timestamp: new Date(), level: 'info', scope: [], message: 'lonely' })
    expect(JSON.stringify(harness.lines)).toContain('no destination is enabled')
  })
})
