import { AppSections, type KitAppSection } from '@dominevo/viewer-kit'
import { AboutSection } from './AboutSection.js'
import { SettingsPanel } from './SettingsPanel.js'
import { StatusSection } from './StatusSection.js'
import { useAppT } from './use-t.js'

/** The app's root: two sections in the viewer's own bar, and the Settings entry the kit appends. */
export function ExampleApp(): React.JSX.Element {
  const t = useAppT()
  const sections: readonly KitAppSection[] = [
    { id: 'status', label: t('app.sections.status'), icon: 'activity', render: () => <StatusSection /> },
    { id: 'about', label: t('app.sections.about'), icon: 'info', render: () => <AboutSection /> },
  ]
  return <AppSections sections={sections} initial="status" stateKey="example-native-app" settings={{ render: () => <SettingsPanel /> }} />
}
