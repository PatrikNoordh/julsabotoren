// The only file that imports Supabase. Broadcast and presence, nothing else.

import { createClient } from '@supabase/supabase-js'
import type { Connect, Transport } from './transport.ts'

function supabaseTransport(url: string, key: string): Transport {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })

  return {
    open(topic, handlers) {
      const channel = client.channel(topic)
      channel.on('broadcast', { event: '*' }, (message) => {
        handlers.onMessage(message.event, message['payload'])
      })
      if (handlers.onPresence) {
        channel.on('presence', { event: 'sync' }, () => {
          handlers.onPresence?.(Object.keys(channel.presenceState()).length > 0)
        })
      }
      channel.subscribe((status) => handlers.onStatus(status === 'SUBSCRIBED'))
      return {
        send: (event, payload) => void channel.send({ type: 'broadcast', event, payload }),
        announce: () => void channel.track({}),
      }
    },
    post(topic, event, payload) {
      // A lost message is not reported: the phone asks again until the TV answers.
      void client
        .channel(topic)
        .httpSend(event, payload)
        .catch(() => {})
    },
    close() {
      void client.removeAllChannels().then(() => client.realtime.disconnect())
    },
  }
}

/** Null when the keys are missing or the address is not one: the game is then not connected. */
export function supabaseConnector(url: string | undefined, key: string | undefined): Connect | null {
  if (!url || !key || !/^https?:\/\//.test(url) || !URL.canParse(url)) return null
  return () => supabaseTransport(url, key)
}
