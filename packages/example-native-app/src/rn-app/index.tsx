/**
 * Entry of the example's rn-plugin. The viewer evaluates the built bundle, reads `hostApi`, refuses it when
 * it is newer than its own, and mounts the default export with `{ appId, initialPath }`. Everything the
 * bundle imports must be a host module (`RN_PLUGIN_HOST_MODULES` of `@dominevo/develop`) or plain JS the
 * build inlines.
 */
import { ExampleApp } from './ExampleApp.js'

/** The host API this bundle needs: `AppSections` and the toolbar rules are API 4. */
export const hostApi = 4
export default ExampleApp
