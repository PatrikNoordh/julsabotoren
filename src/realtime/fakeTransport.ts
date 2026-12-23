import type { Handlers, Transport } from './transport.ts'

export interface Sent {
  topic: string
  event: string
  payload: unknown
}

/** An in-memory network for tests. Nothing is delivered until flush(). */
export function fakeNetwork() {
  const channels = new Set<{ owner: Transport; topic: string; handlers: Handlers; announced: boolean }>()
  const queue: (() => void)[] = []
  const sent: Sent[] = []
  const received = new Map<Transport, Sent[]>()

  function deliver(from: Transport, topic: string, event: string, payload: object) {
    sent.push({ topic, event, payload })
    queue.push(() => {
      for (const channel of channels) {
        if (channel.topic !== topic || channel.owner === from) continue
        received.get(channel.owner)?.push({ topic, event, payload })
        channel.handlers.onMessage(event, structuredClone(payload))
      }
    })
  }

  function presence(topic: string) {
    queue.push(() => {
      for (const channel of channels) {
        if (channel.topic !== topic) continue
        const others = [...channels].some(
          (other) => other.topic === topic && other.owner !== channel.owner && other.announced,
        )
        channel.handlers.onPresence?.(others)
      }
    })
  }

  return {
    sent,
    received,
    /** The topics a device has subscribed to. */
    topics(owner: Transport) {
      return [...channels].filter((c) => c.owner === owner).map((c) => c.topic)
    },
    /** What is on its way is lost. */
    drop() {
      queue.length = 0
    },
    flush() {
      while (queue.length > 0) queue.shift()?.()
    },
    /** The device loses its channels, or gets them back. */
    connection(owner: Transport, up: boolean) {
      for (const channel of channels) {
        if (channel.owner === owner) queue.push(() => channel.handlers.onStatus(up))
      }
    },
    device(): Transport {
      const transport: Transport = {
        open(topic, handlers) {
          const channel = { owner: transport, topic, handlers, announced: false }
          channels.add(channel)
          queue.push(() => handlers.onStatus(true))
          presence(topic)
          return {
            send: (event, payload) => deliver(transport, topic, event, payload),
            announce: () => {
              channel.announced = true
              presence(topic)
            },
          }
        },
        post: (topic, event, payload) => deliver(transport, topic, event, payload),
        close() {
          for (const channel of channels) {
            if (channel.owner !== transport) continue
            channels.delete(channel)
            // Like the real service, a closed channel reports that it is gone, a moment later.
            queue.push(() => channel.handlers.onStatus(false))
            presence(channel.topic)
          }
        },
      }
      received.set(transport, [])
      return transport
    },
  }
}
