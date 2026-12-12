import { Text, View, StyleSheet } from 'react-native'
import { ScreenToolbar, Section, useAppSectionsHidden, useHostBack, useKitTheme } from '@dominevo/viewer-kit'
import type { StatusItem } from '../items-contract.js'
import { useAppT } from './use-t.js'

export interface ItemDetailProps {
  readonly item: StatusItem
  readonly onBack: () => void
}

/**
 * A pushed screen. It hides the section selector while it is mounted and answers the shell's Back
 * itself: `true` means "I went back inside the app", so the shell does not leave the app.
 */
export function ItemDetail({ item, onBack }: ItemDetailProps): React.JSX.Element {
  const t = useAppT()
  const { colors, spacing, typography } = useKitTheme()
  useAppSectionsHidden(true)
  useHostBack(() => {
    onBack()
    return true
  })
  return (
    <View style={styles.fill}>
      <ScreenToolbar title={item.title} onBack={onBack} />
      <View style={{ padding: spacing.xl, gap: spacing.lg }}>
        <Section title={t('app.detail.value')}>
          <Text style={{ color: colors.foreground, fontSize: typography.size.lg, fontWeight: typography.weight.bold, padding: spacing.xl }}>{item.value}</Text>
        </Section>
        <Text style={{ color: colors.foregroundMuted, fontSize: typography.size.md }}>{item.detail}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
