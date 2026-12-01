import {
  BaseAddon,
  integrationInstancesCapability,
  logDestinationCapability,
} from '@dominevo/types/addon'
import {
  type AddonInitResult,
  createEvent,
  EventCategory,
  type RecordIntegrationInstances,
} from '@dominevo/types'
import { buildHelloInstances, type HelloDestinationBody, helloRecordKinds } from './instances.js'
import { HELLO_NOTIFIER_ADDON_ID, createHelloLogDestination, type HelloTarget } from './sink.js'

/**
 * One addon, one capability, plus the instances it is configured through. There are no
 * addon-level settings: every destination is a record the operator adds from the
 * Connectivity page. Registration matches addon-notifiers: `BaseAddon`, `super({})`, and a
 * `providers` array whose `capability` is the definition object.
 */
export class HelloNotifierAddon extends BaseAddon<Record<string, never>> {
  private instances: RecordIntegrationInstances<HelloDestinationBody> | null = null

  constructor() {
    super({})
  }

  protected async onInitialize(): Promise<AddonInitResult> {
    const records = this.ctx.records
    if (records === undefined) throw new Error('hello-notifier: ctx.records is required')
    await records.declare(helloRecordKinds)
    const instances = buildHelloInstances(records)
    this.instances = instances
    const provider = createHelloLogDestination({
      targets: () => this.enabledTargets(),
      logger: this.ctx.logger.child('log-destination'),
    })
    this.ctx.eventBus.emit(
      createEvent(
        EventCategory.ProviderStarted,
        { type: 'addon', id: this.ctx.id },
        { providerId: HELLO_NOTIFIER_ADDON_ID, type: 'log-destination' },
      ),
    )
    this.ctx.logger.info('hello-notifier ready')
    return {
      providers: [
        { capability: logDestinationCapability, provider },
        { capability: integrationInstancesCapability, provider: instances.toProvider() },
      ],
    }
  }

  private async enabledTargets(): Promise<readonly HelloTarget[]> {
    if (this.instances === null) return []
    const resolved = await this.instances.listResolved()
    return resolved
      .filter((item) => item.enabled && (item.body.endpoint ?? '') !== '')
      .map((item) => ({
        id: item.id,
        endpoint: item.body.endpoint ?? '',
        tokenConfigured: (item.body.token ?? '') !== '',
      }))
  }
}

export default HelloNotifierAddon
