# Example native app

An addon that ships a React Native app into the Dominevo viewer shell. The app is not part of
the viewer binary: the addon declares it with an `app-source` entry, the hub serves the bundle,
and the viewer downloads, checks, evaluates and mounts it.

What it shows:

- `src/app-source.ts` - the declaration: `entry: { kind: 'rn-plugin', native, web, hostApi, version }`.
  It returns `[]` while the bundle is not built. `version` is the package version plus a hash
  of the bundles: it is the viewer's cache key.
- `src/rn-app/` - the app. `AppSections` draws two sections (Status, About) and the Settings entry
  the kit appends. Status is the kit's `DataList` over a headless table (`status-table.ts`, from
  `@dominevo/ui-library/headless`, bundled into the app): search and sort come with it, rows are
  `DataListRow`, and a row opens a pushed detail screen that hides the section bar and answers Back.
  `DataList` owns the scroll, so there is no pull-to-refresh: the toolbar's refresh action reloads.
  About shows what the kit tells the app about where it runs. Settings holds a toggle persisted with
  async-storage. The strings are an en + it catalog picked from the viewer's language.
- `src/status-route.ts` - one route served with `ctx.dataPlane.serve` (`access: 'authenticated'`),
  read by the app through `useHubUrl` and `useAuthHeaders`. A failed read is an error with Retry,
  never an empty list.
- `src/__tests__/bundle.spec.ts` - builds the bundle, evaluates it against a fake host `require`
  that provides only the host modules, and proves a withheld module fails the way a viewer does.

Rules the app follows: it requires only host modules (`react`, `react-native`,
`@dominevo/viewer-kit`, `@react-native-async-storage/async-storage`, ...), declares the lowest
`hostApi` that has what it uses (4, for `AppSections`), uses theme tokens from `useKitTheme()`
and never a hex value.

## Build and test

```bash
npm run build      # typecheck, server bundle, then the app bundles with dominevo-develop build-rn-plugin
npm test
npm run validate   # from the repository root tooling: manifests
dominevo deploy .  # to a dev hub
```

Note: the `@dominevo/develop` dev dependency is a local `file:` reference until the release that
ships the `build-rn-plugin` command is published; switch it to the published range then.

Full mechanism, module table and refusal paths: the architecture page "Native apps in the viewer
shell" in the server repository, and the public guide "Build a native app for the viewer".
