import { customAction, defineCustomActions } from '@camstack/types'
import { z } from 'zod'

/**
 * `pushNow` is the instance form's "Push now" button (`addon-action-button`, with
 * `paramsStatic: { instanceId }`). A mutation, admin only: it publishes to another ecosystem.
 */
export const exporterActions = defineCustomActions({
  pushNow: customAction(
    z.object({ instanceId: z.string().min(1) }),
    z.object({ pushed: z.number() }),
    { kind: 'mutation', auth: 'admin' },
  ),
})

export type ExporterActions = typeof exporterActions
