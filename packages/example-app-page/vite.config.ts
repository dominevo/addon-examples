import { buildLibPreset } from './tools/vite-lib.preset.ts'
import { ENTRY_SOURCES } from './src/entries.ts'

// The server bundle: one file per entry in `src/entries.ts`. The page remote is a
// separate build (`vite.page.config.ts`) that appends to the same `dist/`.
export default buildLibPreset({
  entries: ENTRY_SOURCES,
  externals: 'self-contained',
})
