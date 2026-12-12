import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DataPlaneHandler } from '@dominevo/types'
import type { StatusPayload } from './items-contract.js'

/** What the route reads from the process; a spec hands in fixed values. */
export interface StatusSnapshot {
  readonly nodeId: string
  readonly platform: string
  readonly uptimeSeconds: number
  readonly rssBytes: number
  readonly now: Date
}

/** Pure part of the route: the rows the app lists. */
export function buildStatus(snapshot: StatusSnapshot): StatusPayload {
  const minutes = Math.floor(snapshot.uptimeSeconds / 60)
  const rssMb = Math.round(snapshot.rssBytes / (1024 * 1024))
  return {
    generatedAt: snapshot.now.toISOString(),
    items: [
      { id: 'node', title: 'Node', value: snapshot.nodeId, detail: `This addon runs on node ${snapshot.nodeId}.` },
      { id: 'platform', title: 'Platform', value: snapshot.platform, detail: `The operating system of that node: ${snapshot.platform}.` },
      { id: 'uptime', title: 'Uptime', value: `${minutes} min`, detail: `The addon's process has been running for ${minutes} minutes.` },
      { id: 'memory', title: 'Memory', value: `${rssMb} MB`, detail: `Resident memory of the addon's process: ${rssMb} MB.` },
    ],
  }
}

/** The path below the route's prefix, without a query string. */
function subPath(req: IncomingMessage): string {
  return (req.url ?? '').split('?')[0] ?? ''
}

/**
 * The data-plane handler for `GET /addon/example-native-app/backend/items`. The hub has already
 * authenticated the caller (`access: 'authenticated'`); the phone sends the same session it uses for
 * every other call (`useAuthHeaders` in the app).
 */
export function statusHandler(nodeId: string, clock: () => Date = () => new Date()): DataPlaneHandler {
  return (req: IncomingMessage, res: ServerResponse): void => {
    if (req.method !== 'GET' || !subPath(req).endsWith('/items')) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'not-found' }))
      return
    }
    const body = buildStatus({
      nodeId,
      platform: process.platform,
      uptimeSeconds: process.uptime(),
      rssBytes: process.memoryUsage.rss(),
      now: clock(),
    })
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
}
