import { useState, type ReactNode } from 'react'
import { CalendarDays, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ROUTES, type RouteKey } from '@/lib/route'
import { ROLE_LABEL, ROLE_STEPS, type ViewRole } from '@/lib/role'

interface PortalShellProps {
  readonly route: RouteKey
  readonly title: string
  /* 한 줄로 끝나지 않는다 — 「누가 · 무엇을 · 막히면 어디를」 세 가지가 들어가므로
     App 이 두 덩어리로 나눠 넘길 수 있게 ReactNode 로 받는다 */
  readonly description: ReactNode
  readonly context?: ReactNode
  readonly actions?: ReactNode
  /** 「안내」 버튼 — 이동줄 바로 옆에 둔다. 한 번 닫아도 다시 볼 수 있어야 한다 */
  readonly help?: ReactNode
  /** 역할로 들어가기 — 고르면 이동줄이 그 역할의 단계만 남는다. null = 전체 보기(심사 기본값) */
  readonly role?: ViewRole | null
  readonly onRoleChange?: (role: ViewRole | null) => void
  readonly onNavigate: (route: RouteKey) => void
  readonly children: ReactNode
}

/* 상단 이동줄은 **업무 순서**다 — 역할 목록이 아니다.
   순서만 바꾸면 여전히 역할 목록으로 읽히므로 번호를 붙였다.

     ①②  일정을 만든다   (팀이 면접관을 지정 → 편성)
     ③④⑤ 각자에게 전달한다 (지원자 · 면접팀 · 면접 진행)

   그 구분은 HomeView 의 collect / schedule / deliver 가 말한다 — 이동줄에는 긋지 않는다.
   칸을 고르게 늘어놓는 편이 순서로 읽히고, 점선을 넣으면 두 묶음으로 끊겨 보였다.
   데모 홈은 업무 단계가 아니라 순서 밖(왼쪽)에 반 폭으로 둔다 — 안에 섞이면 ①이 흐려진다. */
interface Step {
  n: number
  label: string
  route: RouteKey
}

/* 이름은 다섯이 **같은 결**이어야 한다 — 「대상 + 행위」로 통일한다.
   예전에는 ①②⑤ 가 '무엇을 한다'(면접관 지정·편성·면접 진행), ③④ 가 '무엇을 본다'
   (지원자 일정·면접팀 일정)라 결이 갈렸고, 그러면 번호가 붙어 있어도 순서가 아니라
   역할 목록으로 읽힌다. ① 은 화면이 스스로 다는 제목(「면접 희망자 취합」)과도 어긋났다 —
   그 화면의 주된 일은 희망자를 고르는 것이고 면접관 지정은 그 안의 한 입력란이다. */
const STEPS: readonly Step[] = [
  { n: 1, label: '희망자 취합', route: 'portal' },
  { n: 2, label: '일정 편성', route: 'admin' },
  { n: 3, label: '지원자 안내', route: 'applicant' },
  { n: 4, label: '면접팀 안내', route: 'team' },
  { n: 5, label: '면접 진행', route: 'interview' },
]

/* min-w — 칸 크기를 거의 같게 맞춘다. 글자 수대로 두면 「홈」만 좁아져 줄이 들쭉날쭉하다 */
const CHIP =
  'flex min-h-10 min-w-[104px] items-center justify-center gap-1.5 rounded-sm px-3 text-[11px] font-bold whitespace-nowrap transition-colors'
const BADGE =
  'flex size-4 items-center justify-center rounded-[4px] text-[10px] font-bold leading-none'

function StepChip({ step, active, onNavigate }: {
  step: Step
  active: boolean
  onNavigate: (route: RouteKey) => void
}) {
  return (
    <a
      href={ROUTES[step.route]}
      onClick={e => { e.preventDefault(); onNavigate(step.route) }}
      aria-current={active ? 'page' : undefined}
      aria-label={`${step.n}단계 ${step.label}`}
      data-nav-step={step.n}
      className={cn(CHIP, active ? 'bg-crimson text-white' : 'text-muted hover:bg-white hover:text-ink')}
    >
      <span aria-hidden="true" className={cn(BADGE, active ? 'bg-white/25 text-white' : 'bg-line text-muted')}>
        {step.n}
      </span>
      {step.label}
    </a>
  )
}

/**
 * LG CI 시그니처 자리.
 *
 * 로고는 심벌마크와 로고타이프가 조합된 형태이며 **어떠한 경우에도 변형·재조합이 불가**하다
 * (www.lg.co.kr/about/ci/element). 그래서 이 프로젝트는 마크를 직접 그리지 않는다 —
 * 공식 파일을 `public/brand/lg-ci-lockup.jpg` 에 넣어 그대로 쓴다.
 *
 * 파일이 없을 때 예전에는 `visibility:hidden` 이라 86×38 짜리 빈 구멍이 남았다.
 * 지금은 자리를 아예 접고 제품명만 세운다 — **가짜 마크를 그리지 않는 것**이 CI 를 지키는 길이다.
 *
 * Clear Space: 공식 페이지는 "충분한 Clear Space 를 확보해야 한다" 는 원칙만 밝히고 수치를 주지 않는다.
 * 여기서는 시그니처 높이의 절반(19px)을 사방 최소 여백으로 잡았다.
 */
function BrandLockup({ onHome }: { onHome: () => void }) {
  const [logo, setLogo] = useState(true)
  return (
    <a
      href={ROUTES.home}
      onClick={e => { e.preventDefault(); onHome() }}
      className="flex min-h-12 shrink-0 items-center rounded-sm"
      aria-label="면접 AX 홈"
      data-brand-lockup={logo ? 'logo' : 'text'}
    >
      {logo && (
        /* px-[19px] = Clear Space. 종횡비를 고정해 어떤 화면에서도 왜곡되지 않게 한다 */
        <span className="flex px-[19px]">
          <img
            src="brand/lg-ci-lockup.jpg"
            width="86"
            height="38"
            alt="LG"
            className="h-[38px] w-[86px] object-contain"
            onError={() => setLogo(false)}
          />
        </span>
      )}
      <span className={cn('hidden sm:block', logo ? 'border-l border-line pl-4' : 'pl-1')}>
        <span className="block text-[13px] font-bold tracking-[-0.02em]">면접 AX</span>
        <span className="mt-0.5 block text-[11px] text-muted">Interview AX</span>
      </span>
    </a>
  )
}

export function PortalShell({
  route,
  title,
  description,
  context,
  actions,
  help,
  role,
  onRoleChange,
  onNavigate,
  children,
}: PortalShellProps) {
  /* 역할이 골라져 있으면 그 역할이 보는 단계만 남긴다. 번호는 그대로 둔다 —
     "④⑤ 만 보인다" 가 곧 "당신은 전달 구간의 사람" 이라는 뜻이다 */
  const visibleSteps = role
    ? STEPS.filter(s => ROLE_STEPS[role].includes(s.route))
    : STEPS

  return (
    <div className="min-h-[100dvh] bg-canvas">
      <a
        href="#main-content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-ink px-3 py-2 text-[13px] font-bold text-white focus:translate-y-0"
      >
        본문으로 이동
      </a>
      {/* 페이지를 오가도 이동줄이 같은 자리에 있도록 상단에 고정한다 */}
      <header className="no-print sticky top-0 z-40 border-b border-line bg-white">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <BrandLockup onHome={() => onNavigate('home')} />

          <nav className="order-3 w-full overflow-x-auto lg:order-none lg:w-auto" aria-label="업무 순서">
            <div className="flex min-w-max items-center gap-1 rounded-md border border-line bg-surface p-1">
              {/* 홈은 업무 단계가 아니다 — 진한 선으로 순서 밖임을 보인다 */}
              <a
                href={ROUTES.home}
                onClick={event => {
                  event.preventDefault()
                  onNavigate('home')
                }}
                aria-current={route === 'home' ? 'page' : undefined}
                data-nav-home
                /* 홈만 반 폭이다 — 업무 단계가 아니라서 같은 크기로 서면 ①처럼 읽힌다 */
                className={cn(CHIP, 'min-w-[52px]', route === 'home' ? 'bg-crimson text-white' : 'text-muted hover:bg-white hover:text-ink')}
              >
                홈
              </a>
              <span aria-hidden="true" className="my-1.5 w-px self-stretch bg-line-strong/70" />

              {visibleSteps.map(step => (
                <StepChip key={step.n} step={step} active={route === step.route} onNavigate={onNavigate} />
              ))}

              {/* 역할로 들어와 있으면 누구 화면인지 밝히고, 「전체 보기」로 언제든 푼다 */}
              {role && (
                <span data-nav-role className="ml-1 flex items-center gap-1.5 border-l border-line-strong/70 pl-2">
                  <span className="flex min-h-10 items-center gap-1.5 whitespace-nowrap px-1 text-[11px] font-bold text-crimson">
                    <UserRound aria-hidden="true" size={13} />
                    {ROLE_LABEL[role]} 화면
                  </span>
                  {onRoleChange && (
                    <button
                      type="button"
                      data-nav-role-clear
                      className={cn(CHIP, 'text-muted hover:bg-white hover:text-ink')}
                      onClick={() => onRoleChange(null)}
                    >
                      전체 보기
                    </button>
                  )}
                </span>
              )}
            </div>
          </nav>

          {help}
          {context && <div className="ml-auto min-w-0 text-[11px] text-muted">{context}</div>}
        </div>
      </header>

      <main id="main-content" className={cn('portal-page', route === 'admin' && 'portal-page-admin')}>
        {/* 페이지 머리는 **모든 작업 화면이 같은 모양**이다 —
            「LG RECRUITING · 무슨 화면인가 · 누가 무엇을 하는가」 세 줄.
            처음 들어온 담당자가 자기 화면인지 한눈에 알아야 한다.
            홈만 접는다 — 히어로가 곧 제목이라 겹말이 된다. */}
        {route !== 'home' && (
          <div className={cn('flex flex-wrap justify-between gap-4', route === 'admin' ? 'mb-4' : 'mb-6', 'items-end')}>
            <div className="min-w-0">
              <div className="portal-eyebrow flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" size={15} strokeWidth={2} />
                LG RECRUITING
              </div>
              <h1 className="portal-title mt-2">{title}</h1>
              <p className="portal-copy mt-1 max-w-[720px] text-[11px] leading-relaxed text-muted">{description}</p>
            </div>
            {actions && <div className="no-print flex flex-wrap items-center justify-end gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>

      {/* 사이트 푸터 — 홈에만 둔다. 작업 화면(②~⑤)에서는 표 아래 공간만 차지한다 */}
      {route === 'home' && (
      <footer className="no-print mt-14 border-t border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 sm:px-6">
          <div className="min-w-0">
            <div className="text-[13px] font-bold tracking-[-0.02em]">면접 AX</div>
            <div className="mt-0.5 text-[11px] text-muted">LG전자 HR팀 · Interview AX</div>
          </div>
          <div className="min-w-0">
            <p className="portal-copy text-[11px] leading-relaxed text-muted">
              서버 없는 정적 웹앱 · 지원자 정보는 이 브라우저를 떠나지 않습니다 · 데모 데이터는 전부 가상값입니다
            </p>
            {/* 문의처는 화면에 답이 없을 때 갈 곳이다 — 「안내」·챗봇 다음의 마지막 창구라 푸터에 둔다 */}
            <p className="portal-copy mt-1 text-[11px] leading-relaxed text-muted">
              문의:{' '}
              <a href="mailto:woobina@gmail.com" className="font-bold text-crimson underline underline-offset-2">
                woobina@gmail.com
              </a>
            </p>
          </div>
        </div>
      </footer>
      )}
    </div>
  )
}
