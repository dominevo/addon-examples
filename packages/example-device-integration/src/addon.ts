import {
  deviceAdoptionCapability,
  deviceRemovalHookCapability,
  integrationInstancesCapability,
} from '@dominevo/types/addon'
import {
  type AddonInitResult,
  armRemovalReconcile,
  BaseDeviceProvider,
  type ConfigUISchema,
  type CreateDeviceSpec,
  type DeviceConstructor,
  type DeviceDataEntry,
  type DeviceRemovedInput,
  type DeviceRemovedResult,
  DeviceType,
  errMsg,
  type IDevice,
  type IDeviceRemovalHookProvider,
  type IntegrationInstanceStatus,
  type RecordIntegrationInstances,
} from '@dominevo/types'
import { buildAdoptionProvider } from './adoption.js'
import { ExampleGatewayDevice, ExampleSensorDevice, EXAMPLE_SYSTEM } from './devices.js'
import { type CloudDevice, FakeCloud } from './fake-cloud.js'
import {
  buildAccountInstances,
  type CloudAccountBody,
  deviceRecordKinds,
  type InstanceChange,
  regionOf,
} from './instances.js'
import { type ReadingBody, readingRecordKinds } from './records.js'

export const EXAMPLE_DEVICE_ADDON_ID = 'example-device-integration'
export const DEFAULT_REPORT_INTERVAL_SEC = 60
const POLL_TIMER_MS = 30_000
const READINGS_PAGE = 1000

/** The addon's per-device settings (`ctx.settings.*DeviceStore`). The link is written at adoption. */
interface DeviceLink {
  readonly integrationId: string
  readonly remoteId: string
  readonly reportIntervalSec: number
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

function linkOf(store: Readonly<Record<string, unknown>>): DeviceLink | null {
  const integrationId = store['integrationId']
  const remoteId = store['remoteId']
  if (typeof integrationId !== 'string' || typeof remoteId !== 'string') return null
  return {
    integrationId,
    remoteId,
    reportIntervalSec: numberOr(store['reportIntervalSec'], DEFAULT_REPORT_INTERVAL_SEC),
  }
}

/**
 * A `devices` integration over a simulated cloud. One instance is one account; the account's
 * devices are discovered and adopted by the operator, the bridge as a Gateway beside its sensors.
 */
export class ExampleDeviceIntegrationAddon extends BaseDeviceProvider {
  protected readonly addonId = EXAMPLE_DEVICE_ADDON_ID
  protected readonly providerName = 'Example Cloud'
  protected readonly deviceClasses: Partial<Record<DeviceType, DeviceConstructor<IDevice>>> = {
    [DeviceType.Gateway]: ExampleGatewayDevice,
    [DeviceType.Sensor]: ExampleSensorDevice,
  }

  /** The simulated remote. A real addon would hold an HTTP client here. */
  readonly cloud = new FakeCloud()

  private instances: RecordIntegrationInstances<CloudAccountBody> | null = null
  private sessions: ReadonlyMap<string, string> = new Map()
  private statuses: ReadonlyMap<string, IntegrationInstanceStatus> = new Map()
  private knownIds: ReadonlySet<string> = new Set()
  private lastPolled: ReadonlyMap<number, number> = new Map()
  private stopReconcile: (() => void) | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null

  constructor() {
    super({})
  }

  protected override async onInitialize(): Promise<AddonInitResult> {
    const regs = this.providerRegistrationsFromSuper(await super.onInitialize())
    const records = this.ctx.records
    if (records === undefined)
      throw new Error('example-device-integration: ctx.records is required')
    await records.declare({ ...deviceRecordKinds, ...readingRecordKinds })
    const instances = buildAccountInstances(records, {
      cloud: this.cloud,
      knownIds: () => this.knownIds,
      statusOf: (id) => this.statuses.get(id),
      storedPassword: async (id) => (await this.instances?.getResolved(id))?.password ?? '',
      onChanged: (id, change) => this.apply(id, change),
    })
    this.instances = instances
    for (const item of await instances.listResolved()) await this.apply(item.id, 'updated')

    // A hook that was down while a device was deleted catches up from the tombstones.
    this.stopReconcile = armRemovalReconcile({
      api: this.ctx.api,
      logger: this.ctx.logger,
      remove: (input) => this.onDeviceRemoved(input),
    })
    this.pollTimer = setInterval(() => void this.pollNow(), POLL_TIMER_MS)
    this.pollTimer.unref()

    return {
      providers: [
        ...regs,
        { capability: integrationInstancesCapability, provider: instances.toProvider() },
        {
          capability: deviceAdoptionCapability,
          provider: buildAdoptionProvider({
            hasIntegration: (id) => this.sessions.has(id),
            listIntegrations: () => [...this.sessions.keys()],
            listRemote: (id) => this.listRemote(id),
            adoptedOf: (id) => this.adoptedOf(id),
            adopt: (input) => this.adoptDevice(input),
            removeDevice: async (id) => {
              await this.ctx.kernel.devices.remove(id)
            },
            logger: this.ctx.logger,
          }),
        },
        {
          capability: deviceRemovalHookCapability,
          provider: this.buildRemovalHook(),
        },
      ],
    }
  }

  protected override async onShutdown(): Promise<void> {
    this.stopReconcile?.()
    this.stopReconcile = null
    if (this.pollTimer !== null) clearInterval(this.pollTimer)
    this.pollTimer = null
    await super.onShutdown()
  }

  /** The per-device form. The platform stores what the operator saves in the device store. */
  protected override deviceSettingsSchema(): ConfigUISchema {
    return {
      sections: [
        {
          id: 'reporting',
          title: 'Reporting',
          fields: [
            {
              type: 'number',
              key: 'reportIntervalSec',
              label: 'Report interval (seconds)',
              default: DEFAULT_REPORT_INTERVAL_SEC,
              min: 5,
            },
          ],
        },
      ],
    }
  }

  protected override generateStableId(_type: DeviceType, config?: Record<string, unknown>): string {
    const integrationId = config?.['integrationId']
    const remoteId = config?.['remoteId']
    if (typeof integrationId !== 'string' || typeof remoteId !== 'string') {
      throw new Error('example generateStableId: integrationId and remoteId are required')
    }
    return `example:${integrationId}:${remoteId}`
  }

  override async supportsManualCreation(): Promise<boolean> {
    return false
  }

  protected async onGetCreationSchema(_type: DeviceType): Promise<ConfigUISchema | null> {
    return null
  }

  protected async onCreateDevice(
    _type: DeviceType,
    _config: Record<string, unknown>,
  ): Promise<CreateDeviceSpec> {
    throw new Error('Example devices are adopted from the integration')
  }

  // ── Instances: the runtime follows the record ────────────────────────────────

  /**
   * Re-apply one account from its record: sign in, or drop the session. A locked keychain keeps
   * the session it had (D49). A deleted account removes ITS devices, by an explicit lifecycle
   * change and never because a list came back short.
   */
  private async apply(id: string, change: InstanceChange): Promise<void> {
    const known = new Set(this.knownIds)
    const sessions = new Map(this.sessions)
    const statuses = new Map(this.statuses)
    if (change === 'deleted') {
      known.delete(id)
      sessions.delete(id)
      statuses.delete(id)
      await this.cascadeRemove(id)
    } else {
      known.add(id)
      try {
        const read = await this.instances?.readResolved(id)
        if (read !== null && read !== undefined && read.secrets === 'resolved') {
          const login = await this.cloud.login(
            read.body.username ?? '',
            read.body.password ?? '',
            regionOf(read.body.region),
          )
          if (login.ok) {
            sessions.set(id, login.session)
            statuses.set(id, { state: 'ok' })
          } else {
            sessions.delete(id)
            statuses.set(id, { state: 'error', detail: login.reason })
          }
        }
      } catch (err: unknown) {
        this.ctx.logger.warn('account could not be applied', {
          meta: { integrationId: id, error: errMsg(err) },
        })
      }
    }
    this.knownIds = known
    this.sessions = sessions
    this.statuses = statuses
  }

  private async cascadeRemove(integrationId: string): Promise<void> {
    for (const [remoteId, deviceId] of await this.adoptedOf(integrationId)) {
      try {
        await this.ctx.kernel.devices.remove(deviceId)
      } catch (err: unknown) {
        this.ctx.logger.warn('device of a deleted account could not be removed', {
          tags: { deviceId },
          meta: { integrationId, remoteId, error: errMsg(err) },
        })
      }
    }
  }

  // ── Discovery and adoption ────────────────────────────────────────────────────

  private async listRemote(integrationId: string): Promise<readonly CloudDevice[] | null> {
    const session = this.sessions.get(integrationId)
    return session === undefined ? null : this.cloud.listDevices(session)
  }

  /** Every adopted device with its link, read from the standard per-device store. */
  private async links(): Promise<ReadonlyMap<number, DeviceLink>> {
    const settings = this.ctx.settings
    if (settings === undefined) return new Map()
    const stores = await settings.readDeviceStoreBatch(await settings.listDeviceStoreIds())
    const out = new Map<number, DeviceLink>()
    for (const [deviceId, store] of stores) {
      const link = linkOf(store)
      if (link !== null) out.set(deviceId, link)
    }
    return out
  }

  private async adoptedOf(integrationId: string): Promise<ReadonlyMap<string, number>> {
    const out = new Map<string, number>()
    for (const [deviceId, link] of await this.links()) {
      if (link.integrationId === integrationId) out.set(link.remoteId, deviceId)
    }
    return out
  }

  /** The Gateway and a sensor take the same road: a top-level device that carries `integrationId`. */
  private async adoptDevice(input: {
    readonly integrationId: string
    readonly device: CloudDevice
    readonly name: string
  }): Promise<{ readonly deviceId: number }> {
    const { integrationId, device, name } = input
    const isBridge = device.kind === 'bridge'
    const type = isBridge ? DeviceType.Gateway : DeviceType.Sensor
    const config = { integrationId, remoteId: device.remoteId, system: EXAMPLE_SYSTEM }
    const created = await this.ctx.kernel.devices.create(
      this.generateStableId(type, config),
      isBridge ? ExampleGatewayDevice : ExampleSensorDevice,
      config,
      null,
      { type, name, integrationId },
    )
    await this.ctx.settings?.writeDeviceStore(created.id, {
      integrationId,
      remoteId: device.remoteId,
    })
    return { deviceId: created.id }
  }

  // ── Per-device data ───────────────────────────────────────────────────────────

  /** The report interval the operator set for one device, from its per-device store. */
  async reportIntervalOf(deviceId: number): Promise<number> {
    const store = (await this.ctx.settings?.readDeviceStore(deviceId)) ?? {}
    return numberOr(store['reportIntervalSec'], DEFAULT_REPORT_INTERVAL_SEC)
  }

  /** One poll: a reading per adopted sensor whose report interval has elapsed. */
  async pollNow(now: number = Date.now()): Promise<number> {
    const records = this.ctx.records
    if (records === undefined) return 0
    const readings = records.kind(readingRecordKinds.readings)
    let written = 0
    for (const [deviceId, link] of await this.links()) {
      const session = this.sessions.get(link.integrationId)
      if (session === undefined || link.remoteId === 'bridge') continue
      const last = this.lastPolled.get(deviceId)
      if (last !== undefined && now - last < link.reportIntervalSec * 1000) continue
      try {
        const celsius = await this.cloud.readTemperature(session, link.remoteId)
        const body: ReadingBody = { integrationId: link.integrationId, celsius }
        await readings.put({ id: `${deviceId}:${now}`, deviceId, at: now, data: body })
        this.lastPolled = new Map(this.lastPolled).set(deviceId, now)
        written += 1
      } catch (err: unknown) {
        this.ctx.logger.warn('reading failed', {
          tags: { deviceId },
          meta: { remoteId: link.remoteId, error: errMsg(err) },
        })
      }
    }
    return written
  }

  // ── device-removal-hook ───────────────────────────────────────────────────────

  /**
   * Delete the DATA this addon keeps for a deleted device. Idempotent: a retry, a tombstone
   * reconcile or the admin cleanup may all call it again, and a device with nothing left answers
   * zero. Settings are not touched: the platform clears the per-device store itself.
   */
  async onDeviceRemoved(input: DeviceRemovedInput): Promise<DeviceRemovedResult> {
    const records = this.ctx.records
    if (records === undefined) return { counts: {} }
    const deleted = await records
      .kind(readingRecordKinds.readings)
      .deleteWhere({ deviceId: input.deviceId })
    this.lastPolled = new Map([...this.lastPolled].filter(([id]) => id !== input.deviceId))
    return { counts: { readings: deleted } }
  }

  private buildRemovalHook(): IDeviceRemovalHookProvider {
    return {
      onDeviceRemoved: (input) => this.onDeviceRemoved(input),
      listDeviceData: () => this.listDeviceData(),
    }
  }

  /** Which devices this addon holds data for, and how much per store. Never deletes. */
  async listDeviceData(): Promise<readonly DeviceDataEntry[]> {
    const records = this.ctx.records
    if (records === undefined) return []
    const page = await records.kind(readingRecordKinds.readings).query({ limit: READINGS_PAGE })
    const counts = new Map<number, number>()
    for (const row of page.records) {
      if (row.deviceId !== null) counts.set(row.deviceId, (counts.get(row.deviceId) ?? 0) + 1)
    }
    return [...counts].map(([deviceId, count]) => ({ store: 'readings', deviceId, count }))
  }
}

export default ExampleDeviceIntegrationAddon
