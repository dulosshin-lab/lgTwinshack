import { useCallback, useEffect, useState } from 'react'

export type RouteKey = 'home' | 'applicant' | 'team' | 'interview' | 'admin'

export const ROUTES: Record<RouteKey, string> = {
  home: '/',
  applicant: '/applicant',
  team: '/team',
  interview: '/interview',
  admin: '/admin',
}

const ROUTE_BY_PATH = new Map(Object.entries(ROUTES).map(([key, path]) => [path, key as RouteKey]))

export function routeFromPathname(pathname: string): RouteKey {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return ROUTE_BY_PATH.get(normalized) ?? 'home'
}

export function useRoute(): { route: RouteKey; navigate: (route: RouteKey) => void } {
  const [route, setRoute] = useState(() => routeFromPathname(window.location.pathname))

  useEffect(() => {
    const sync = () => setRoute(routeFromPathname(window.location.pathname))
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const navigate = useCallback((next: RouteKey) => {
    const path = ROUTES[next]
    if (window.location.pathname !== path) history.pushState(null, '', path)
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return { route, navigate }
}
