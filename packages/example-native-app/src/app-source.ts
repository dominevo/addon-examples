/**
 * The app in the viewer shell (`app-source`). The entry is an `rn-plugin`: the viewer downloads the two
 * bundles from `/api/addon-assets/<addonId>/<asset>`, checks `hostApi` against its own, and mounts the
 * bundle's default export. The label is an i18n key (catalog `i18n/<lang>.json`) with an English fallback.
 */
import type { AppDeclaration } from '@dominevo/types'
import { PLUGIN_NATIVE_ASSET, PLUGIN_WEB_ASSET } from './plugin-version.js'

export const APP_ID = 'example-native-app'
/** The host API the bundle is built against: the `hostApi` its `rn-app/index.tsx` exports. */
export const PLUGIN_HOST_API = 4

/** `version` is the build's cache key (`readPluginVersion`); `null` (not built) declares no app. */
export function buildApp(version: string | null): readonly AppDeclaration[] {
  if (version === null) return []
  return [
    {
      id: APP_ID,
      label: { key: 'example-native-app:apps.exampleNativeApp', fallback: 'Example Native App' },
      icon: { kind: 'glyph', name: 'layers' },
      entry: {
        kind: 'rn-plugin',
        native: PLUGIN_NATIVE_ASSET,
        web: PLUGIN_WEB_ASSET,
        hostApi: PLUGIN_HOST_API,
        version,
      },
      reach: { kind: 'hub' },
      adminOnly: false,
      nav: [],
      takesSharedSearch: false,
      settings: null,
    },
  ]
}
