import { Phone } from './phone/Phone.tsx'
import type { Connect } from './realtime/transport.ts'
import { routeFor } from './route.ts'
import { Tv } from './tv/Tv.tsx'

interface Props {
  connect: Connect | null
  location: { pathname: string; search: string; origin: string }
}

export function App({ connect, location }: Props) {
  return routeFor(location.pathname) === 'phone' ? (
    <Phone connect={connect} search={location.search} />
  ) : (
    <Tv connect={connect} origin={location.origin} />
  )
}
