import {
  BaseAddon,
  deviceExportCapability,
  integrationInstancesCapability,
} from '@dominevo/types/addon'
import {
  type AddonInitResult,
  createEvent,
  errMsg,
  EventCategory,
  ExportInstanceUnknownError,
  ExportNameRefusedError,
  type InferProvider,
  type RecordIntegrationInstances,
  type RecordsAccess,
} from '@dominevo/types'
import { exporterActions, type ExporterActions } from './custom-actions.js'
import { FakeBroker } from './fake-broker.js'
import { EXAMPLE_EXPORT_ADDON_ID } from './ids.js'
import { buildTargetInstances, type InstanceChange } from './instances.js'
import {
  exporterRecordKinds,
  type ExposureBody,
  exposureRowId,
  type StateBody,
  type TargetBody,
} from './records.js'

type DeviceExport = InferProvider<typeof deviceExportCapability>

/** The device kinds this example can publish. A real exporter lists what its ecosystem models. */
const SUPPORTED_KINDS: readonly string[] = ['camera', 'switch', 'sensor']

/**
 * A `device-export` provider with several independent targets. Each target is an integration
 * instance; what it exposes is keyed by that instance id, never held in one addon-wide list.
 * The "Push now" button of its form is a custom action, and what the push observed lives in a
 * per-instance state record, not in the target's settings.
 */
/** The longest name this example's target accepts. */
const MAX_EXPOSED_NAME = 64

export class ExampleDeviceExportAddon extends BaseAddon<Record<string, never>> {
  /** The simulated remote. A real addon would hold a client for the target ecosystem here. */
  readonly broker = new FakeBroker()

  private instances: RecordIntegrationInstances<TargetBody> | null = null
  private knownIds: ReadonlySet<string> = new Set()

  constructor() {
    super({})
  }

  private requireRecords(): RecordsAccess {
    const records = this.ctx.records
    if (records === undefined) throw new Error('example-device-export: ctx.records is required')
    return records
  }

  private requireInstances(): RecordIntegrationInstances<TargetBody> {
    if (this.instances === null) throw new Error('example-device-export: not initialised')
    return this.instances
  }

  protected async onInitialize(): Promise<AddonInitResult<ExporterActions>> {
    const records = this.requireRecords()
    await records.declare(exporterRecordKinds)
    const instances = buildTargetInstances(records, {
      knownIds: () => this.knownIds,
      statusOf: () => undefined,
      onChanged: (id, change) => this.apply(id, change),
    })
    this.instances = instances
    this.knownIds = new Set((await instances.listResolved()).map((item) => item.id))
    this.ctx.eventBus.emit(
      createEvent(
        EventCategory.ProviderStarted,
        { type: 'addon', id: this.ctx.id },
        { providerId: EXAMPLE_EXPORT_ADDON_ID, type: 'device-export' },
      ),
    )
    return {
      providers: [
        { capability: deviceExportCapability, provider: this.buildExport() },
        { capability: integrationInstancesCapability, provider: instances.toProvider() },
      ],
      customActions: exporterActions,
      actionHandlers: {
        pushNow: async ({ instanceId }) => ({ pushed: await this.pushNow(instanceId) }),
      },
    }
  }

  /** Track the ids that exist; a deleted target takes its exposures and its state with it. */
  private async apply(id: string, change: InstanceChange): Promise<void> {
    const known = new Set(this.knownIds)
    if (change === 'deleted') {
      known.delete(id)
      try {
        const records = this.requireRecords()
        await records.kind(exporterRecordKinds.exposures).deleteWhere({ where: { instance: id } })
        await records.kind(exporterRecordKinds['export-state']).delete(id)
      } catch (err: unknown) {
        this.ctx.logger.warn('target data could not be cleared', {
          meta: { integrationId: id, error: errMsg(err) },
        })
      }
    } else {
      known.add(id)
    }
    this.knownIds = known
  }

  private async exposuresOf(instanceId: string): Promise<readonly ExposureBody[]> {
    const page = await this.requireRecords()
      .kind(exporterRecordKinds.exposures)
      .query({ where: { instance: instanceId }, limit: 1000 })
    return page.records.map((row) => row.data)
  }

  private async stateOf(instanceId: string): Promise<StateBody | null> {
    const row = await this.requireRecords()
      .kind(exporterRecordKinds['export-state'])
      .get(instanceId)
    return row === null ? null : row.data
  }

  /** The instance ids a call addresses: the named one, or every one when the id is absent. */
  private targetIds(instanceId: string | undefined): readonly string[] {
    if (instanceId === undefined) return [...this.knownIds]
    if (!this.knownIds.has(instanceId)) {
      throw new ExportInstanceUnknownError(EXAMPLE_EXPORT_ADDON_ID, instanceId)
    }
    return [instanceId]
  }

  /** Publish every exposed device of one target, then record what the push observed. */
  async pushNow(instanceId: string): Promise<number> {
    const [id] = this.targetIds(instanceId)
    if (id === undefined) return 0
    const target = await this.requireInstances().getResolved(id)
    const exposed = await this.exposuresOf(id)
    const prefix = target?.topicPrefix ?? 'dominevo'
    for (const device of exposed) {
      this.broker.publish(
        `${prefix}/${device.deviceId}`,
        JSON.stringify({ deviceId: device.deviceId }),
      )
    }
    const previous = await this.stateOf(id)
    await this.requireRecords()
      .kind(exporterRecordKinds['export-state'])
      .put({
        id,
        data: { lastPushAt: Date.now(), pushCount: (previous?.pushCount ?? 0) + exposed.length },
      })
    this.ctx.logger.info('pushed exposed devices', {
      meta: { integrationId: id, devices: exposed.length },
    })
    return exposed.length
  }

  private buildExport(): DeviceExport {
    return {
      getStatus: async (input) => {
        const ids = this.targetIds('instanceId' in input ? input.instanceId : undefined)
        let count = 0
        for (const id of ids) count += (await this.exposuresOf(id)).length
        const [only] = ids
        const state = ids.length === 1 && only !== undefined ? await this.stateOf(only) : null
        return {
          linkState: ids.length > 0 ? 'linked' : 'unlinked',
          exposedDeviceCount: count,
          ...(state === null
            ? {}
            : {
                setup: {
                  fields: [
                    { label: 'Last push', value: new Date(state.lastPushAt).toISOString() },
                    { label: 'Messages sent', value: String(state.pushCount) },
                  ],
                },
              }),
        }
      },
      listInstances: async () => {
        const resolved = await this.requireInstances().listResolved()
        return resolved.map((item) => ({
          instanceId: item.id,
          name: item.body.name,
          enabled: item.enabled,
          kind: 'export-target',
        }))
      },
      listSupportedDeviceKinds: async ({ instanceId }) => {
        this.targetIds(instanceId)
        return [...SUPPORTED_KINDS]
      },
      listExposedDevices: async ({ instanceId }) => {
        const out: { deviceId: string; exposedName?: string }[] = []
        for (const id of this.targetIds(instanceId)) {
          for (const device of await this.exposuresOf(id)) {
            out.push({
              deviceId: device.deviceId,
              ...(device.exposedName === undefined ? {} : { exposedName: device.exposedName }),
            })
          }
        }
        return out
      },
      exposeDevice: async ({ instanceId, deviceId }) => {
        this.targetIds(instanceId)
        await this.requireRecords()
          .kind(exporterRecordKinds.exposures)
          .put({
            id: exposureRowId(instanceId, deviceId),
            data: { instance: instanceId, deviceId },
          })
      },
      unexposeDevice: async ({ instanceId, deviceId }) => {
        this.targetIds(instanceId)
        await this.requireRecords()
          .kind(exporterRecordKinds.exposures)
          .delete(exposureRowId(instanceId, deviceId))
      },
      // The name the target shows for a device. Blank or null clears it; a refusal is typed and
      // `dryRun` refuses exactly as a real call would while writing nothing (D1049).
      setExposedName: async ({ instanceId, deviceId, name, dryRun }) => {
        this.targetIds(instanceId)
        const kind = this.requireRecords().kind(exporterRecordKinds.exposures)
        const row = await kind.get(exposureRowId(instanceId, deviceId))
        if (row === null) throw new ExportNameRefusedError(instanceId, 'the device is not exposed')
        const trimmed = (name ?? '').trim()
        if (trimmed.length > MAX_EXPOSED_NAME) {
          throw new ExportNameRefusedError(
            instanceId,
            `a name has at most ${MAX_EXPOSED_NAME} characters`,
          )
        }
        if (dryRun === true) return
        const { exposedName: _previous, ...rest } = row.data
        await kind.put({
          id: exposureRowId(instanceId, deviceId),
          data: trimmed === '' ? rest : { ...rest, exposedName: trimmed },
        })
      },
      // The per-device panel of a `device-export` cap. This example has no per-device knobs: no
      // panel is offered, and a patch that arrives anyway is refused instead of accepted silently.
      getDeviceSettingsContribution: async () => null,
      getDeviceLiveContribution: async () => null,
      applyDeviceSettingsPatch: async () => {
        throw new Error('example-device-export has no per-device settings')
      },
    }
  }
}

export default ExampleDeviceExportAddon
