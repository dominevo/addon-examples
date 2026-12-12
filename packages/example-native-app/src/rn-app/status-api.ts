import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuthHeaders, useHubUrl } from '@dominevo/viewer-kit'
import { parseStatus, type StatusPayload } from '../items-contract.js'

/** The addon's own route (`ctx.dataPlane.serve`, prefix `backend`), below the hub address. */
export const STATUS_PATH = '/addon/example-native-app/backend/items'

export interface StatusState {
  /** `undefined` until the first answer: not-yet-known is never "empty". */
  readonly data: StatusPayload | undefined
  readonly error: string | null
  /** `true` while a pull-to-refresh or a retry is in flight. */
  readonly refreshing: boolean
  readonly reload: () => void
}

/**
 * The list's data: one GET on the addon's route, with the session the viewer already holds. The URL
 * comes from the kit (`useHubUrl`: the hub the viewer is connected to) and the credential from
 * `useAuthHeaders` (it is `undefined` where the platform carries it itself, such as a web cookie).
 * `fetch` is the runtime's own, not a host module.
 */
export function useStatus(): StatusState {
  const hubUrl = useHubUrl()
  const authHeaders = useAuthHeaders()
  const [data, setData] = useState<StatusPayload | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(true)
  const [nonce, setNonce] = useState(0)
  const latest = useRef(0)

  const url = hubUrl(STATUS_PATH)
  const headers = authHeaders(url)

  useEffect(() => {
    const ticket = ++latest.current
    setRefreshing(true)
    fetch(url, headers === undefined ? undefined : { headers })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<unknown>
      })
      .then((body) => {
        if (latest.current !== ticket) return
        const parsed = parseStatus(body)
        if (parsed === null) throw new Error('unexpected answer')
        setData(parsed)
        setError(null)
        setRefreshing(false)
      })
      .catch((err: unknown) => {
        if (latest.current !== ticket) return
        setError(err instanceof Error ? err.message : String(err))
        setRefreshing(false)
      })
    return () => {
      latest.current++
    }
    // `headers` is a new object each render; the URL and the reload counter are what a refetch depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { data, error, refreshing, reload }
}
