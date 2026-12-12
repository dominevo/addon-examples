import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { logger } from '@dominevo/viewer-kit'
import { COMPACT_KEY, parseCompact, serializeCompact } from './preferences-model.js'

export interface CompactPreference {
  readonly compact: boolean
  readonly setCompact: (next: boolean) => void
}

/**
 * The "compact list" toggle, persisted with the host's async-storage. A binary without that native module
 * makes the `require` throw when the bundle is evaluated (the viewer shows its "could not open" screen
 * for this app only), so the module is the one dependency of this file; a failing read or write after that
 * is logged and the toggle keeps its in-memory value.
 */
export function useCompactPreference(): CompactPreference {
  const [compact, setValue] = useState(false)

  useEffect(() => {
    let alive = true
    AsyncStorage.getItem(COMPACT_KEY).then(
      (stored) => {
        if (alive) setValue(parseCompact(stored))
      },
      (error: unknown) => logger.warn('example-native-app', 'could not read the compact setting', { error: String(error) }),
    )
    return () => {
      alive = false
    }
  }, [])

  const setCompact = useCallback((next: boolean) => {
    setValue(next)
    AsyncStorage.setItem(COMPACT_KEY, serializeCompact(next)).catch((error: unknown) => {
      logger.warn('example-native-app', 'could not save the compact setting', { error: String(error) })
    })
  }, [])

  return { compact, setCompact }
}
