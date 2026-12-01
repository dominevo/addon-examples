import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DataPlaneHandler } from '@dominevo/types'

/** What `GET /addon/example-app-page/backend/info` answers, and what the page renders. */
export interface InfoPayload {
  readonly nodeId: string
  readonly serverTime: string
}

/** Pure part of the route, so a spec reads it without an HTTP socket. */
export function buildInfo(nodeId: string, now: Date): InfoPayload {
  return { nodeId, serverTime: now.toISOString() }
}

/**
 * The data-plane handler. It receives the real Node request and response, so a
 * route can stream or honour `Range`; this one just writes a small JSON body.
 * The hub has already authenticated the caller (`access: 'authenticated'`).
 */
export function infoHandler(nodeId: string): DataPlaneHandler {
  return (req: IncomingMessage, res: ServerResponse): void => {
    const path = (req.url ?? '').split('?')[0] ?? ''
    // The hub forwards the path below the prefix. `endsWith` is deliberately loose for this
    // example (it also accepts the full path); a real route would match its paths exactly.
    if (req.method !== 'GET' || !path.endsWith('/info')) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'not-found' }))
      return
    }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(buildInfo(nodeId, new Date())))
  }
}
