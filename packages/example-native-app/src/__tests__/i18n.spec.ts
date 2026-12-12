import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EN, IT, translatorFor } from '../rn-app/i18n/index.js'
import { COMPACT_KEY, parseCompact, serializeCompact } from '../rn-app/preferences-model.js'

function keysOf(file: string): string[] {
  const parsed: unknown = JSON.parse(readFileSync(new URL(`../../i18n/${file}`, import.meta.url), 'utf8'))
  if (typeof parsed !== 'object' || parsed === null) throw new Error('not a catalog')
  return Object.keys(parsed).sort()
}

describe('catalogs', () => {
  it('the app has the same keys in English and Italian', () => {
    expect(Object.keys(IT.strings).sort()).toEqual(Object.keys(EN.strings).sort())
  })

  it('the manifest catalogs have the same keys in both languages', () => {
    expect(keysOf('it.json')).toEqual(keysOf('en.json'))
  })

  it('a language without a catalog reads English; a missing key reads as the key', () => {
    expect(translatorFor('de')('app.sections.status')).toBe('Status')
    expect(translatorFor('it')('app.sections.status')).toBe('Stato')
    expect(translatorFor('it')('app.nope')).toBe('app.nope')
    expect(translatorFor('en')('app.status.subtitle', { time: '10:00' })).toBe('Updated 10:00')
  })
})

describe('the persisted setting', () => {
  it('round-trips through the stored text and defaults to off', () => {
    expect(parseCompact(serializeCompact(true))).toBe(true)
    expect(parseCompact(serializeCompact(false))).toBe(false)
    expect(parseCompact(null)).toBe(false)
    expect(parseCompact('yes')).toBe(false)
  })

  it('is keyed by the app id, because the store is shared by every plugin', () => {
    expect(COMPACT_KEY.startsWith('example-native-app:')).toBe(true)
  })
})
