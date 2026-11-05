# @camstack/addon-example-device-integration

An integration that brings **devices**: `role: 'devices'`, `mode: 'account'`. Each instance is
one account on a simulated cloud (`FakeCloud`, in memory, no network). The operator adds an
account, discovers its devices, and adopts the ones they want.

| Piece | Where |
| --- | --- |
| One typed record per account, keyed by its integration id | `accounts` kind, `defineEntryKind` (`src/instances.ts`) |
| The password declared a secret by schema type | `.meta({ secret: true })`; the records door keeps it in the keychain |
| Form, minted id (`acc_001`), health, test connection, `onChanged` | `RecordIntegrationInstances` hooks. The test uses the stored password when the form left it untouched |
| `devices` integrations have no `enabled` in the body | the integrations registry owns the switch; the helper refuses a kind that declares one |
| Discovery to adoption | `device-adoption` (`src/adoption.ts`): candidates, `adopt`, `release` |
| The Gateway is a **sibling** of the sensors | the bridge is a `Gateway` candidate; every adopted device is created with parent `null` |
| Every device carries `integrationId` | in its persisted config and in the `create` meta (`InitialDeviceMeta.integrationId`) |
| Per-device settings | `ctx.settings.readDeviceStore` / `writeDeviceStore`: the report interval, and the device link |
| Per-device data and its removal | `readings` records (`deviceRemoval: 'none'`) deleted by `device-removal-hook`, which also catches up from device-manager tombstones (`armRemovalReconcile`) |
| Deleting an account | `onChanged(id, 'deleted')` removes that account's devices, by the explicit change and never because a list came back short |

The password never enters a log line or a record row. A locked keychain (`secrets:
'unavailable'`) keeps the session the addon already had.

`BaseDeviceProvider` supplies the `device-provider` surface; this addon sets
`supportsManualCreation` to false because devices come from adoption.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.
