/**
 * The built bundle against the contract the viewer enforces, with no viewer: the bundle is built here,
 * evaluated as `new Function('require', 'module', 'exports', source)` with a `require` that provides ONLY
 * the host's module ids, and the root is rendered once against a fake React and a fake kit. A module the
 * app asks for that the host does not provide fails here, not on a phone.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildRnPlugin, RN_PLUGIN_HOST_MODULES } from '@dominevo/develop'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/** What `viewer/src/plugins/host-registry.ts` calls `HOST_API` at the time this example was written. */
const HOST_API = 4

interface Element {
  readonly type: unknown
  readonly props: Readonly<Record<string, unknown>>
}

interface Evaluated {
  readonly exports: { default?: unknown; hostApi?: unknown }
  readonly asked: readonly string[]
  readonly kit: Readonly<Record<string, unknown>>
}

function evaluate(source: string, withheld: readonly string[] = []): Evaluated {
  const asked: string[] = []
  const react = {
    createElement: (type: unknown, props: Readonly<Record<string, unknown>> | null, ...children: unknown[]): Element => ({
      type,
      props: { ...(props ?? {}), children },
    }),
    Fragment: 'Fragment',
    useMemo: (factory: () => unknown): unknown => factory(),
    useState: <T,>(initial: T): [T, (next: T) => void] => [initial, () => undefined],
    useEffect: (): void => undefined,
    useCallback: (fn: unknown): unknown => fn,
    useRef: (initial: unknown): { current: unknown } => ({ current: initial }),
  }
  const kit = {
    AppSections: 'AppSections',
    useKitLanguage: () => ({ preference: 'system', resolved: 'it' }),
    useKitTheme: () => ({ colors: {}, spacing: {}, typography: { size: {}, weight: {} } }),
    logger: { warn: () => undefined },
  }
  const hostModules: Readonly<Record<string, unknown>> = {
    react,
    'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView', RefreshControl: 'RefreshControl', StyleSheet: { create: (s: unknown) => s } },
    '@dominevo/viewer-kit': kit,
    '@react-native-async-storage/async-storage': {
      getItem: async () => null,
      setItem: async () => undefined,
    },
  }
  const hostRequire = (id: string): unknown => {
    asked.push(id)
    if (withheld.includes(id)) throw new Error(`module ${id} is not available in this build of the app (host API ${HOST_API})`)
    if (!(RN_PLUGIN_HOST_MODULES as readonly string[]).includes(id) || !(id in hostModules)) {
      throw new Error(`module ${id} is not provided by this app (host API ${HOST_API})`)
    }
    return hostModules[id]
  }
  const mod: { exports: { default?: unknown; hostApi?: unknown } } = { exports: {} }
  new Function('require', 'module', 'exports', source)(hostRequire, mod, mod.exports)
  return { exports: mod.exports, asked, kit }
}

describe('the built native app', () => {
  let outDir = ''
  let source = ''
  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), 'example-native-app-'))
    await buildRnPlugin({ entry: join(__dirname, '..', 'rn-app', 'index.tsx'), outDir })
    source = readFileSync(join(outDir, 'index.native.js'), 'utf8')
  })
  afterAll(() => rmSync(outDir, { recursive: true, force: true }))

  it('ships the same source for native and web', () => {
    expect(readFileSync(join(outDir, 'index.web.js'), 'utf8')).toBe(source)
  })

  it('evaluates against a host that provides only the host ids, and declares a host API the host knows', () => {
    const { exports, asked } = evaluate(source)
    expect(typeof exports.default).toBe('function')
    expect(exports.hostApi).toBe(4)
    expect(Number(exports.hostApi)).toBeLessThanOrEqual(HOST_API)
    expect([...new Set(asked)].sort()).toEqual([
      '@dominevo/viewer-kit',
      '@react-native-async-storage/async-storage',
      'react',
      'react-native',
    ])
  })

  it('has no top-level import, no import() and no jsx runtime: the phone evaluates a plain function body', () => {
    expect(source).not.toMatch(/^\s*import\s/m)
    expect(source).not.toMatch(/\bimport\(/)
    expect(source).not.toMatch(/react\/jsx-runtime/)
  })

  it('mounts into the kit\'s AppSections with two sections and a settings entry', () => {
    const { exports, kit } = evaluate(source)
    const Root = exports.default
    if (typeof Root !== 'function') throw new Error('no root')
    const root = Root({ appId: 'example-native-app', initialPath: '/' }) as Element
    expect(root.type).toBe(kit.AppSections)
    const sections = root.props.sections as readonly { id: string; label: string; icon: string }[]
    expect(sections.map((s) => s.id)).toEqual(['status', 'about'])
    expect(sections.length).toBeLessThanOrEqual(4)
    expect(sections.every((s) => s.icon.length > 0)).toBe(true)
    // the viewer language is Italian: the labels come from the app's own catalog
    expect(sections.map((s) => s.label)).toEqual(['Stato', 'Info'])
    expect(typeof (root.props.settings as { render?: unknown }).render).toBe('function')
  })

  it('fails to evaluate on a binary without the async-storage module, naming it', () => {
    expect(() => evaluate(source, ['@react-native-async-storage/async-storage'])).toThrow(
      /async-storage.*not available in this build/,
    )
  })
})
