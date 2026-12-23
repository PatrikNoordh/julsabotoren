/** What the game needs from a realtime service. Supabase implements it, tests fake it. */
export interface Transport {
  open(topic: string, handlers: Handlers): Channel
  /** Sends to a topic without subscribing to it. */
  post(topic: string, event: string, payload: object): void
  close(): void
}

export interface Channel {
  send(event: string, payload: object): void
  /** Shows the others on the channel that this device is connected. */
  announce(): void
}

export interface Handlers {
  onMessage(event: string, payload: unknown): void
  /** True each time the channel is (re)subscribed, false when it is lost. */
  onStatus(ready: boolean): void
  onPresence?(present: boolean): void
}

export type Connect = () => Transport
