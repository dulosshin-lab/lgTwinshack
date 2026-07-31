import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight, BriefcaseBusiness, CalendarCheck, ChevronDown, ClipboardList, ClipboardPenLine, UsersRound,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { RouteKey } from '@/lib/route'

interface HomeViewProps {
  readonly onNavigate: (route: RouteKey) => void
  readonly status: string
}

/* 카드에 담는 것 — 화면 소개 + '자세히 보기' 로 펼쳐지는 기능 목록.
   ⚠️ features 에는 **지금 실제로 되는 것만** 적는다.
      없는 기능이 적혀 있으면 눌러본 사람이 바로 알아챈다. 기능을 만들 때마다 여기에 더한다. */
interface Screen {
  readonly route: Exclude<RouteKey, 'home'> | 'portal'
  readonly title: string
  readonly audience: string
  readonly description: string
  readonly Icon: LucideIcon
  /** 업무 흐름에서 어느 구간인가 */
  readonly phase: 'collect' | 'schedule' | 'deliver'
  readonly features: readonly string[]
}

const SCREENS: readonly Screen[] = [
  {
    route: 'portal',
    title: '면접 신청 포털',
    audience: '팀 담당자와 HR 취합용',
    description: '엑셀을 주고받는 대신 팀이 직접 지원자를 검색하고 면접관을 지정해 신청합니다.',
    Icon: ClipboardList,
    phase: 'collect',
    features: [
      '지원자 467명을 학력·직무·전공·수상 기준으로 검색·필터',
      '지원자별로 면접관을 지정해 신청',
      '팀별 신청 현황과 복수 팀 중복 신청 확인',
      '같은 브라우저면 편성 화면이 신청을 바로 읽습니다 (파일 전달 불필요)',
      '팀별 PC가 다르면 .json 으로 내려받아 HR 간사 화면에 끌어다 놓으면 병합',
    ],
  },
  {
    route: 'admin',
    title: 'HR 간사 운영',
    audience: 'HR 간사와 운영 담당자용',
    description: '엑셀 입력, 편성 조건, 전체 일정, 경고, 수동 조정과 CSV 내보내기를 관리합니다.',
    Icon: BriefcaseBusiness,
    phase: 'schedule',
    features: [
      '엑셀을 끌어다 놓으면 즉시 편성 — 팀마다 컬럼 수(49·52·55)와 면접관 헤더가 달라도 그대로 읽습니다',
      '조건을 바꾸면 저장 없이 바로 다시 편성',
      '제약 ①②③④ 위반 건수와 상세 — 하드 제약 ①② 는 항상 0건',
      '최소 소요일의 근거 표시 (예: 미래혁신팀 17건 ÷ 8세션 = 3일)',
      '전체 시간표 격자에서 드래그로 수동 재배치 — 옮기는 즉시 위반 검증',
      '편성안 버전 저장·복원 (예: 1차 통보본)',
      '이동 로그 — 누가 어디서 어디로 갔는지 기록하고 CSV 로 내려받기',
      '일정 CSV · 블록 CSV 내보내기 (엑셀에서 한글 안 깨짐)',
      '개인정보 마스킹 토글',
      '전체 백업 내보내기 / 가져오기',
    ],
  },
  {
    route: 'applicant',
    title: '지원자 일정',
    audience: '지원자용 · 앱/모바일 웹',
    description: '본인 면접 일시와 조, 참여 팀, 온라인 면접 입장 정보를 한 화면에서 확인합니다.',
    Icon: CalendarCheck,
    phase: 'deliver',
    features: [
      '본인 면접 일시·조·참여 팀만 표시',
      '합동 면접이면 함께 참여하는 팀 안내',
      'Webex 입장 링크',
      '면접 전 확인 사항 (카메라·마이크 점검, 10분 전 입장)',
      '모바일 우선 레이아웃',
    ],
  },
  {
    route: 'team',
    title: '면접관팀 일정',
    audience: '팀 담당자와 면접관용',
    description: '팀에 배정된 지원자와 연속 입장 블록, 팀이 참여하는 전체 시간표를 확인합니다.',
    Icon: UsersRound,
    phase: 'deliver',
    features: [
      '전체 면접 · 참여 건수 · 주관 면접 · 합동 참여 · 입장 블록 · 참여 면접관 요약',
      '연속 입장 블록 — 한 블록 동안 같은 면접방에 머물러 Webex 입·퇴장을 한 번만',
      '팀이 참여하지 않는 일정은 흐리게 표시',
      '블록 CSV 로 면접위원에게 그대로 전달',
    ],
  },
  {
    route: 'interview',
    title: '실제 면접 진행',
    audience: '면접 당일 면접관용',
    description: '지원자 정보와 질문 초안, 면접관별 메모를 보며 인터뷰를 진행합니다.',
    Icon: ClipboardPenLine,
    phase: 'deliver',
    features: [
      '오늘 볼 지원자 목록',
      '지원자 정보 — 학교·주전공·복수/부전공·졸업구분·졸업일',
      '질문 초안 자동 생성 (전공·학력·지망 직무만 전송 — 이름·생년월일·학교명은 보내지 않습니다)',
      '면접관별 메모 저장 — 다른 면접관의 메모와 섞이지 않습니다',
      'Webex 입장번호·비밀번호·링크 상태',
      '개인정보 마스킹',
    ],
  },
]

/* 요구서의 현행 5단계와, 각 구간을 어느 화면이 맡는가 */
const FLOW = [
  {
    key: 'collect' as const,
    badge: 'B',
    steps: ['① 지원자 엑셀 정리', '② 각 조직에 전달', '③ 면접 담당자 선별', '④ 희망자 취합'],
    title: '이 네 단계를 없앱니다',
    body: '팀이 포털에서 직접 신청하면 엑셀을 돌리고 회신을 기다리는 구간 자체가 사라집니다.',
    solves: ['지연 — 조직 회신 대기', '관리 — 취합 혼선·버전 혼선'],
    screen: '면접 신청 포털',
  },
  {
    key: 'schedule' as const,
    badge: 'A',
    steps: ['⑤ 면접 일정 분배'],
    title: '수작업을 초 단위로',
    body: '지금 쓰시는 엑셀을 그대로 넣습니다. 업무 방식을 바꾸지 않고 가장 아픈 단계만 자동화합니다.',
    solves: ['오류 — 제약 위반 배정', '재작업 — 전체 일정 재편성'],
    screen: 'HR 간사 운영',
  },
  {
    key: 'deliver' as const,
    badge: null,
    steps: ['지원자에게 — 본인 일정과 입장 정보', '면접팀에게 — 연속 입장 블록', '면접관에게 — 당일 진행 화면'],
    title: '같은 결과를 역할별로',
    body: '한 번 만든 편성 결과를 각자 필요한 범위만 봅니다. 명단을 다시 가공해 돌리지 않습니다.',
    solves: ['관리 — 담당자 경험에 의존하던 안내 작업'],
    screen: '지원자 · 면접관팀 · 실제 면접 진행',
  },
]

function FlowCard({ item }: { item: (typeof FLOW)[number] }) {
  return (
    <div className="portal-panel flex min-w-0 flex-col p-4">
      <div className="flex items-center gap-2">
        {item.badge ? (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-crimson text-[12px] font-bold text-white">
            {item.badge}
          </span>
        ) : (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-surface text-[11px] font-bold text-muted">
            ✓
          </span>
        )}
        <h3 className="text-[15px] font-bold tracking-[-0.02em]">{item.title}</h3>
      </div>

      <ul className="mt-3 space-y-1">
        {item.steps.map(s => (
          <li key={s} className="rounded-sm bg-surface px-2 py-1 text-[11px] font-semibold">
            {s}
          </li>
        ))}
      </ul>

      <p className="portal-copy mt-3 text-[12px] leading-relaxed text-muted">{item.body}</p>

      {item.solves.length > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">해결하는 문제</div>
          <ul className="mt-1 space-y-0.5">
            {item.solves.map(s => (
              <li key={s} className="portal-copy text-[11px] text-ink">
                · {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto border-t border-line pt-2 text-[11px]">
        <span className="text-muted">화면 </span>
        <span className="font-semibold text-crimson">{item.screen}</span>
      </div>
    </div>
  )
}

function ScreenCard({ screen, onOpen }: { screen: Screen; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  const { Icon } = screen

  return (
    <article className="portal-panel group flex min-w-0 flex-col p-5 transition-colors hover:border-line-strong">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
          <Icon aria-hidden="true" size={22} strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-crimson">{screen.audience}</div>
          <h3 className="mt-1 text-[19px] font-bold tracking-[-0.025em]">{screen.title}</h3>
          <p className="portal-copy mt-2 text-[13px] leading-relaxed text-muted">{screen.description}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button onClick={onOpen}>
          화면 열기
          <ArrowRight aria-hidden="true" size={16} />
        </Button>
        <Button variant="outline" onClick={() => setOpen(v => !v)} aria-expanded={open}>
          자세히 보기
          <ChevronDown
            aria-hidden="true"
            size={15}
            className={cn('transition-transform', open && 'rotate-180')}
          />
        </Button>
        <span className="ml-auto text-[11px] text-muted">기능 {screen.features.length}개</span>
      </div>

      {open && (
        <div className="mt-3 border-t border-line pt-3">
          <ul className="space-y-1.5">
            {screen.features.map(f => (
              <li key={f} className="portal-copy flex gap-2 text-[12px] leading-relaxed">
                <span className="mt-[3px] shrink-0 text-crimson">✓</span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}

export function HomeView({ onNavigate, status }: HomeViewProps) {
  const open = (screen: Screen) => {
    if (screen.route === 'portal') window.location.href = 'portal/index.html'
    else onNavigate(screen.route)
  }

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

      {/* 업무 흐름 지도 — 현행 5단계 중 어디를 맡고, 그 구간이 어느 화면인가 */}
      <section aria-labelledby="flow-heading">
        <div className="mb-3">
          <h2 id="flow-heading" className="portal-section-title">
            현행 5단계 중 어디를 맡습니까
          </h2>
          <p className="portal-copy mt-1 text-[13px] text-muted">
            지금은 다섯 단계가 모두 엑셀과 메일 수작업입니다. 두 갈래로 접근합니다.
          </p>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          {FLOW.map(item => (
            <FlowCard key={item.key} item={item} />
          ))}
        </div>

        <div className="portal-panel mt-3 bg-surface px-5 py-4">
          <p className="portal-copy text-[13px] leading-relaxed">
            <b className="text-crimson">A</b> 는 오늘 도입할 수 있고, <b className="text-crimson">B</b> 는 문제를
            애초에 없앱니다.
            <span className="text-muted">
              {' '}
              A는 업무 방식을 바꾸지 않아 장벽이 없고, B는 조직의 일하는 방식이 바뀌는 대신 앞의 네 단계가
              사라집니다. 둘은 같은 앱이며 지금 둘 다 동작합니다 — 아래에서 바로 확인하실 수 있습니다.
            </span>
          </p>
        </div>
      </section>

      <section aria-labelledby="role-heading">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <h2 id="role-heading" className="portal-section-title">
              확인할 화면을 선택하세요
            </h2>
            <p className="portal-copy mt-1 text-[13px] text-muted">
              각 카드는 독립 URL로 바로 열립니다. <b>자세히 보기</b> 를 누르면 그 화면에 들어 있는 기능이 보입니다.
            </p>
          </div>
          <span className="hidden text-[12px] text-muted sm:block">{SCREENS.length}개 화면</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {SCREENS.map(screen => (
            <ScreenCard key={screen.route} screen={screen} onOpen={() => open(screen)} />
          ))}
        </div>
      </section>
    </div>
  )
}
