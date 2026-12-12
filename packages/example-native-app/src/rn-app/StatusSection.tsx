import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { DataListRow, EmptyState, ScreenToolbar, SkeletonBox, useKitLanguage, useKitTheme, type KitHeaderAction } from '@dominevo/viewer-kit'
import { ItemDetail } from './ItemDetail.js'
import { useCompactPreference } from './preferences.js'
import { useStatus } from './status-api.js'
import { useAppT } from './use-t.js'

/** The Status section: a list that refreshes by pull or by the toolbar action, and a pushed detail screen. */
export function StatusSection(): React.JSX.Element {
  const t = useAppT()
  const { resolved } = useKitLanguage()
  const { colors, spacing } = useKitTheme()
  const status = useStatus()
  const { compact } = useCompactPreference()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const selected = status.data?.items.find((item) => item.id === selectedId)
  const actions = useMemo<readonly KitHeaderAction[]>(
    () => [{ id: 'refresh', icon: 'refresh', label: t('app.status.refresh'), onPress: status.reload }],
    [t, status.reload],
  )

  if (selected !== undefined) return <ItemDetail item={selected} onBack={() => setSelectedId(null)} />

  const time = status.data === undefined ? '' : new Date(status.data.generatedAt).toLocaleTimeString(resolved)
  const body = ((): React.JSX.Element => {
    if (status.data === undefined && status.error !== null) {
      return (
        <EmptyState tone="danger" icon="alert" title={t('app.status.loadFailed')} body={status.error} action={{ label: t('app.status.retry'), onPress: status.reload }} />
      )
    }
    if (status.data === undefined) return <SkeletonBox style={{ height: 160, borderRadius: 8 }} />
    if (status.data.items.length === 0) return <EmptyState icon="inbox" title={t('app.status.emptyTitle')} body={t('app.status.emptyBody')} />
    return (
      <View style={{ gap: spacing.md }}>
        {status.data.items.map((item) => (
          <DataListRow
            key={item.id}
            testID={`status-row-${item.id}`}
            title={item.title}
            {...(compact ? {} : { subtitle: item.detail })}
            values={[item.value]}
            onPress={() => setSelectedId(item.id)}
          />
        ))}
      </View>
    )
  })()

  return (
    <View style={styles.fill}>
      <ScreenToolbar title={t('app.status.title')} {...(time === '' ? {} : { subtitle: t('app.status.subtitle', { time }) })} actions={actions} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.xl }}
        refreshControl={<RefreshControl refreshing={status.refreshing} onRefresh={status.reload} tintColor={colors.primary} />}
      >
        {body}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
