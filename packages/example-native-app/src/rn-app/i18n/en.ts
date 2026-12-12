import type { AppCatalog } from './translate.js'

/** The app's English strings. Every key exists in `it.ts` too (a spec keeps the two equal). */
export const EN: AppCatalog = {
  locale: 'en',
  strings: {
    'app.sections.status': 'Status',
    'app.sections.about': 'About',
    'app.status.title': 'Hub status',
    'app.status.subtitle': 'Updated {{time}}',
    'app.status.refresh': 'Refresh',
    'app.status.loadFailed': 'Could not load the status',
    'app.status.retry': 'Try again',
    'app.status.emptyTitle': 'Nothing to show',
    'app.status.emptyBody': 'The addon answered with no rows.',
    'app.status.columnTitle': 'Fact',
    'app.status.columnValue': 'Value',
    'app.status.search': 'Search',
    'app.status.noMatch': 'No row matches.',
    'app.detail.back': 'Back',
    'app.detail.value': 'Value',
    'app.about.hub': 'Hub address',
    'app.about.language': 'Language',
    'app.about.theme': 'Theme',
    'app.settings.title': 'Settings',
    'app.settings.compact': 'Compact list',
    'app.settings.compactHint': 'Shows one line per row. Kept on this device.',
  },
}
