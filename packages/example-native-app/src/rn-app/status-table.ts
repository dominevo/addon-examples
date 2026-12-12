import type { TableDefinition } from '@dominevo/ui-library/headless'
import type { StatusItem } from '../items-contract.js'

/** The ids the list's definition and its display columns share. */
export const STATUS_COLUMN_TITLE = 'title'
export const STATUS_COLUMN_VALUE = 'value'

export interface StatusTableLabels {
  readonly title: string
  readonly value: string
}

/**
 * What the headless table needs to search and sort the list. The title is the one `primary` column
 * (it names the row on a phone); the value rides along as a `keep` column.
 */
export function buildStatusTable(labels: StatusTableLabels): TableDefinition<StatusItem> {
  return {
    columns: [
      { id: STATUS_COLUMN_TITLE, label: labels.title, value: (item) => item.title, mobile: 'primary', sortable: true },
      { id: STATUS_COLUMN_VALUE, label: labels.value, value: (item) => item.value, mobile: 'keep', sortable: true },
    ],
    searchFields: [
      { id: 'title', text: (item) => item.title },
      { id: 'detail', text: (item) => item.detail },
    ],
    defaultSort: { columnKey: STATUS_COLUMN_TITLE, dir: 'asc' },
    rowKey: (item) => item.id,
  }
}
