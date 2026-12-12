/** The pure half of the setting: no host module, so a spec imports it without a viewer. */
/** The one device-local setting. The key carries the app id: the store is shared by every plugin. */
export const COMPACT_KEY = 'example-native-app:compact'

/** What is stored is the text `'1'` or `'0'`; anything else (never written, a foreign value) is the default, off. */
export function parseCompact(stored: string | null): boolean {
  return stored === '1'
}

export function serializeCompact(compact: boolean): string {
  return compact ? '1' : '0'
}
