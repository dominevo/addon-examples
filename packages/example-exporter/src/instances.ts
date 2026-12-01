import { RecordIntegrationInstances } from '@dominevo/types/addon'
import {
  type ConfigUISchema,
  type IntegrationInstanceStatus,
  type RecordsAccess,
} from '@dominevo/types'
import { EXAMPLE_EXPORT_ADDON_ID } from './ids.js'
import { type TargetBody, targetKind } from './records.js'

/** What happened to an instance when `onChanged` runs (`@dominevo/types` does not export the union). */
export type InstanceChange = 'created' | 'updated' | 'enabled' | 'deleted'

/** The next free `exp_NNN` id, given the ids that exist. */
export function nextTargetId(existing: ReadonlySet<string>): string {
  for (let n = 1; ; n++) {
    const id = `exp_${String(n).padStart(3, '0')}`
    if (!existing.has(id)) return id
  }
}

/**
 * The form of one target. The action button needs the instance id, so it exists only once the
 * record does (`id !== null`): a draft that was never saved has nothing to push.
 */
export function buildTargetForm(id: string | null): ConfigUISchema {
  return {
    sections: [
      {
        id: 'target',
        title: 'Target',
        columns: 1,
        fields: [
          {
            type: 'text',
            key: 'topicPrefix',
            label: 'Topic prefix',
            description: 'Every published message of this target starts with it.',
            placeholder: 'camstack/home',
          },
        ],
      },
      ...(id === null
        ? []
        : [
            {
              id: 'actions',
              title: 'Actions',
              fields: [
                {
                  type: 'addon-action-button' as const,
                  key: '__push-now',
                  label: 'Push now',
                  description: 'Publishes the exposed devices of this target immediately.',
                  addonId: EXAMPLE_EXPORT_ADDON_ID,
                  action: 'pushNow',
                  buttonLabel: 'Push',
                  variant: 'primary' as const,
                  paramsStatic: { instanceId: id },
                  confirmMessage: 'Publish the exposed devices of this target now?',
                },
              ],
            },
          ]),
    ],
  }
}

export interface TargetInstanceDeps {
  readonly knownIds: () => ReadonlySet<string>
  readonly statusOf: (id: string) => IntegrationInstanceStatus | undefined
  readonly onChanged: (id: string, change: InstanceChange) => Promise<void>
}

export function buildTargetInstances(
  records: Pick<RecordsAccess, 'kind' | 'owner'>,
  deps: TargetInstanceDeps,
): RecordIntegrationInstances<TargetBody> {
  return new RecordIntegrationInstances<TargetBody>(records, targetKind, {
    description: {
      role: 'services',
      instanceMode: 'multiple',
      kind: 'export-target',
      canTest: false,
      kinds: [{ id: 'export-target', label: 'Export target', functionCap: 'device-export' }],
    },
    formSchema: (id) => buildTargetForm(id),
    initialBody: (name): TargetBody => ({ name, topicPrefix: 'camstack' }),
    mintId: () => nextTargetId(deps.knownIds()),
    configured: (body) => (body.topicPrefix ?? '') !== '',
    health: (_body, id) => {
      const status = deps.statusOf(id)
      return status === undefined ? {} : { status }
    },
    onChanged: deps.onChanged,
  })
}
