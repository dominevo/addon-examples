/**
 * The page as an app in the shell drawer (`app-source`, D1096). The label is an
 * i18n key (catalog `i18n/<lang>.json`) with an English fallback.
 */
import type { AppDeclaration } from '@dominevo/types'

export const APP_ID = 'example-app-page'

export function buildApp(): AppDeclaration {
  return {
    id: APP_ID,
    label: { key: 'apps.example-app-page', fallback: 'Example App Page' },
    icon: { kind: 'glyph', name: 'layout-dashboard' },
    entry: { kind: 'addon-page', pageId: APP_ID },
    reach: { kind: 'hub' },
    adminOnly: true,
    nav: [
      {
        id: APP_ID,
        label: null,
        items: [
          {
            id: APP_ID,
            label: { key: 'apps.example-app-page', fallback: 'Example App Page' },
            icon: 'layout-dashboard',
            path: '/addon/example-app-page',
          },
        ],
      },
    ],
    takesSharedSearch: false,
    settings: null,
  }
}
