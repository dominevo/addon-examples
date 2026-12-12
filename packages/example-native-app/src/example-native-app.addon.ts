/**
 * Example Native App: an addon that ships a React Native app into the viewer shell.
 *
 * - `app-source` declares the app (`src/app-source.ts`): an `rn-plugin` entry pointing at the bundles
 *   `npm run build:app` writes to `dist/rn-app/`. The hub serves them; the viewer runs them.
 * - `ctx.dataPlane.serve` answers `GET /addon/example-native-app/backend/items` from this process,
 *   behind the hub's own authentication. The app's list reads it (`src/rn-app/status-api.ts`).
 * - The app itself is `src/rn-app/`: it imports only what the viewer provides (`docs/architecture/native-apps.md`
 *   in the server repository lists the modules).
 */
import { fileURLToPath } from 'node:url'
import { BaseAddon, appSourceCapability, type ProviderRegistration } from '@dominevo/types/addon'
import type { IAppSourceProvider } from '@dominevo/types'
import { buildApp } from './app-source.js'
import { readPluginVersion } from './plugin-version.js'
import { statusHandler } from './status-route.js'

/** URL namespace of the route: `/addon/example-native-app/backend/*`. */
export const BACKEND_PREFIX = 'backend'

/** The package root (`dist/..`). The build is ESM, where `__dirname` does not exist. */
const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url))

export class ExampleNativeAppAddon extends BaseAddon<Record<string, never>> {
  constructor() {
    // Without `super({})` the addon dies at start while the hub still lists it as running.
    super({})
  }

  protected async onInitialize(): Promise<ProviderRegistration[]> {
    const version = readPluginVersion(PACKAGE_DIR)
    if (version === null) {
      this.ctx.logger.warn('the app bundles are not built (run `npm run build:app`): no app is declared')
    }
    const apps: IAppSourceProvider = { listApps: async () => buildApp(readPluginVersion(PACKAGE_DIR)) }

    // `ctx.dataPlane` is absent when the addon is loaded in isolation (tests, tooling).
    await this.ctx.dataPlane?.serve({
      prefix: BACKEND_PREFIX,
      access: 'authenticated',
      handler: statusHandler(this.ctx.kernel.localNodeId ?? 'unknown'),
    })

    this.ctx.logger.info('Example Native App addon initialized')
    return [{ capability: appSourceCapability, provider: apps }]
  }
}

export default ExampleNativeAppAddon
