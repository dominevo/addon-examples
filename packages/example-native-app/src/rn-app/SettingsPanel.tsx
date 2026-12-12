import { ScrollView } from 'react-native'
import { ScreenToolbar, Section, ToggleRow, useKitTheme } from '@dominevo/viewer-kit'
import { useCompactPreference } from './preferences.js'
import { useAppT } from './use-t.js'

/**
 * The Settings entry's content. `AppSections` draws the entry because the app passes a `settings.render`;
 * the toggle is persisted on the device by `useCompactPreference` (the host's async-storage).
 */
export function SettingsPanel(): React.JSX.Element {
  const t = useAppT()
  const { spacing } = useKitTheme()
  const { compact, setCompact } = useCompactPreference()
  return (
    <>
      <ScreenToolbar title={t('app.settings.title')} />
      <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
        <Section>
          <ToggleRow label={t('app.settings.compact')} description={t('app.settings.compactHint')} value={compact} onValueChange={setCompact} last />
        </Section>
      </ScrollView>
    </>
  )
}
