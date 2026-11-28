import { defineRecordKinds } from '@dominevo/types'
import { z } from 'zod'

export const ReadingBodySchema = z.object({
  integrationId: z.string(),
  celsius: z.number(),
})
export type ReadingBody = z.infer<typeof ReadingBodySchema>

/**
 * Per-device DATA: one row per poll. It is not settings, so the platform does not clear it when a
 * device is deleted; `deviceRemoval: 'none'` says so, and the `device-removal-hook` below the
 * addon deletes it, driven by the device-manager tombstone.
 */
export const readingRecordKinds = defineRecordKinds({
  readings: {
    schema: ReadingBodySchema,
    class: 'ledger',
    writeTrigger: 'every poll writes one temperature reading per adopted sensor',
    device: 'required',
    at: 'required',
    retention: { maxRowsPerDevice: 50 },
    deviceRemoval: 'none',
  },
})
