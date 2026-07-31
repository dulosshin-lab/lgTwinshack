import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ROUTES, type RouteKey } from '@/lib/route'

interface PortalShellProps {
  readonly route: RouteKey
  readonly title: string
  readonly description: string
  readonly context?: ReactNode
  readonly actions?: ReactNode
  readonly onNavigate: (route: RouteKey) => void
  readonly children: ReactNode
}

const NAV_ITEMS: readonly { readonly route: RouteKey; readonly label: string }[] = [
  { route: 'home', label: '데모 홈' },
  { route: 'applicant', label: '지원자' },
  { route: 'team', label: '면접팀' },
  { route: 'interview', label: '면접 진행' },
  { route: 'admin', label: 'HR 간사' },
]

export function PortalShell({
  route,
  title,
  description,
  context,
  actions,
  onNavigate,
  children,
}: PortalShellProps) {
  return (
    <div className="min-h-[100dvh] bg-canvas">
      <a
        href="#main-content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-ink px-3 py-2 text-[13px] font-semibold text-white focus:translate-y-0"
      >
        본문으로 이동
      </a>
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <a
            href={ROUTES.home}
            onClick={event => {
              event.preventDefault()
              onNavigate('home')
            }}
            className="flex min-h-12 shrink-0 items-center gap-4 rounded-sm pr-2"
            aria-label="면접 일정 포털 데모 홈"
          >
            <span className="flex px-4">
              {/* 브랜드 자산은 저장소에 넣지 않는다 — 배포할 때 dist/brand/lg-ci-lockup.jpg 에 넣으면 뜬다.
                  없으면 조용히 숨긴다 (레이아웃은 그대로) */}
              <img
                src="brand/lg-ci-lockup.jpg"
                width="86"
                height="38"
                alt="LG"
                className="h-[38px] w-[86px] object-contain"
                onError={e => { e.currentTarget.style.visibility = 'hidden' }}
              />
            </span>
            <span className="hidden border-l border-line pl-4 sm:block">
              <span className="block text-[15px] font-bold tracking-[-0.02em]">면접 일정 포털</span>
              <span className="mt-0.5 block text-[11px] text-muted">Interview Schedule Demo</span>
            </span>
          </a>

          <nav className="order-3 w-full overflow-x-auto lg:order-none lg:w-auto" aria-label="역할별 화면">
            <div className="flex min-w-max items-center gap-1 rounded-md border border-line bg-surface p-1">
              {NAV_ITEMS.map(item => (
                <a
                  key={item.route}
                  href={ROUTES[item.route]}
                  onClick={event => {
                    event.preventDefault()
                    onNavigate(item.route)
                  }}
                  aria-current={route === item.route ? 'page' : undefined}
                  className={cn(
                    'flex min-h-10 items-center rounded-sm px-3 text-[12px] font-semibold transition-colors',
                    route === item.route ? 'bg-crimson text-white' : 'text-muted hover:bg-white hover:text-ink'
                  )}
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>

          {context && <div className="ml-auto min-w-0 text-[12px] text-muted">{context}</div>}
        </div>
      </header>

      <main id="main-content" className={cn('portal-page', route === 'admin' && 'portal-page-admin')}>
        <div className={cn('flex flex-wrap justify-between gap-4', route === 'admin' ? 'mb-3 items-center' : 'mb-6 items-end')}>
          <div className="min-w-0">
            {route !== 'admin' && (
              <div className="portal-eyebrow flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" size={15} strokeWidth={2} />
                LG RECRUITING
              </div>
            )}
            <h1 className={cn('portal-title', route === 'admin' ? 'text-[20px]' : 'mt-2')}>{title}</h1>
            {route !== 'admin' && (
              <p className="portal-copy mt-1 max-w-[720px] text-[14px] leading-relaxed text-muted">{description}</p>
            )}
          </div>
          {actions && <div className="no-print flex flex-wrap items-center justify-end gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  )
}
