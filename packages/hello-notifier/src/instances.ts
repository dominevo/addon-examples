import { defineEntryKind, entryBody, RecordIntegrationInstances } from '@dominevo/types/addon'
import { type ConfigUISchema, type RecordsAccess } from '@dominevo/types'
import { z } from 'zod'

/**
 * One destination is one `destinations` record, keyed by its integration id. The token is
 * declared a secret by TYPE (`.meta({ secret: true })`): the records door keeps it in the
 * keychain, the row holds only a marker, and deleting the row deletes the secret.
 */
export const helloDestinationKind = defineEntryKind('destinations', {
  title: 'Hello destinations',
  schema: entryBody({
    endpoint: z.string().optional(),
    token: z.string().optional().meta({ secret: true }),
    enabled: z.boolean().optional(),
  }),
  writeTrigger: 'an operator adds, edits, switches or removes a destination',
})
export type HelloDestinationBody = z.infer<typeof helloDestinationKind.schema>

/** Every record kind this addon declares, keyed by its name. */
export const helloRecordKinds = { destinations: helloDestinationKind } as const

export const HELLO_DESTINATION_FORM: ConfigUISchema = {
  sections: [
    {
      id: 'delivery',
      title: 'Delivery',
      fields: [
        {
          type: 'text',
          key: 'endpoint',
          label: 'Endpoint',
          description: 'Recorded next to each accepted line. This example does not call it.',
        },
        {
          type: 'password',
          key: 'token',
          label: 'Token',
          description: 'Keychain secret. The addon never logs this value.',
          showToggle: true,
        },
      ],
    },
  ],
}

export function buildHelloInstances(
  records: Pick<RecordsAccess, 'kind' | 'owner'>,
): RecordIntegrationInstances<HelloDestinationBody> {
  return new RecordIntegrationInstances<HelloDestinationBody>(records, helloDestinationKind, {
    description: {
      role: 'services',
      instanceMode: 'multiple',
      kind: 'destination',
      canTest: false,
      // One kind, named after the capability it configures (D1013).
      kinds: [{ id: 'destination', label: 'Log destination', functionCap: 'log-destination' }],
    },
    formSchema: () => HELLO_DESTINATION_FORM,
    initialBody: (name): HelloDestinationBody => ({ name }),
    mintId: ({ name }) => `hello_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    configured: (body) => (body.endpoint ?? '') !== '',
  })
}
