import {
  type AdoptionFilter,
  DeviceType,
  type DiscoveredChildDevice,
  errMsg,
  type IDeviceAdoptionProvider,
  type IScopedLogger,
} from '@dominevo/types'
import type { CloudDevice } from './fake-cloud.js'

export interface AdoptionDeps {
  readonly hasIntegration: (integrationId: string) => boolean
  readonly listIntegrations: () => readonly string[]
  /** What the cloud reports for one integration; null while the account is not signed in. */
  readonly listRemote: (integrationId: string) => Promise<readonly CloudDevice[] | null>
  /** remoteId to device id, for the devices already adopted from one integration. */
  readonly adoptedOf: (integrationId: string) => Promise<ReadonlyMap<string, number>>
  /**
   * Create one top-level device (parent null) carrying `integrationId`. The Gateway goes
   * through here too: it is a sibling of the sensors, not their parent.
   */
  readonly adopt: (input: {
    readonly integrationId: string
    readonly device: CloudDevice
    readonly name: string
  }) => Promise<{ readonly deviceId: number }>
  readonly removeDevice: (deviceId: number) => Promise<void>
  readonly logger: IScopedLogger
}

const DEVICES_FILTER: AdoptionFilter = { id: 'devices', label: 'Devices', isDefault: true }

function typeOf(device: CloudDevice): DeviceType {
  return device.kind === 'bridge' ? DeviceType.Gateway : DeviceType.Sensor
}

export function buildCandidates(
  remote: readonly CloudDevice[],
  adopted: ReadonlyMap<string, number>,
): readonly DiscoveredChildDevice[] {
  return remote.map((device): DiscoveredChildDevice => {
    const adoptedId = adopted.get(device.remoteId) ?? null
    return {
      childNativeId: device.remoteId,
      name: device.name,
      type: typeOf(device),
      status: 'online',
      metadata: { integration: 'example-cloud' },
      alreadyAdopted: adoptedId !== null,
      adoptedDeviceId: adoptedId,
      capabilities: [],
    }
  })
}

export function buildAdoptionProvider(deps: AdoptionDeps): IDeviceAdoptionProvider {
  async function candidates(integrationId: string): Promise<readonly DiscoveredChildDevice[]> {
    const remote = await deps.listRemote(integrationId)
    if (remote === null) return []
    return buildCandidates(remote, await deps.adoptedOf(integrationId))
  }

  async function status(integrationId: string) {
    const all = await candidates(integrationId)
    return {
      lastDiscoveryAt: Date.now(),
      candidateCount: all.length,
      adoptedCount: all.filter((c) => c.alreadyAdopted).length,
      lastError: null,
    }
  }

  return {
    listCandidateFilters: async () => ({ filters: [DEVICES_FILTER] }),

    listCandidates: async ({ integrationId, page, pageSize }) => {
      const all = await candidates(integrationId)
      const start = (page - 1) * pageSize
      return {
        candidates: all.slice(start, start + pageSize),
        totalCount: all.length,
        page,
        pageSize,
      }
    },

    getCandidate: async ({ integrationId, childNativeId }) =>
      (await candidates(integrationId)).find((c) => c.childNativeId === childNativeId) ?? null,

    getStatus: async () => {
      try {
        let candidateCount = 0
        let adoptedCount = 0
        for (const integrationId of deps.listIntegrations()) {
          const s = await status(integrationId)
          candidateCount += s.candidateCount
          adoptedCount += s.adoptedCount
        }
        return { lastDiscoveryAt: Date.now(), candidateCount, adoptedCount, lastError: null }
      } catch (err: unknown) {
        return {
          lastDiscoveryAt: null,
          candidateCount: 0,
          adoptedCount: 0,
          lastError: errMsg(err),
        }
      }
    },

    refresh: async ({ integrationId }) => status(integrationId),

    adopt: async ({ integrationId, childNativeIds, perCandidate }) => {
      if (!deps.hasIntegration(integrationId)) {
        throw new Error(`example adopt: integration ${integrationId} not found`)
      }
      const remote = (await deps.listRemote(integrationId)) ?? []
      const adopted: Array<{
        readonly childNativeId: string
        readonly parentDeviceId: number
        readonly accessoryDeviceIds: readonly number[]
      }> = []
      let failures = 0
      for (const remoteId of childNativeIds) {
        const device = remote.find((item) => item.remoteId === remoteId)
        if (device === undefined) {
          deps.logger.warn('example adopt: the cloud reports no such device — skipping', {
            meta: { remoteId, integrationId },
          })
          failures++
          continue
        }
        try {
          const { deviceId } = await deps.adopt({
            integrationId,
            device,
            name: perCandidate?.[remoteId]?.name ?? device.name,
          })
          adopted.push({
            childNativeId: remoteId,
            parentDeviceId: deviceId,
            accessoryDeviceIds: [],
          })
        } catch (err: unknown) {
          deps.logger.warn('example adopt: failed to adopt a device', {
            meta: { remoteId, integrationId, error: errMsg(err) },
          })
          failures++
        }
      }
      if (adopted.length === 0 && failures > 0) {
        throw new Error(`example adopt: all ${failures} adopt(s) failed`)
      }
      return { adopted }
    },

    release: async ({ camDeviceId }) => {
      await deps.removeDevice(camDeviceId)
    },

    resync: async () => ({ changed: false, rebuiltChildren: 0 }),
  }
}
