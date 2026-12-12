import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { DataList, DataListRow, ScreenToolbar, useKitLanguage, type KitHeaderAction } from '@dominevo/viewer-kit'
import { useDataTable } from '@dominevo/ui-library/headless'
import type { StatusItem } from '../items-contract.js'
import { ItemDetail } from './ItemDetail.js'
import { useCompactPreference } from './preferences.js'
import { useStatus } from './status-api.js'
import { buildStatusTable, STATUS_COLUMN_TITLE, STATUS_COLUMN_VALUE } from './status-table.js'
import { useAppT } from './use-t.js'

const NO_ITEMS: readonly StatusItem[] = []

/**
 * The Status section: the kit's `DataList` over a headless table (search and sort come with it), refreshed
 * from the toolbar action, with a pushed detail screen. `DataList` owns the scroll, so there is no pull to
 * refresh here: the toolbar action is the refresh.
 */
export function StatusSection(): React.JSX.Element {
  const t = useAppT()
  const { resolved } = useKitLanguage()
  const status = useStatus()
  const { compact } = useCompactPreference()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const definition = useMemo(
    () => buildStatusTable({ title: t('app.status.columnTitle'), value: t('app.status.columnValue') }),
    [t],
  )
  const table = useDataTable(definition, status.data?.items ?? NO_ITEMS)
  const sortColumns = useMemo(
    () => definition.columns.filter((c) => c.sortable === true).map((c) => ({ id: c.id, label: c.label })),
    [definition],
  )
  const actions = useMemo<readonly KitHeaderAction[]>(
    () => [{ id: 'refresh', icon: 'refresh', label: t('app.status.refresh'), onPress: status.reload }],
    [t, status.reload],
  )

  const selected = status.data?.items.find((item) => item.id === selectedId)
  if (selected !== undefined) return <ItemDetail item={selected} onBack={() => setSelectedId(null)} />

  const time = status.data === undefined ? '' : new Date(status.data.generatedAt).toLocaleTimeString(resolved)
  const state = status.data === undefined ? (status.error !== null ? 'error' : 'loading') : 'ready'
  return (
    <View style={styles.fill}>
      <ScreenToolbar title={t('app.status.title')} {...(time === '' ? {} : { subtitle: t('app.status.subtitle', { time }) })} actions={actions} />
      <DataList
        table={table}
        sortColumns={sortColumns}
        keyExtractor={(item: StatusItem) => item.id}
        defaultOrder={(item: StatusItem) => item.title}
        searchPlaceholder={t('app.status.search')}
        emptyText={t('app.status.noMatch')}
        state={state}
        error={{ message: `${t('app.status.loadFailed')}\n${status.error ?? ''}`, onRetry: status.reload }}
        empty={{ icon: 'inbox', title: t('app.status.emptyTitle'), body: t('app.status.emptyBody') }}
        onRowPress={(item: StatusItem) => setSelectedId(item.id)}
        columns={[
          { id: STATUS_COLUMN_TITLE, label: t('app.status.columnTitle'), mobile: 'primary', width: 'flex', text: (item: StatusItem) => item.title },
          { id: STATUS_COLUMN_VALUE, label: t('app.status.columnValue'), mobile: 'keep', width: 160, text: (item: StatusItem) => item.value },
        ]}
        renderRow={(item: StatusItem) => (
          <DataListRow
            testID={`status-row-${item.id}`}
            title={item.title}
            {...(compact ? {} : { subtitle: item.detail })}
            values={[item.value]}
            onPress={() => setSelectedId(item.id)}
          />
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
