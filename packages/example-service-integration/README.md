# @camstack/addon-example-service-integration

An integration that brings **no devices**: `role: 'services'`. Each instance is a
typed connection to a webhook destination, and the addon provides `log-destination`
on top of it. The remote side is `FakeWebhookDestination` (in memory, no network), so
the example runs anywhere.

What it shows:

| Piece | Where |
| --- | --- |
| One record per instance, keyed by its integration id | `webhooks` kind, `defineEntryKind` (`src/instances.ts`) |
| A secret declared by schema type, kept in the keychain | `token: z.string().optional().meta({ secret: true })` and a `password` form field |
| The form, the minted id, the health word | `formSchema`, `mintId` (`wh_001`, ...), `health` hooks of `RecordIntegrationInstances` |
| Test connection with unsaved values | `test`: an untouched token field arrives as the redaction token, so the stored secret stands in |
| Runtime applied from the record, no respawn | `onChanged` re-reads `readResolved(id)`; a locked keychain keeps the previous token |
| The capability it provides | `log-destination`, fanning each line out to every enabled instance at or above its `minLevel` |

There are no addon-level settings. The operator adds destinations on the Connectivity
page; `instanceMode: 'multiple'` and the `integration-instances` capability in the
manifest are what put the addon there.

The token never enters a log line: a refused delivery names the instance and the reason
(`bad-token`), nothing else.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.
