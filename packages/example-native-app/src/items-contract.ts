/**
 * The one shape the addon's route answers and the app reads. It has no import from the framework,
 * so the hub-side route and the phone-side bundle share it without the bundle pulling anything in.
 */

/** One row of the list: what the hub knows about itself, one fact per row. */
export interface StatusItem {
  readonly id: string
  readonly title: string
  readonly value: string
  readonly detail: string
}

export interface StatusPayload {
  readonly items: readonly StatusItem[]
  /** ISO time the hub built the answer. */
  readonly generatedAt: string
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null
}

function toItem(value: unknown): StatusItem | null {
  if (!isRecord(value)) return null
  const { id, title, value: text, detail } = value
  if (typeof id !== 'string' || typeof title !== 'string') return null
  if (typeof text !== 'string' || typeof detail !== 'string') return null
  return { id, title, value: text, detail }
}

/**
 * Reads the route's answer. A body that is not the payload (an HTML error page, an older addon) is
 * `null`, never a half-filled list: the screen then shows its error state.
 */
export function parseStatus(body: unknown): StatusPayload | null {
  if (!isRecord(body) || !Array.isArray(body.items) || typeof body.generatedAt !== 'string') return null
  const items: StatusItem[] = []
  for (const raw of body.items) {
    const item = toItem(raw)
    if (item === null) return null
    items.push(item)
  }
  return { items, generatedAt: body.generatedAt }
}
