import { defineEntryKind, entryBody, RecordIntegrationInstances } from '@dominevo/types/addon'
import {
  type ConfigUISchema,
  type IntegrationInstanceStatus,
  type IntegrationTestConnectionResult,
  type RecordsAccess,
  REDACTED_SECRET,
} from '@dominevo/types'
import { z } from 'zod'
import { FAKE_WEBHOOK_HOST, type FakeWebhookDestination } from './fake-webhook.js'

/** What happened to an instance when `onChanged` runs (`@dominevo/types` does not export the union). */
export type InstanceChange = 'created' | 'updated' | 'enabled' | 'deleted'

export const WEBHOOK_LEVELS = ['debug', 'info', 'warn', 'error'] as const
export type WebhookLevel = (typeof WEBHOOK_LEVELS)[number]

/**
 * One webhook connection per record, keyed by its integration id. `token` is a secret by TYPE:
 * the records door keeps it in the keychain and hands the form a view, never the value.
 */
export const webhookKind = defineEntryKind('webhooks', {
  title: 'Webhook destinations',
  schema: entryBody({
    url: z.string().optional(),
    token: z.string().optional().meta({ secret: true }),
    minLevel: z.enum(WEBHOOK_LEVELS).optional(),
    enabled: z.boolean().optional(),
  }),
  writeTrigger: 'an operator adds, edits, switches or removes a webhook destination',
})
export type WebhookBody = z.infer<typeof webhookKind.schema>

export const serviceRecordKinds = { webhooks: webhookKind } as const

export function buildWebhookForm(): ConfigUISchema {
  return {
    sections: [
      {
        id: 'connection',
        title: 'Connection',
        columns: 1,
        fields: [
          {
            type: 'text',
            key: 'url',
            label: 'Webhook URL',
            required: true,
            placeholder: `${FAKE_WEBHOOK_HOST}logs`,
          },
          {
            type: 'password',
            key: 'token',
            label: 'Bearer token',
            description: 'Keychain secret. Leave it untouched to keep the stored value.',
            showToggle: true,
          },
        ],
      },
      {
        id: 'delivery',
        title: 'Delivery',
        fields: [
          {
            type: 'select',
            key: 'minLevel',
            label: 'Minimum level',
            default: 'info',
            options: WEBHOOK_LEVELS.map((level) => ({ value: level, label: level })),
          },
        ],
      },
    ],
  }
}

/** The next free `wh_NNN` id, given the ids that exist. */
export function nextWebhookId(existing: ReadonlySet<string>): string {
  for (let n = 1; ; n++) {
    const id = `wh_${String(n).padStart(3, '0')}`
    if (!existing.has(id)) return id
  }
}

export interface WebhookInstanceDeps {
  readonly webhook: FakeWebhookDestination
  /** Ids that exist right now, for {@link nextWebhookId}. */
  readonly knownIds: () => ReadonlySet<string>
  /** The last delivery or test outcome of an instance, or undefined before the first. */
  readonly statusOf: (id: string) => IntegrationInstanceStatus | undefined
  /** The stored token of an instance, for a test whose form left the token untouched. */
  readonly storedToken: (id: string) => Promise<string>
  /** Re-apply the runtime from the record. Runs in the serving process after every change. */
  readonly onChanged: (id: string, change: InstanceChange) => Promise<void>
}

function formString(values: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = values[key]
  return typeof value === 'string' ? value : undefined
}

export function buildWebhookInstances(
  records: Pick<RecordsAccess, 'kind' | 'owner'>,
  deps: WebhookInstanceDeps,
): RecordIntegrationInstances<WebhookBody> {
  return new RecordIntegrationInstances<WebhookBody>(records, webhookKind, {
    description: {
      role: 'services',
      instanceMode: 'multiple',
      kind: 'webhook',
      canTest: true,
      kinds: [{ id: 'webhook', label: 'Webhook', functionCap: 'log-destination' }],
    },
    formSchema: () => buildWebhookForm(),
    initialBody: (name): WebhookBody => ({ name, minLevel: 'info' }),
    mintId: () => nextWebhookId(deps.knownIds()),
    configured: (body) => (body.url ?? '') !== '',
    health: (_body, id) => {
      const status = deps.statusOf(id)
      return status === undefined ? {} : { status }
    },
    onChanged: deps.onChanged,
    // Probes with the (possibly unsaved) form values. An untouched token field arrives as a
    // view or the redaction token, never a usable string: the stored secret stands in for it.
    test: async ({ id, values }): Promise<IntegrationTestConnectionResult> => {
      const url = formString(values, 'url') ?? ''
      const typed = formString(values, 'token')
      const token =
        typed !== undefined && typed !== '' && typed !== REDACTED_SECRET
          ? typed
          : id === null
            ? ''
            : await deps.storedToken(id)
      const reply = await deps.webhook.ping(url, token)
      if (reply.status === 'accepted') {
        return { success: true, status: 'validated', latencyMs: reply.latencyMs }
      }
      return {
        success: false,
        status: 'rejected',
        error: reply.reason === 'wrong-host' ? 'Unknown webhook host' : 'The token was refused',
      }
    },
  })
}
