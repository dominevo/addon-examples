# @camstack/addon-example-device-export

An **exporter**: `device-export` plus `integration-instances`, `instanceMode: 'multiple'`.
Each instance is a named export target (`exp_001`, `exp_002`, ...) with its own exposure list.
The remote side is `FakeBroker` (in memory, no network), so the example runs anywhere.

| Piece | Where |
| --- | --- |
| One record per target, minted id, form | `targets` kind and `RecordIntegrationInstances` hooks (`src/records.ts`, `src/instances.ts`) |
| Exposure keyed by instance id | `exposures` kind, row id `<instance>:<device>`, indexed on `instance`; every `device-export` read and write takes `instanceId` (`src/addon.ts`) |
| An action in the instance form | `addon-action-button` with `paramsStatic: { instanceId }`, shown only once the target is saved; handled by the `pushNow` custom action (`src/custom-actions.ts`) |
| State that is not configuration | `export-state` kind, one row per target (last push, message count), never a field of the target |
| Clean-up | deleting a target removes its exposures and its state; other targets are untouched |
| An unknown instance | refused with `ExportInstanceUnknownError` (`export-instance-unknown`), never answered empty |

There are no addon-level settings: the operator adds targets on the Connectivity page.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.
