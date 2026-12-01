import { buildLibPreset } from './tools/vite-lib.preset.ts'
import { ENTRY_SOURCES } from './src/entries.ts'

/**
 * `self-contained` build (what the addons in the server repository use): `@dominevo/types`,
 * `@dominevo/sdk` and `zod` are bundled and tree-shaken, so a runner does not load the whole
 * capability schema graph. `@dominevo/system`, `@dominevo/ui-library` and the
 * `@dominevo/types/*` subpaths stay host-resolved.
 */
export default buildLibPreset({ entries: ENTRY_SOURCES, externals: 'self-contained' })
