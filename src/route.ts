export type Route = 'tv' | 'phone'

export function routeFor(path: string): Route {
  return path.replace(/\/+$/, '') === '/spela' ? 'phone' : 'tv'
}
