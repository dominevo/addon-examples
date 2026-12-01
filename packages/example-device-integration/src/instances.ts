import { defineEntryKind, entryBody, RecordIntegrationInstances } from '@dominevo/types/addon'
import {
  type ConfigUISchema,
  type IntegrationInstanceStatus,
  type IntegrationTestConnectionResult,
  type RecordsAccess,
  REDACTED_SECRET,
} from '@dominevo/types'
import { z } from 'zod'
import { CLOUD_REGIONS, type CloudRegion, type FakeCloud } from './fake-cloud.js'

/** What happened to an instance when `onChanged` runs (`@dominevo/types` does not export the union). */
export type InstanceChange = 'created' | 'updated' | 'enabled' | 'deleted'

/**
 * One cloud account per record, keyed by its integration id. The password is a secret by TYPE;
 * the records door keeps it in the keychain. The body has NO `enabled`: for a `devices`
 * integration the integrations registry owns the on/off switch, and the helper refuses a kind
 * that declares one. The Gateway device is not part of the record: it is a device of the
 * integration, adopted from it.
 */
export const cloudAccountKind = defineEntryKind('accounts', {
  title: 'Cloud accounts',
  schema: entryBody({
    username: z.string().optional(),
    password: z.string().optional().meta({ secret: true }),
    region: z.enum(CLOUD_REGIONS).optional(),
  }),
  writeTrigger: 'an operator adds, edits or removes a cloud account',
})
export type CloudAccountBody = z.infer<typeof cloudAccountKind.schema>

export const deviceRecordKinds = { accounts: cloudAccountKind } as const

export function buildAccountForm(): ConfigUISchema {
  return {
    sections: [
      {
        id: 'account',
        title: 'Account',
        columns: 1,
        fields: [
          { type: 'text', key: 'username', label: 'User name', required: true },
          {
            type: 'password',
            key: 'password',
            label: 'Password',
            description: 'Keychain secret. Leave it untouched to keep the stored value.',
            showToggle: true,
          },
          {
            type: 'select',
            key: 'region',
            label: 'Region',
            default: 'eu',
            options: CLOUD_REGIONS.map((region) => ({ value: region, label: region })),
          },
        ],
      },
    ],
  }
}

export function nextAccountId(existing: ReadonlySet<string>): string {
  for (let n = 1; ; n++) {
    const id = `acc_${String(n).padStart(3, '0')}`
    if (!existing.has(id)) return id
  }
}

export function regionOf(value: unknown): CloudRegion {
  return CLOUD_REGIONS.find((region) => region === value) ?? 'eu'
}

export interface AccountInstanceDeps {
  readonly cloud: FakeCloud
  readonly knownIds: () => ReadonlySet<string>
  readonly statusOf: (id: string) => IntegrationInstanceStatus | undefined
  readonly storedPassword: (id: string) => Promise<string>
  readonly onChanged: (id: string, change: InstanceChange) => Promise<void>
}

function formString(values: Readonly<Record<string, unknown>>, key: string): string {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

export function buildAccountInstances(
  records: Pick<RecordsAccess, 'kind' | 'owner'>,
  deps: AccountInstanceDeps,
): RecordIntegrationInstances<CloudAccountBody> {
  return new RecordIntegrationInstances<CloudAccountBody>(records, cloudAccountKind, {
    description: {
      role: 'devices',
      discovery: { mode: 'account', scopedToInstance: true },
      instanceMode: 'multiple',
      kind: 'account',
      canTest: true,
      kinds: [{ id: 'account', label: 'Cloud account', functionCap: 'device-provider' }],
    },
    formSchema: () => buildAccountForm(),
    initialBody: (name): CloudAccountBody => ({ name, region: 'eu' }),
    mintId: () => nextAccountId(deps.knownIds()),
    configured: (body) => (body.username ?? '') !== '' && (body.password ?? '') !== '',
    health: (_body, id) => {
      const status = deps.statusOf(id)
      return status === undefined ? {} : { status }
    },
    onChanged: deps.onChanged,
    test: async ({ id, values }): Promise<IntegrationTestConnectionResult> => {
      const typed = formString(values, 'password')
      const password =
        typed !== '' && typed !== REDACTED_SECRET
          ? typed
          : id === null
            ? ''
            : await deps.storedPassword(id)
      const login = await deps.cloud.login(
        formString(values, 'username'),
        password,
        regionOf(values['region']),
      )
      return login.ok
        ? { success: true, status: 'validated' }
        : { success: false, status: 'rejected', error: 'The cloud refused these credentials' }
    },
  })
}
