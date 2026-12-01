import {
  type DeviceRemovedInput,
  makeInMemoryRecords,
  reconcileRemovedDevices,
} from '@dominevo/types'
import { describe, expect, it } from 'vitest'
import { createFakeAddonContext } from '../../../../test/fake-addon-context.js'
import { createFakeDeviceManager } from '../../../../test/fake-device-manager.js'
import {
  DEFAULT_REPORT_INTERVAL_SEC,
  EXAMPLE_DEVICE_ADDON_ID,
  ExampleDeviceIntegrationAddon,
} from '../addon.js'
import { DEMO_PASSWORD, DEMO_USERNAME } from '../fake-cloud.js'
import { cloudAccountKind } from '../instances.js'

interface Instances {
  createInstance(input: { name: string }): Promise<{ id: string }>
  updateInstance(input: { id: string; values: Record<string, unknown> }): Promise<{ ok: true }>
  deleteInstance(input: { id: string }): Promise<{ ok: true }>
  describe(): Promise<{ role: string; instanceMode: string }>
  testInstance(input: {
    id: string | null
    values: Record<string, unknown>
  }): Promise<{ success: boolean }>
}

interface Adoption {
  listCandidates(input: { integrationId: string; page: number; pageSize: number }): Promise<{
    candidates: readonly {
      childNativeId: string
      type: string
      alreadyAdopted: boolean
      children?: unknown
    }[]
  }>
  adopt(input: {
    integrationId: string
    childNativeIds: string[]
  }): Promise<{ adopted: readonly { childNativeId: string; parentDeviceId: number }[] }>
}

interface RemovalHook {
  onDeviceRemoved(input: DeviceRemovedInput): Promise<{ counts: Record<string, number> }>
  listDeviceData(): Promise<readonly { store: string; deviceId: number; count: number }[]>
}

function has<K extends string>(value: object, key: K): value is Record<K, unknown> {
  return key in value && typeof Reflect.get(value, key) === 'function'
}

function isInstances(value: object): value is Instances {
  return has(value, 'createInstance') && has(value, 'testInstance')
}
function isAdoption(value: object): value is Adoption {
  return has(value, 'listCandidates') && has(value, 'adopt')
}
function isRemovalHook(value: object): value is RemovalHook {
  return has(value, 'onDeviceRemoved') && has(value, 'listDeviceData')
}

async function start() {
  const mem = makeInMemoryRecords(EXAMPLE_DEVICE_ADDON_ID)
  let harnessCtx: ReturnType<typeof createFakeAddonContext>['ctx'] | null = null
  const manager = createFakeDeviceManager(() => {
    if (harnessCtx === null) throw new Error('context not ready')
    return harnessCtx
  }, EXAMPLE_DEVICE_ADDON_ID)
  const harness = createFakeAddonContext({
    id: EXAMPLE_DEVICE_ADDON_ID,
    records: mem.records,
    devices: manager.api,
  })
  harnessCtx = harness.ctx
  const addon = new ExampleDeviceIntegrationAddon()
  const result = await addon.initialize(harness.ctx)
  const find = (name: string): object => {
    const found = result?.providers?.find((entry) => entry.capability.name === name)?.provider
    if (found === undefined) throw new Error(`no provider for ${name}`)
    return found
  }
  const instances = find('integration-instances')
  const adoption = find('device-adoption')
  const hook = find('device-removal-hook')
  if (!isInstances(instances) || !isAdoption(adoption) || !isRemovalHook(hook)) {
    throw new Error('unexpected provider shapes')
  }
  const account = await instances.createInstance({ name: 'Home' })
  await instances.updateInstance({
    id: account.id,
    values: { username: DEMO_USERNAME, password: DEMO_PASSWORD },
  })
  return { mem, harness, manager, addon, instances, adoption, hook, integrationId: account.id }
}

describe('account instance record', () => {
  it('declares the password a secret by type and carries its own enabled switch', () => {
    expect(cloudAccountKind.declaration.secretPaths).toContain('password')
    // D996: the record body is the one store of the switch; `entryBody` adds it.
    expect(Object.keys(cloudAccountKind.schema.shape)).toContain('enabled')
  })
})

describe('ExampleDeviceIntegrationAddon', () => {
  it('serves a devices-role instance, mints its id, and keeps the password out of the row and log', async () => {
    const { mem, harness, instances, integrationId } = await start()
    expect(integrationId).toBe('acc_001')
    expect(await instances.describe()).toMatchObject({ role: 'devices', instanceMode: 'multiple' })
    const row = JSON.stringify([...(mem.tables.get('accounts') ?? new Map()).values()])
    expect(row).not.toContain(DEMO_PASSWORD)
    expect(JSON.stringify(harness.lines)).not.toContain(DEMO_PASSWORD)
    const bad = await instances.testInstance({
      id: null,
      values: { username: DEMO_USERNAME, password: 'wrong' },
    })
    expect(bad.success).toBe(false)
  })

  it('offers the Gateway beside the sensors and adopts every device top-level with integrationId', async () => {
    const { manager, adoption, integrationId } = await start()
    const { candidates } = await adoption.listCandidates({ integrationId, page: 1, pageSize: 20 })
    expect(candidates.map((c) => [c.childNativeId, c.type])).toEqual([
      ['bridge', 'gateway'],
      ['th-1', 'sensor'],
      ['th-2', 'sensor'],
    ])
    expect(candidates.every((c) => c.children === undefined)).toBe(true)

    const { adopted } = await adoption.adopt({
      integrationId,
      childNativeIds: ['bridge', 'th-1', 'th-2'],
    })
    expect(adopted).toHaveLength(3)
    expect(manager.created).toHaveLength(3)
    for (const device of manager.created) {
      expect(device.parentDeviceId).toBeNull()
      expect(device.meta?.integrationId).toBe(integrationId)
      expect(device.config['integrationId']).toBe(integrationId)
    }
    const again = await adoption.listCandidates({ integrationId, page: 1, pageSize: 20 })
    expect(again.candidates.every((c) => c.alreadyAdopted)).toBe(true)
  })

  it('reads the report interval from the per-device store and paces its readings by it', async () => {
    const { harness, addon, adoption, integrationId } = await start()
    const { adopted } = await adoption.adopt({ integrationId, childNativeIds: ['th-1'] })
    const deviceId = adopted[0]?.parentDeviceId ?? -1
    expect(await addon.reportIntervalOf(deviceId)).toBe(DEFAULT_REPORT_INTERVAL_SEC)

    await harness.ctx.settings?.writeDeviceStore(deviceId, { reportIntervalSec: 120 })
    expect(await addon.reportIntervalOf(deviceId)).toBe(120)

    const t0 = 1_000_000
    expect(await addon.pollNow(t0)).toBe(1)
    expect(await addon.pollNow(t0 + 60_000)).toBe(0)
    expect(await addon.pollNow(t0 + 121_000)).toBe(1)
  })

  it('deletes a removed device data through the hook, idempotently, and reconciles from tombstones', async () => {
    const { harness, addon, adoption, hook, integrationId } = await start()
    const { adopted } = await adoption.adopt({
      integrationId,
      childNativeIds: ['th-1', 'th-2'],
    })
    const [first, second] = adopted.map((item) => item.parentDeviceId)
    if (first === undefined || second === undefined) throw new Error('expected two devices')
    await addon.pollNow(1_000_000)
    expect(await hook.listDeviceData()).toEqual([
      { store: 'readings', deviceId: first, count: 1 },
      { store: 'readings', deviceId: second, count: 1 },
    ])

    const removed = await hook.onDeviceRemoved({
      deviceId: first,
      deletedAt: 2_000_000,
      providerAddonId: EXAMPLE_DEVICE_ADDON_ID,
    })
    expect(removed.counts).toEqual({ readings: 1 })
    expect((await hook.listDeviceData()).map((entry) => entry.deviceId)).toEqual([second])
    const again = await hook.onDeviceRemoved({
      deviceId: first,
      deletedAt: 2_000_000,
      providerAddonId: EXAMPLE_DEVICE_ADDON_ID,
    })
    expect(again.counts).toEqual({ readings: 0 })

    // A hook that missed the call catches up from the tombstone, not from a device list.
    const outcome = await reconcileRemovedDevices({
      api: {
        deviceManager: {
          listDeletedSince: {
            query: async () => [
              { deviceId: second, deletedAt: 3_000_000, providerAddonId: EXAMPLE_DEVICE_ADDON_ID },
            ],
          },
        },
      },
      logger: harness.ctx.logger,
      remove: (input) => addon.onDeviceRemoved(input),
    })
    expect(outcome).toEqual({ read: true, applied: 1, failed: 0 })
    expect(await hook.listDeviceData()).toEqual([])
  })

  it('removes the devices of a deleted account, and only those', async () => {
    const { manager, adoption, instances, integrationId } = await start()
    const other = await instances.createInstance({ name: 'Cabin' })
    await instances.updateInstance({
      id: other.id,
      values: { username: DEMO_USERNAME, password: DEMO_PASSWORD },
    })
    const mine = await adoption.adopt({ integrationId, childNativeIds: ['th-1', 'th-2'] })
    const theirs = await adoption.adopt({ integrationId: other.id, childNativeIds: ['th-1'] })
    await instances.deleteInstance({ id: integrationId })
    expect([...manager.removed].sort()).toEqual(
      mine.adopted.map((item) => item.parentDeviceId).sort(),
    )
    expect(manager.removed).not.toContain(theirs.adopted[0]?.parentDeviceId)
  })
})
