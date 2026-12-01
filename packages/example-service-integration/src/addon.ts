import {
  BaseAddon,
  integrationInstancesCapability,
  logDestinationCapability,
} from '@dominevo/types/addon'
import {
  type AddonInitResult,
  createEvent,
  errMsg,
  EventCategory,
  type InferProvider,
  type IntegrationInstanceStatus,
  type RecordIntegrationInstances,
} from '@dominevo/types'
import { FakeWebhookDestination } from './fake-webhook.js'
import {
  buildWebhookInstances,
  type InstanceChange,
  WEBHOOK_LEVELS,
  type WebhookBody,
  type WebhookLevel,
  serviceRecordKinds,
} from './instances.js'

export const EXAMPLE_SERVICE_ADDON_ID = 'example-service-integration'

type LogDestination = InferProvider<typeof logDestinationCapability>

/** What delivery needs of one enabled instance. The token is held here only, never logged. */
interface WebhookTarget {
  readonly url: string
  readonly token: string
  readonly minLevel: WebhookLevel
}

function levelRank(level: WebhookLevel): number {
  return WEBHOOK_LEVELS.indexOf(level)
}

/**
 * A `services` integration: no devices, one connection per instance. The operator adds
 * webhook destinations on the Connectivity page; this addon serves their form
 * (`RecordIntegrationInstances`), tests them, and fans log lines out to every enabled one.
 */
export class ExampleServiceIntegrationAddon extends BaseAddon<Record<string, never>> {
  /** The simulated remote. A real addon would hold an HTTP client here. */
  readonly remote = new FakeWebhookDestination()

  private instances: RecordIntegrationInstances<WebhookBody> | null = null
  private targets: ReadonlyMap<string, WebhookTarget> = new Map()
  private statuses: ReadonlyMap<string, IntegrationInstanceStatus> = new Map()
  private knownIds: ReadonlySet<string> = new Set()

  constructor() {
    super({})
  }

  protected async onInitialize(): Promise<AddonInitResult> {
    const records = this.ctx.records
    if (records === undefined)
      throw new Error('example-service-integration: ctx.records is required')
    await records.declare(serviceRecordKinds)
    const instances = buildWebhookInstances(records, {
      webhook: this.remote,
      knownIds: () => this.knownIds,
      statusOf: (id) => this.statuses.get(id),
      storedToken: async (id) => (await this.instances?.getResolved(id))?.token ?? '',
      onChanged: (id, change) => this.apply(id, change),
    })
    this.instances = instances
    for (const item of await instances.listResolved()) await this.apply(item.id, 'updated')
    this.ctx.eventBus.emit(
      createEvent(
        EventCategory.ProviderStarted,
        { type: 'addon', id: this.ctx.id },
        { providerId: EXAMPLE_SERVICE_ADDON_ID, type: 'log-destination' },
      ),
    )
    return {
      providers: [
        { capability: logDestinationCapability, provider: this.buildLogDestination() },
        { capability: integrationInstancesCapability, provider: instances.toProvider() },
      ],
    }
  }

  /**
   * Re-apply one instance from its record. A locked keychain keeps the previous token instead
   * of reconfiguring with an empty one (D49). Never throws into the instances door.
   */
  private async apply(id: string, change: InstanceChange): Promise<void> {
    const known = new Set(this.knownIds)
    const targets = new Map(this.targets)
    const statuses = new Map(this.statuses)
    if (change === 'deleted') {
      known.delete(id)
      targets.delete(id)
      statuses.delete(id)
    } else {
      known.add(id)
      try {
        const read = await this.instances?.readResolved(id)
        if (read === null || read === undefined) {
          targets.delete(id)
        } else if (!read.enabled || (read.body.url ?? '') === '') {
          targets.delete(id)
          statuses.set(id, { state: read.enabled ? 'unknown' : 'off' })
        } else {
          const token =
            read.secrets === 'unavailable'
              ? (targets.get(id)?.token ?? '')
              : (read.body.token ?? '')
          targets.set(id, {
            url: read.body.url ?? '',
            token,
            minLevel: read.body.minLevel ?? 'info',
          })
          if (statuses.get(id)?.state === 'off') statuses.delete(id)
        }
      } catch (err: unknown) {
        this.ctx.logger.warn('webhook instance could not be applied', {
          meta: { integrationId: id, error: errMsg(err) },
        })
      }
    }
    this.knownIds = known
    this.targets = targets
    this.statuses = statuses
  }

  private setStatus(id: string, status: IntegrationInstanceStatus): void {
    this.statuses = new Map(this.statuses).set(id, status)
  }

  private buildLogDestination(): LogDestination {
    return {
      write: async (entry) => {
        const rank = levelRank(entry.level)
        for (const [id, target] of this.targets) {
          if (rank < levelRank(target.minLevel)) continue
          const reply = await this.remote.post(
            target.url,
            target.token,
            JSON.stringify({ level: entry.level, message: entry.message }),
          )
          if (reply.status === 'accepted') {
            this.setStatus(id, { state: 'ok' })
          } else {
            // The refusal names the instance and the reason, never the token.
            this.setStatus(id, { state: 'error', detail: reply.reason })
            this.ctx.logger.warn('webhook refused a log line', {
              meta: { integrationId: id, reason: reply.reason },
            })
          }
        }
      },
      describeRead: async () => ({
        readable: false,
        reason: 'A webhook destination is write-only.',
        filters: {
          deviceId: false,
          addonId: false,
          nodeId: false,
          tags: false,
          level: false,
          text: false,
          timeRange: false,
        },
        retentionDays: null,
      }),
    }
  }
}

export default ExampleServiceIntegrationAddon
