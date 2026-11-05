/**
 * A simulated webhook receiver. There is no network: `FakeWebhookDestination` plays the remote
 * side so the example runs anywhere. It accepts a POST only on its own host and with a bearer
 * token of at least {@link MIN_TOKEN_LENGTH} characters, the way a real receiver would answer
 * 401 to a bad key.
 */
export const FAKE_WEBHOOK_HOST = 'https://hooks.example.invalid/'
export const MIN_TOKEN_LENGTH = 8

export type WebhookReply =
  | { readonly status: 'accepted'; readonly latencyMs: number }
  | { readonly status: 'rejected'; readonly reason: 'wrong-host' | 'bad-token' }

export interface WebhookDelivery {
  readonly url: string
  readonly body: string
}

export class FakeWebhookDestination {
  private received: readonly WebhookDelivery[] = []

  /** What the receiver stored. The bearer token is never kept. */
  get deliveries(): readonly WebhookDelivery[] {
    return this.received
  }

  private judge(url: string, token: string): WebhookReply {
    if (!url.startsWith(FAKE_WEBHOOK_HOST)) return { status: 'rejected', reason: 'wrong-host' }
    if (token.length < MIN_TOKEN_LENGTH) return { status: 'rejected', reason: 'bad-token' }
    return { status: 'accepted', latencyMs: 12 }
  }

  /** A probe with no payload: the same checks as a delivery, nothing stored. */
  async ping(url: string, token: string): Promise<WebhookReply> {
    return this.judge(url, token)
  }

  async post(url: string, token: string, body: string): Promise<WebhookReply> {
    const reply = this.judge(url, token)
    if (reply.status === 'accepted') this.received = [...this.received, { url, body }]
    return reply
  }
}
