import { defineEntryKind, entryBody } from '@dominevo/types/addon'
import { defineRecordKinds } from '@dominevo/types'
import { z } from 'zod'

/**
 * One export target per record: the instance. Its id is minted (`exp_001`) and keys everything
 * else this addon stores about the target.
 */
export const targetKind = defineEntryKind('targets', {
  title: 'Export targets',
  schema: entryBody({
    topicPrefix: z.string().optional(),
    enabled: z.boolean().optional(),
  }),
  writeTrigger: 'an operator adds, edits, switches or removes an export target',
})
export type TargetBody = z.infer<typeof targetKind.schema>

export const ExposureBodySchema = z.object({
  /** The instance the device is exposed on. Indexed: "everything of this target" is one lookup. */
  instance: z.string(),
  deviceId: z.string(),
  /** The operator's name for the device on this target; absent = the device's own name. */
  exposedName: z.string().optional(),
})
export type ExposureBody = z.infer<typeof ExposureBodySchema>

export const StateBodySchema = z.object({
  lastPushAt: z.number(),
  pushCount: z.number(),
})
export type StateBody = z.infer<typeof StateBodySchema>

/**
 * Exposure and state are NOT settings of the target: the exposure list is membership the
 * operator edits device by device, the state is what the addon observed. Each is its own kind,
 * keyed by the instance id, so a target never grows a field for either.
 */
export const exportDataKinds = defineRecordKinds({
  exposures: {
    schema: ExposureBodySchema,
    class: 'config',
    writeTrigger: 'an administrator exposes or unexposes a device on a target',
    device: 'none',
    at: 'none',
    indexes: [{ name: 'by_instance', fields: ['instance'] }],
    retention: { none: 'Membership lives until the operator removes it or the target is deleted.' },
  },
  'export-state': {
    schema: StateBodySchema,
    class: 'config',
    writeTrigger: 'a push to a target completes',
    device: 'none',
    at: 'none',
    retention: { none: 'One row per target, replaced on each push, removed with the target.' },
  },
})

export const exporterRecordKinds = { targets: targetKind, ...exportDataKinds } as const

/** Row id of one exposure: the instance and the device, so two targets never share a row. */
export function exposureRowId(instanceId: string, deviceId: string): string {
  return `${instanceId}:${deviceId}`
}
