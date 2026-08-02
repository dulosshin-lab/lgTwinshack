import { useCallback, useEffect, useState } from 'react'

export type RouteKey = 'home' | 'portal' | 'applicant' | 'team' | 'interview' | 'admin'

/* 해시 라우팅을 쓴다.
   ────────────────────────────────────────────────────────────────────────
   예전에는 '/admin' 같은 경로를 History API 로 밀어넣었다. 파이썬 서버가 모르는 경로를
   index.html 로 되돌려 줬기에 성립하던 방식이다.

   서버가 없어진 지금은 그 되돌림을 해 줄 곳이 없다 — 사내 파일서버나 SharePoint 에 올리면
   '/admin' 은 그냥 404 다. 하위 폴더에 올리는 경우도 마찬가지로 깨진다.

   해시는 서버로 전송되지 않으므로 **어떤 정적 호스트에서도 그대로 동작한다.**
   주소창에 '#' 이 하나 붙는 것이 그 대가다. */
export const ROUTES: Record<RouteKey, string> = {
  home: '#/',
  /** ① 희망자 취합 (신청 포털) — 예전에는 별도 정적 페이지(portal/index.html)였다 */
  portal: '#/portal',
  applicant: '#/applicant',
  team: '#/team',
  interview: '#/interview',
  admin: '#/admin',
}

const ROUTE_BY_PATH = new Map(Object.entries(ROUTES).map(([key, path]) => [path, key as RouteKey]))

export function routeFromHash(hash: string): RouteKey {
  const normalized = hash.length > 2 ? hash.replace(/\/+$/, '') : hash || '#/'
  return ROUTE_BY_PATH.get(normalized) ?? 'home'
}

export function useRoute(): { route: RouteKey; navigate: (route: RouteKey) => void } {
  const [route, setRoute] = useState(() => routeFromHash(window.location.hash))

  useEffect(() => {
    const sync = () => setRoute(routeFromHash(window.location.hash))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const navigate = useCallback((next: RouteKey) => {
    const path = ROUTES[next]
    if (window.location.hash !== path) window.location.hash = path
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return { route, navigate }
}
