/**
 * A simulated vendor cloud. There is no network: `FakeCloud` plays the account service so the
 * example runs anywhere. It knows one demo account, a bridge and two thermometers, and it
 * answers a bad password the way a real login endpoint would.
 */
export const DEMO_USERNAME = 'demo@example.invalid'
export const DEMO_PASSWORD = 'demo-password'
export const CLOUD_REGIONS = ['eu', 'us'] as const
export type CloudRegion = (typeof CLOUD_REGIONS)[number]

export type CloudDeviceKind = 'bridge' | 'thermometer'

export interface CloudDevice {
  readonly remoteId: string
  readonly kind: CloudDeviceKind
  readonly name: string
}

export type LoginResult =
  | { readonly ok: true; readonly session: string }
  | { readonly ok: false; readonly reason: 'bad-credentials' }

const CATALOG: readonly CloudDevice[] = [
  { remoteId: 'bridge', kind: 'bridge', name: 'Cloud bridge' },
  { remoteId: 'th-1', kind: 'thermometer', name: 'Living room' },
  { remoteId: 'th-2', kind: 'thermometer', name: 'Garage' },
]

export class FakeCloud {
  private sessions: ReadonlySet<string> = new Set()
  private reads = 0

  async login(username: string, password: string, region: CloudRegion): Promise<LoginResult> {
    if (username !== DEMO_USERNAME || password !== DEMO_PASSWORD) {
      return { ok: false, reason: 'bad-credentials' }
    }
    const session = `session-${region}-${this.sessions.size + 1}`
    this.sessions = new Set(this.sessions).add(session)
    return { ok: true, session }
  }

  async listDevices(session: string): Promise<readonly CloudDevice[]> {
    this.requireSession(session)
    return CATALOG
  }

  /** A deterministic reading that moves on every call, so a spec can tell two polls apart. */
  async readTemperature(session: string, remoteId: string): Promise<number> {
    this.requireSession(session)
    if (!CATALOG.some((device) => device.remoteId === remoteId)) {
      throw new Error(`fake cloud: unknown device ${remoteId}`)
    }
    this.reads += 1
    return 20 + this.reads / 10
  }

  private requireSession(session: string): void {
    if (!this.sessions.has(session)) throw new Error('fake cloud: session expired')
  }
}
