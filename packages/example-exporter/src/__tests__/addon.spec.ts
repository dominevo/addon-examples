import { makeInMemoryRecords } from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { ExampleDeviceExportAddon } from '../addon.js'
import { buildTargetForm, nextTargetId } from '../instances.js'

interface Instances {
  createInstance(input: { name: string }): Promise<{ id: string }>
  updateInstance(input: { id: string; values: Record<string, unknown> }): Promise<{ ok: true }>
  deleteInstance(input: { id: string }): Promise<{ ok: true }>
}

interface Exporter {
  getStatus(input: {
    instanceId?: string
  }): Promise<{ linkState: string; exposedDeviceCount: number }>
  listExposedDevices(input: { instanceId?: string }): Promise<readonly { deviceId: string }[]>
  exposeDevice(input: { instanceId: string; deviceId: string }): Promise<void>
  unexposeDevice(input: { instanceId: string; deviceId: string }): Promise<void>
}

function isInstances(value: object): value is Instances {
  return 'createInstance' in value && typeof value.createInstance === 'function'
}

function isExporter(value: object): value is Exporter {
  return 'exposeDevice' in value && typeof value.exposeDevice === 'function'
}

async function start() {
  const mem = makeInMemoryRecords('example-device-export')
  const harness = createFakeAddonContext({ id: 'example-device-export', records: mem.records })
  const addon = new ExampleDeviceExportAddon()
  const result = await addon.initialize(harness.ctx)
  const providers = result?.providers ?? []
  const exporter = providers.find((entry) => entry.capability.name === 'device-export')?.provider
  const instances = providers.find(
    (entry) => entry.capability.name === 'integration-instances',
  )?.provider
  const pushNow = result?.actionHandlers?.pushNow
  if (exporter === undefined || !isExporter(exporter)) throw new Error('expected an exporter')
  if (instances === undefined || !isInstances(instances)) throw new Error('expected instances')
  if (pushNow === undefined) throw new Error('expected the pushNow handler')
  return { mem, harness, addon, exporter, instances, pushNow }
}

describe('target form', () => {
  it('offers the action button only for a saved target, aimed at that instance', () => {
    const fields = (id: string | null) =>
      buildTargetForm(id).sections.flatMap((section) => section.fields)
    expect(fields(null).some((field) => field.type === 'addon-action-button')).toBe(false)
    const button = fields('exp_007').find((field) => field.type === 'addon-action-button')
    expect(button).toMatchObject({
      action: 'pushNow',
      addonId: 'example-device-export',
      paramsStatic: { instanceId: 'exp_007' },
    })
  })

  it('mints the first free id', () => {
    expect(nextTargetId(new Set(['exp_001', 'exp_003']))).toBe('exp_002')
  })
})

describe('ExampleDeviceExportAddon', () => {
  it('keeps the exposure of each target apart', async () => {
    const { exporter, instances } = await start()
    const a = await instances.createInstance({ name: 'Living room' })
    const b = await instances.createInstance({ name: 'Garage' })
    expect([a.id, b.id]).toEqual(['exp_001', 'exp_002'])

    await exporter.exposeDevice({ instanceId: a.id, deviceId: '10' })
    await exporter.exposeDevice({ instanceId: a.id, deviceId: '11' })
    await exporter.exposeDevice({ instanceId: b.id, deviceId: '10' })

    expect(
      (await exporter.listExposedDevices({ instanceId: a.id })).map((d) => d.deviceId),
    ).toEqual(['10', '11'])
    expect(
      (await exporter.listExposedDevices({ instanceId: b.id })).map((d) => d.deviceId),
    ).toEqual(['10'])
    expect(await exporter.getStatus({ instanceId: a.id })).toMatchObject({ exposedDeviceCount: 2 })
    expect(await exporter.getStatus({})).toMatchObject({ exposedDeviceCount: 3 })

    await exporter.unexposeDevice({ instanceId: a.id, deviceId: '10' })
    expect(
      (await exporter.listExposedDevices({ instanceId: b.id })).map((d) => d.deviceId),
    ).toEqual(['10'])
  })

  it('refuses an instance it does not serve, by name', async () => {
    const { exporter } = await start()
    await expect(exporter.getStatus({ instanceId: 'exp_404' })).rejects.toThrow(
      'export-instance-unknown',
    )
    await expect(exporter.exposeDevice({ instanceId: 'exp_404', deviceId: '1' })).rejects.toThrow(
      'export-instance-unknown',
    )
  })

  it('pushes only the target it is asked for and records the state per instance', async () => {
    const { addon, exporter, instances, pushNow, mem } = await start()
    const a = await instances.createInstance({ name: 'Living room' })
    const b = await instances.createInstance({ name: 'Garage' })
    await instances.updateInstance({ id: a.id, values: { topicPrefix: 'home/living' } })
    await exporter.exposeDevice({ instanceId: a.id, deviceId: '10' })
    await exporter.exposeDevice({ instanceId: b.id, deviceId: '20' })

    expect(await pushNow({ instanceId: a.id })).toEqual({ pushed: 1 })
    expect(await pushNow({ instanceId: a.id })).toEqual({ pushed: 1 })

    expect(addon.broker.messages.map((m) => m.topic)).toEqual(['home/living/10', 'home/living/10'])
    const state = mem.tables.get('export-state') ?? new Map()
    expect([...state.keys()]).toEqual([a.id])
    expect(await exporter.getStatus({ instanceId: a.id })).toMatchObject({ linkState: 'linked' })
  })

  it('removes the exposures and the state of a deleted target, and only those', async () => {
    const { exporter, instances, pushNow, mem } = await start()
    const a = await instances.createInstance({ name: 'Living room' })
    const b = await instances.createInstance({ name: 'Garage' })
    await exporter.exposeDevice({ instanceId: a.id, deviceId: '10' })
    await exporter.exposeDevice({ instanceId: b.id, deviceId: '20' })
    await pushNow({ instanceId: a.id })
    await pushNow({ instanceId: b.id })

    await instances.deleteInstance({ id: a.id })

    expect(
      (await exporter.listExposedDevices({ instanceId: b.id })).map((d) => d.deviceId),
    ).toEqual(['20'])
    expect([...(mem.tables.get('export-state') ?? new Map()).keys()]).toEqual([b.id])
    expect([...(mem.tables.get('exposures') ?? new Map()).keys()]).toEqual([`${b.id}:20`])
  })
})
