/**
 * Example App Page: an addon that adds ONE page and ONE app to the admin shell,
 * and answers the one route that page calls.
 *
 * Four pieces, each in one place:
 *
 * - `PAGES` mirrors the manifest `pages[]` entry. The `addon-pages-source`
 *   capability hands it to the shell, which mounts the page remote
 *   (`dist/remoteEntry.js`, built by `vite.page.config.ts`).
 * - `app-source` offers the same page as an app in the shell drawer (D1096).
 * - `ctx.dataPlane.serve` answers `GET /addon/example-app-page/backend/info`
 *   from this process, behind the hub's own authentication. Use `proxy` instead
 *   when the data lives in a backend you run elsewhere (D1115).
 * - The page reads that route; see `src/page.tsx`.
 */
import {
  BaseAddon,
  addonPagesSourceCapability,
  appSourceCapability,
  type ProviderRegistration,
} from '@dominevo/types/addon'
import type { AddonPageDeclaration, IAddonPageProvider, IAppSourceProvider } from '@dominevo/types'
import { buildApp } from './app-source.js'
import { infoHandler } from './info-route.js'

/** URL namespace of the route: `/addon/example-app-page/backend/*`. */
export const BACKEND_PREFIX = 'backend'

export const PAGES: readonly AddonPageDeclaration[] = [
  {
    id: 'example-app-page',
    label: 'Example App Page',
    icon: 'layout-dashboard',
    path: '/addon/example-app-page',
    remoteName: 'addon_example_app_page_page',
    bundle: 'remoteEntry.js',
    section: 'administration',
    // D1116: a page outside the admin-ui Tailwind scan ships its own utilities-only stylesheet.
    utilitiesCss: 'dist/page.utilities.css',
  },
]

export class ExampleAppPageAddon extends BaseAddon<Record<string, never>> {
  constructor() {
    // Without `super({})` the addon dies at start while the hub still lists it as running.
    super({})
  }

  protected async onInitialize(): Promise<ProviderRegistration[]> {
    const pages: IAddonPageProvider = { id: 'example-app-page', listPages: () => PAGES }
    const apps: IAppSourceProvider = { listApps: async () => [buildApp()] }

    // `ctx.dataPlane` is absent when the addon is loaded in isolation (tests, tooling).
    await this.ctx.dataPlane?.serve({
      prefix: BACKEND_PREFIX,
      access: 'authenticated',
      handler: infoHandler(this.ctx.kernel.localNodeId ?? 'unknown'),
    })

    this.ctx.logger.info('Example App Page addon initialized')
    return [
      { capability: addonPagesSourceCapability, provider: pages },
      { capability: appSourceCapability, provider: apps },
    ]
  }
}

export default ExampleAppPageAddon
