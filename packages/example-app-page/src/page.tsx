/// <reference types="vite/client" />
import { useCallback, useEffect, useState } from 'react'
import {
  type AddonPageProps,
  Badge,
  Button,
  Card,
  EmptyState,
  PageShell,
  mountAddonPage,
} from '@dominevo/ui-library'
import { useT } from './i18n/index.js'
import type { InfoPayload } from './info-route.js'

/** The route the addon serves with `ctx.dataPlane.serve` (see `info-route.ts`). */
const INFO_URL = '/addon/example-app-page/backend/info'

type Loaded =
  | { readonly state: 'loading' }
  | { readonly state: 'ready'; readonly info: InfoPayload }
  | { readonly state: 'failed' }

function isInfo(value: unknown): value is InfoPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'nodeId' in value &&
    typeof value.nodeId === 'string' &&
    'serverTime' in value &&
    typeof value.serverTime === 'string'
  )
}

async function fetchInfo(): Promise<Loaded> {
  try {
    // Same origin as the admin UI: the session cookie authenticates the call.
    const response = await fetch(INFO_URL, { credentials: 'same-origin' })
    if (!response.ok) return { state: 'failed' }
    const body: unknown = await response.json()
    return isInfo(body) ? { state: 'ready', info: body } : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

/**
 * Example App Page — a federated addon page. The host mounts the default export.
 * Only library components and theme tokens are used: no hex colour, no palette
 * class, no inline style. The library classes bring the look.
 */
export default function ExampleAppPagePage(_props: AddonPageProps) {
  const { t } = useT()
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })

  const load = useCallback(async () => {
    setLoaded({ state: 'loading' })
    setLoaded(await fetchInfo())
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <PageShell
      title={t('page.title')}
      subtitle={t('page.subtitle')}
      actions={
        <Button variant="secondary" onClick={() => void load()}>
          {t('page.refresh')}
        </Button>
      }
    >
      {loaded.state === 'failed' ? (
        <EmptyState title={t('page.errorTitle')} description={t('page.errorHint')} />
      ) : (
        <Card variant="bordered" className="flex flex-col gap-2 p-4">
          {loaded.state === 'loading' ? (
            <span>{t('page.loading')}</span>
          ) : (
            <>
              <Badge>{t('page.ok')}</Badge>
              <span>
                {t('page.node')}: {loaded.info.nodeId}
              </span>
              <span>
                {t('page.serverTime')}: {loaded.info.serverTime}
              </span>
            </>
          )}
        </Card>
      )}
    </PageShell>
  )
}

if (import.meta.env?.DEV && document.getElementById('root')) {
  // i18n-ignore: dev-only standalone shell, never shown in the hub
  mountAddonPage(ExampleAppPagePage, { title: 'Example App Page' })
}
