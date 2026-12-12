import { buildLibPreset } from './tools/vite-lib.preset.ts'
import { ENTRY_SOURCES } from './src/entries.ts'

// The server bundle: one file per entry in `src/entries.ts`. The app bundle is a
// separate step (`npm run build:app`) that writes `dist/rn-app/`.
export default buildLibPreset({
  entries: ENTRY_SOURCES,
  externals: 'self-contained',
})
