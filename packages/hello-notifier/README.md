# @dominevo/addon-hello-notifier

One npm package, one addon (`hello-notifier`). It provides `log-destination`,
the smallest output capability: `write` is the only required method.
`addon-notifiers` registers the same way — `BaseAddon`, `constructor() { super({}) }`,
and `onInitialize` returns `{ providers: [{ capability, provider }] }` —
but `notification-output` has a large admin surface, so this example uses
`log-destination` instead.

There are no addon-level settings. Each destination is an **instance**: one
`destinations` record (`defineEntryKind`), served to the Connectivity page by
`RecordIntegrationInstances` (`role: 'services'`, `instanceMode: 'multiple'`).
`token` is declared a secret by type (`.meta({ secret: true })`) and shown as a
`password` field; the records door keeps it in the keychain, so the row holds a
marker and deleting the row deletes the secret. The sink receives only
`tokenConfigured: boolean` and never logs the secret. An edit applies on the
next line, because the sink reads the instances per write.

`execution.group` is omitted. The runner id is the addon id
(`resolveRunnerId` in `@dominevo/types`, addon.ts:1669-1674).

See the bundle package README for every other manifest key.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.
