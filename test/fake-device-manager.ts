/**
 * A device manager for specs that adopt devices. `create` builds the REAL device class over a
 * minimal `DeviceContext`, so a spec proves the class constructs, then remembers what it was
 * asked to create. Members a spec does not use throw by name.
 */
import type {
  AddonContext,
  DeviceConstructor,
  DeviceContext,
  DeviceManagerApi,
  IDevice,
  IDeviceRuntimeState,
  InitialDeviceMeta,
} from '@camstack/types'
import { DeviceType } from '@camstack/types'

export interface CreatedDevice {
  readonly id: number
  readonly stableId: string
  readonly config: Readonly<Record<string, unknown>>
  readonly parentDeviceId: number | null
  readonly meta: InitialDeviceMeta | undefined
  readonly device: IDevice
}

export interface FakeDeviceManager {
  readonly api: Partial<DeviceManagerApi>
  readonly created: readonly CreatedDevice[]
  readonly removed: readonly number[]
}

export function createFakeDeviceManager(
  ctx: () => AddonContext,
  addonId: string,
): FakeDeviceManager {
  const created: CreatedDevice[] = []
  const removed: number[] = []
  let nextId = 100
  const api: Partial<DeviceManagerApi> = {
    create: async <T extends IDevice>(
      stableId: string,
      DeviceClass: DeviceConstructor<T>,
      config: Record<string, unknown>,
      parent?: number | null,
      meta?: InitialDeviceMeta,
    ): Promise<T> => {
      nextId += 1
      const id = nextId
      const parentDeviceId = parent ?? null
      const base = ctx()
      let runtime: IDeviceRuntimeState | null = null
      const deviceCtx: DeviceContext = {
        id,
        stableId,
        parentDeviceId,
        logger: base.logger,
        api: base.api,
        eventBus: base.eventBus,
        persistConfig: async () => undefined,
        persistedConfig: config,
        deviceMeta: {
          id,
          stableId,
          addonId,
          type: meta?.type ?? DeviceType.Generic,
          name: meta?.name ?? stableId,
          location: null,
          disabled: false,
          parentDeviceId,
          metadata: null,
        },
        fetchDevice: async () => {
          throw new Error('fetchDevice is not part of this test')
        },
        devices: base.kernel.devices,
        bindRuntimeState: (state) => {
          runtime = state
        },
        // The kernel installs a cap's runtime-state schema when a device registers the cap.
        registerNativeCap: (cap) => {
          if (cap.runtimeState !== undefined && runtime !== null) {
            runtime.installCapSchema(cap.name, cap.runtimeState)
          }
        },
      }
      const device = new DeviceClass(deviceCtx)
      created.push({ id, stableId, config, parentDeviceId, meta, device })
      return device
    },
    remove: async (deviceId) => {
      removed.push(deviceId)
    },
  }
  return { api, created, removed }
}
