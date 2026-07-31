import type { LucideIcon } from 'lucide-react'
import { ArrowRight, BriefcaseBusiness, CalendarCheck, ClipboardList, ClipboardPenLine, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { RouteKey } from '@/lib/route'

interface HomeViewProps {
  readonly onNavigate: (route: RouteKey) => void
  readonly status: string
}

const ROLES: readonly {
  readonly route: Exclude<RouteKey, 'home'>
  readonly title: string
  readonly audience: string
  readonly description: string
  readonly Icon: LucideIcon
}[] = [
  {
    route: 'applicant',
    title: '지원자 일정',
    audience: '지원자용 · 앱/모바일 웹',
    description: '본인 면접 일시와 조, 참여 팀, 온라인 면접 입장 정보를 한 화면에서 확인합니다.',
    Icon: CalendarCheck,
  },
  {
    route: 'team',
    title: '면접관팀 일정',
    audience: '팀 담당자와 면접관용',
    description: '팀에 배정된 지원자와 연속 입장 블록, 팀이 참여하는 전체 시간표를 확인합니다.',
    Icon: UsersRound,
  },
  {
    route: 'interview',
    title: '실제 면접 진행',
    audience: '면접 당일 면접관용',
    description: '지원자 정보와 질문 초안, 면접관별 메모를 보며 인터뷰를 진행합니다.',
    Icon: ClipboardPenLine,
  },
  {
    route: 'admin',
    title: 'HR 간사 운영',
    audience: 'HR 간사와 운영 담당자용',
    description: '엑셀 입력, 편성 조건, 전체 일정, 경고, 수동 조정과 CSV 내보내기를 관리합니다.',
    Icon: BriefcaseBusiness,
  },
]

export function HomeView({ onNavigate, status }: HomeViewProps) {
  return (
    <div className="space-y-6">
      <section className="portal-panel overflow-hidden">
        <div className="grid lg:grid-cols-[1.2fr_0.8fr]">
          <div className="px-5 py-7 sm:px-8 sm:py-10">
            <span className="inline-flex rounded-full bg-crimson-soft px-3 py-1 text-[12px] font-semibold text-crimson">
              역할별 데모
            </span>
            <h2 className="portal-copy mt-4 max-w-[650px] text-[30px] leading-[1.25] font-bold tracking-[-0.045em] sm:text-[38px]">
              한 번 만든 면접 일정을
              <br />
              각 역할에 맞게 전달합니다
            </h2>
            <p className="portal-copy mt-4 max-w-[640px] text-[15px] leading-relaxed text-muted">
              같은 편성 결과를 지원자, 면접팀, 실제 면접관, HR 간사가 필요한 범위만 보도록 나눈 데모입니다.
              화면 상단에서 언제든 역할을 바꿀 수 있습니다.
            </p>
          </div>
          <div className="flex flex-col justify-between border-t border-line bg-surface px-5 py-6 lg:border-t-0 lg:border-l lg:px-8">
            <div>
              <div className="text-[12px] font-semibold text-muted">현재 데모 데이터</div>
              <div className="portal-copy mt-2 text-[18px] font-bold">{status}</div>
            </div>
            <p className="portal-copy mt-8 text-[12px] leading-relaxed text-muted">
              이 화면의 역할 선택기는 데모용입니다. 실제 서비스에서는 사내 계정과 지원자 본인 인증으로 권한을
              분리합니다.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="role-heading">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <h2 id="role-heading" className="portal-section-title">
              확인할 화면을 선택하세요
            </h2>
            <p className="portal-copy mt-1 text-[13px] text-muted">각 카드는 독립 URL로 바로 열립니다.</p>
          </div>
          <span className="hidden text-[12px] text-muted sm:block">4개 역할 화면</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {ROLES.map(({ route, title, audience, description, Icon }) => (
            <article key={route} className="portal-panel group flex min-w-0 flex-col p-5 transition-colors hover:border-line-strong">
              <div className="flex items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
                  <Icon aria-hidden="true" size={22} strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-crimson">{audience}</div>
                  <h3 className="mt-1 text-[19px] font-bold tracking-[-0.025em]">{title}</h3>
                  <p className="portal-copy mt-2 text-[13px] leading-relaxed text-muted">{description}</p>
                </div>
              </div>
              <Button className="mt-5 self-start" onClick={() => onNavigate(route)}>
                화면 열기
                <ArrowRight aria-hidden="true" size={16} />
              </Button>
            </article>
          ))}
        </div>
      </section>

      {/* ④ 신청 포털 — 같은 브라우저 저장소를 쓰므로 여기서 신청하면 편성이 바로 읽는다 */}
      <section aria-labelledby="portal-heading">
        <article className="portal-panel flex min-w-0 flex-col p-5">
          <div className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
              <ClipboardList aria-hidden="true" size={22} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-crimson">팀 담당자와 HR 취합용</div>
              <h3 id="portal-heading" className="mt-1 text-[19px] font-bold tracking-[-0.025em]">
                면접 신청 포털
              </h3>
              <p className="portal-copy mt-2 text-[13px] leading-relaxed text-muted">
                엑셀을 주고받는 대신 팀이 직접 지원자를 검색하고 면접관을 지정해 신청합니다. 여기서 신청한
                내용은 같은 브라우저에서 바로 편성에 쓰입니다. 팀별 PC가 다르면 포털에서 내려받은 .json을 HR
                간사 화면에 끌어다 놓으세요.
              </p>
            </div>
          </div>
          <Button className="mt-5 self-start" onClick={() => { window.location.href = 'portal/index.html' }}>
            신청 포털 열기
            <ArrowRight aria-hidden="true" size={16} />
          </Button>
        </article>
      </section>
    </div>
  )
}
