import { ScrollView, StyleSheet, View } from 'react-native'
import { MenuRow, ScreenToolbar, Section, useHubUrl, useKitLanguage, useKitTheme } from '@dominevo/viewer-kit'
import { useAppT } from './use-t.js'

/** The About section: what the kit tells the app about where it runs. Read-only, no hub call. */
export function AboutSection(): React.JSX.Element {
  const t = useAppT()
  const hubUrl = useHubUrl()
  const { resolved } = useKitLanguage()
  const { mode, spacing } = useKitTheme()
  return (
    <View style={styles.fill}>
      <ScreenToolbar title={t('app.sections.about')} />
      <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
        <Section>
          <MenuRow label={`${t('app.about.hub')}: ${hubUrl('/')}`} icon="server" onPress={() => undefined} />
          <MenuRow label={`${t('app.about.language')}: ${resolved}`} icon="globe" onPress={() => undefined} />
          <MenuRow label={`${t('app.about.theme')}: ${mode}`} icon="palette" onPress={() => undefined} />
        </Section>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
