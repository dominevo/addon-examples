/**
 * A simulated publish target. There is no network: `FakeBroker` plays the remote side so the
 * example runs anywhere. A real exporter would hold a client for the target ecosystem here.
 */
export interface BrokerMessage {
  readonly topic: string
  readonly payload: string
}

export class FakeBroker {
  private sent: readonly BrokerMessage[] = []

  get messages(): readonly BrokerMessage[] {
    return this.sent
  }

  publish(topic: string, payload: string): void {
    this.sent = [...this.sent, { topic, payload }]
  }
}
