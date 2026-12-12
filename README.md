# Dominevo addon examples

Six packages that show how an addon is built, tested, and published. Integrations
have no addon-level settings: each connection is an instance record that the operator
adds on the Connectivity page.

| Package | What it shows |
| --- | --- |
| [`packages/hello-notifier`](packages/hello-notifier) | One addon in one package. `log-destination` provider, destinations as instance records with a keychain token (`defineEntryKind`, `RecordIntegrationInstances`), `ctx.eventBus` + `EventCategory`, `constructor() { super({}) }`. |
| [`packages/example-device-integration`](packages/example-device-integration) | A `devices` integration: typed account record with a secret, test, discovery to adoption, a Gateway as a sibling, `integrationId` on every device, per-device store, and per-device data cleaned by a `device-removal-hook`. |
| [`packages/example-service-integration`](packages/example-service-integration) | A `services` integration: typed webhook connection with a keychain secret, test, and the `log-destination` it provides. |
| [`packages/example-exporter`](packages/example-exporter) | A `device-export` addon with several targets: exposure keyed by instance id, an `addon-action-button` in the instance form, and a per-instance state record. |
| [`packages/example-app-page`](packages/example-app-page) | An app page: a Module Federation page remote plus an `app-source` entry, a route the addon serves with `ctx.dataPlane.serve`, a utilities-only stylesheet (`utilitiesCss`), and an en + it i18n catalog. Library components and tokens only. |
| [`packages/example-native-app`](packages/example-native-app) | A native app inside the viewer shell: an `app-source` `rn-plugin` entry, a React Native bundle built with `dominevo-develop build-rn-plugin`, a `DataList` over a headless table and a pushed detail, a Settings toggle kept with async-storage, a route the addon serves with `ctx.dataPlane.serve`, and an en + it catalog. Requires host modules only. |
| [`packages/example-bundle`](packages/example-bundle) | One package, three addons. Placement, a shared runner group, capabilities, a pip requirements file, and the rest of the manifest keys. |

The matching guide is the docs page `develop/addon-examples`.

## Run

Node 22 or newer.

```bash
npm install
npm run build
npm test
npm run validate
```

`validate` checks the `dominevo` block (`addons[]`, `requires`) against the keys in `@dominevo/types`
and checks each capability name against `KNOWN_CAP_NAMES`. It is the
standalone equivalent of `dominevo develop validate`. That CLI reads a
dominevo/server checkout; this script does not.

## package.json

Both packages are ESM (`"type": "module"`). Names follow
`@dominevo/addon-<name>`. Keywords include `dominevo`, `addon`, and
`dominevo-addon` so a hub search can see them.

| Field | Role |
| --- | --- |
| `main` / `exports` | Point at `dist/`. The hub loads each addon's `dominevo.addons[].entry`, not the package barrel. |
| `files` | What `npm publish` ships: `dist`, `README.md`, `CHANGELOG.md`, plus `assets` and `python` when those exist. The hub shows the README and changelog before install. |
| `engines` | `node >= 22`. |
| `peerDependencies` | `@dominevo/types` — the hub already has it. The builds are `self-contained`: `@dominevo/types`, `@dominevo/sdk` and `zod` are bundled and tree-shaken (`tools/vite-lib.preset.ts`); `dominevo.requires.server` names the oldest server that pins the peer floors. |
| `devDependencies` | The compiler, vite, vitest, and a pinned `@dominevo/types` so `npm test` typechecks. |
| `dominevo` | The manifest. See the bundle README for every key. |
| `scripts.build` | `tsc --noEmit` then `vite build`. |
| `scripts.test` | `vitest run`. |
| `scripts.validate` | The manifest check. |
| `scripts.deploy` | `dominevo deploy .` against a dev hub. The `dominevo` CLI is installed on the operator machine; it is not a dependency of these packages. |

### What the hub provides, and what a bundle may inline

From `tools/build/vite-lib.preset.ts` in dominevo/server:

* Always host-resolved: `@dominevo/system` (and subpaths), `@dominevo/ui-library`, `@dominevo/shm-ring`, and `@dominevo/types/*` subpaths such as `@dominevo/types/node`.
* `framework` builds also leave `@dominevo/types`, `@dominevo/sdk`, `zod`, and `@trpc/server` / `@trpc/client` external. 
* `self-contained` builds (the mode these examples use) inline `@dominevo/types`, `zod`, and `@dominevo/sdk`. They still peer or externalise `@dominevo/system` and `@dominevo/ui-library`. Add those peers when your source imports them.

Do not put secrets in `dependencies`, scripts, or the manifest. A `password` settings field is stored by the keychain.

## Changelog

Each package keeps a `CHANGELOG.md` in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
format, the same as the Dominevo server packages. Write one line per
operator-visible change under `## [Unreleased]`, in a `### Added`,
`### Changed`, `### Fixed` or `### Removed` section. At release, move those
lines under the new version heading (`## [0.2.0] - YYYY-MM-DD`) and leave
`## [Unreleased]` empty. `npm run check:changelog` refuses a release whose
`## [Unreleased]` is empty; the publish workflow runs it first.

## Publish

The hub installs the version behind the npm dist-tag `latest` (the `beta`
channel prefers `beta`, then `latest`). An agent installs the version the
hub is running.

```bash
npm run build
npm run test
npm publish --workspace @dominevo/addon-hello-notifier --access public
npm publish --workspace @dominevo/addon-example-device-integration --access public
npm publish --workspace @dominevo/addon-example-service-integration --access public
npm publish --workspace @dominevo/addon-example-device-export --access public
npm publish --workspace @dominevo/addon-example-app-page --access public
npm publish --workspace @dominevo/addon-example-native-app --access public
npm publish --workspace @dominevo/addon-example-bundle --access public
```

The first publish of a version moves `latest`. To point `latest` at a
version that is already in the registry:

```bash
npm dist-tag add @dominevo/addon-hello-notifier@0.1.0 latest
```

`.github/workflows/publish.yml` is off until `NPM_TOKEN` is wired.

## Install on a hub

After publish, the Addons page (or `dominevo deploy` from a checkout of
this repo) installs the package into the hub's addons directory. The hub
then starts one runner per addon, or one shared runner when `execution.group`
matches. Deploy from a package directory:

```bash
npm run deploy -w @dominevo/addon-hello-notifier
```

These addons are examples. The bundle's `example-exporter` becomes a real log
destination if you install it on a hub.
