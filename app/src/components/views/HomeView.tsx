import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, CalendarCheck, ChevronDown, ClipboardList, ClipboardPenLine,
  PackageCheck, ShieldCheck, UsersRound, WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { RouteKey } from '@/lib/route'
import { ROLE_LABEL, type ViewRole } from '@/lib/role'
import { ProcessMap } from '@/components/views/ProcessMap'
import { ImpactBoard } from '@/components/views/ImpactBoard'

interface HomeViewProps {
  readonly onNavigate: (route: RouteKey) => void
  /** 역할로 들어가기 — 이동줄이 그 역할의 단계만 남는다 */
  readonly onPickRole: (role: ViewRole | null) => void
  readonly status: string
  /** 지금 데이터로 실제 잰 값 — 없으면 그 자리를 비운다 */
  readonly measured: {
    readonly ms: number | null
    readonly applicants: number | null
    readonly days: number | null
    readonly hard: number | null
    readonly rooms: number | null
  }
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
      '명단 엑셀 업로드 — 취합파일.xlsx 를 그대로 넣으면 실제 명단 467명으로 갈아탑니다 (브라우저 안에서만 읽음)',
      '지원자 467명을 학력·직무·전공·수상 기준으로 검색·필터',
      '엑셀 명부에서는 학점·어학 열이 생기고, 상세에 인적·지원·학력·어학·자격 전 항목이 정리됩니다',
      '지원자별로 면접관을 지정해 신청',
      '팀별 신청 현황과 복수 팀 중복 신청 확인',
      '같은 브라우저면 편성 화면이 신청을 바로 읽습니다 (파일 전달 불필요)',
      '팀별 PC가 다르면 .json 으로 내려받아 HR 간사 화면에 끌어다 놓으면 병합',
      '편성 앱과 같은 상단 이동줄 — ①~⑤ 어느 단계로든 바로 갑니다',
      '처음 들어오면 이 화면이 무엇인지 알려주고, 「둘러보기」 로 UI 를 순서대로 짚어 줍니다',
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
      '엑셀 투입 → 운영 설정 확인 → 「편성하기」 — 팀마다 컬럼 수(49·52·55)와 면접관 헤더가 달라도 그대로 읽습니다',
      '취합파일이 아직 없어도 팀 회신 파일만으로 편성 — 회신이 먼저 오는 실무 순서 그대로',
      '신청 포털을 쓰면 파일 없이도 신청 데이터를 그대로 이어받아 편성',
      '지금 올린 파일로 무엇이 되고 무엇이 모자란지 업로더가 한 줄로 알려줍니다',
      '표 크기 — 하루 8세션 4조(현행)가 기본이며 10×6 · 14×6 을 한 번에 바꿔 다시 편성',
      '설정을 바꾸면 버튼이 「변경한 설정으로 다시 편성」으로 바뀌어 반영 전 상태가 보입니다',
      '인쇄용 진행표 — 방별 진행표와 면접위원 개인표를 버튼 하나로 A4 문서로',
      '제약 ①②③④ 위반 건수와 상세 — 하드 제약 ①② 는 항상 0건',
      '최소 소요일의 근거 표시 (예: 미래혁신팀 17건 ÷ 8세션 = 3일)',
      '전체 시간표 격자에서 드래그로 수동 재배치 — 옮기는 즉시 위반 검증',
      '일자별 통보 확정 — 확정한 날은 자물쇠가 붙고 재편성해도 한 명도 안 움직입니다',
      '확정 안에서 한 사람만 풀기 (리스케줄 요청자) · 확정 시점 기록',
      '지원자 취소 — 자리를 비울지 뒤를 당길지 고르기 전에 재통보 인원을 미리 보여줍니다',
      '누락자 편입 — 팀이 면접관을 안 적어 빠진 23명 중에서 빈 자리에만 끼워넣기',
      '면접관 불가 → 같은 팀 다른 면접관으로 교체 (시간이 그대로라 지원자 재통보 불필요)',
      '"그 날은 안 됩니다" 를 기억 — 지원자·팀 단위, 다시 편성해도 그 자리로 안 갑니다',
      '변경 결과를 "60명 중 N명만 재통보" 로 표시하고 지원자용·면접관용 명단을 나눠 CSV 로',
      '편성안 버전 저장·복원 (예: 1차 통보본)',
      '이동 로그 — 누가 어디서 어디로 갔는지 기록하고 CSV 로 내려받기',
      '일정 CSV · 블록 CSV 내보내기 (엑셀에서 한글 안 깨짐)',
      '개인정보 마스킹 토글',
      '전체 백업 내보내기 / 가져오기',
      '처음 들어오면 진입 안내가 뜨고, 「둘러보기」 가 9단계로 화면을 순서대로 짚어 줍니다',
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
      '진입 안내와 3단계 둘러보기',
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
      '진입 안내와 4단계 둘러보기',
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
      '진입 안내와 3단계 둘러보기',
    ],
  },
]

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

/* 위 그림의 붉은 상자(현행 문제)를 어느 트랙이 맡는가 — 문구는 요구서 4쪽 그대로 */
const TRACKS = [
  {
    badge: 'B',
    solves: ['지연 — 조직 회신 대기', '취합 혼선 · 속인화'],
    screen: '면접 신청 포털',
    note: '팀이 직접 신청하면 ①~④ 구간 자체가 사라집니다',
  },
  {
    badge: 'A',
    solves: ['오류 — 제약 위반 배정', '재작업 — 전체 재편성'],
    screen: 'HR 간사 운영',
    note: '지금 쓰시는 엑셀을 그대로 넣습니다',
  },
] as const

/* LG 가 가장 민감한 것부터 — 지원자 개인정보와 도입 부담. 홈 첫 화면에서 바로 답한다.
   ⚠️ 전부 사실이어야 한다. 질문 초안 생성만 외부로 나가는 예외까지 그대로 적는다. */
const TRUST = [
  {
    Icon: ShieldCheck,
    title: '개인정보가 PC 를 떠나지 않습니다',
    body:
      '지원자 엑셀·명부·편성 결과가 전부 이 브라우저 안에서만 처리됩니다. 서버가 없어 전송할 곳 자체가 없습니다. ' +
      '유일한 예외는 질문 초안 생성뿐이며, 그때도 이름·생년월일·학교명은 보내지 않습니다.',
  },
  {
    Icon: WifiOff,
    title: '오프라인에서도 돕니다',
    body:
      '정적 파일이라 한 번 열리면 인터넷이 끊겨도 편성·조정·내보내기가 전부 동작합니다. ' +
      '망분리·외부망 차단 환경 그대로 쓸 수 있습니다.',
  },
  {
    Icon: PackageCheck,
    title: '도입 비용이 0에 가깝습니다',
    body:
      '서버·DB·설치·계정 발급이 없습니다. 사내 파일서버나 SharePoint 에 폴더째 올리면 배포가 끝나고, ' +
      '보안 검토 대상도 정적 파일 한 묶음뿐입니다.',
  },
  {
    Icon: BadgeCheck,
    title: '검증된 상태로 드립니다',
    body:
      '하드 제약(학력 분리·면접관 중복) 위반 0건을 화면에서 바로 확인할 수 있고, ' +
      '단위 검사 127건과 브라우저 끝단 검사가 저장소에 함께 있습니다. 500명 규모 1.5초 실측.',
  },
] as const

/** 역할로 들어가기 — 실제 배포에서는 이 문이 사내 SSO·본인 인증 뒤에 붙는다 */
const ROLES: readonly { role: ViewRole; desc: string }[] = [
  { role: 'hr', desc: '엑셀 투입 · 편성 · 변경 대응' },
  { role: 'lead', desc: '지원자 검색 · 면접관 지정' },
  { role: 'interviewer', desc: '내 일정 · 면접 진행' },
  { role: 'applicant', desc: '내 면접 일시 · 입장 정보' },
]

export function HomeView({ onNavigate, onPickRole, status, measured }: HomeViewProps) {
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
              서버 없음 · 개인정보 무전송 · 오프라인 동작
            </span>
            <h2 className="portal-copy mt-4 max-w-[650px] text-[30px] leading-[1.25] font-bold tracking-[-0.045em] sm:text-[38px]">
              한 번 만든 면접 일정을
              <br />
              각 역할에 맞게 전달합니다
            </h2>
            <p className="portal-copy mt-4 max-w-[640px] text-[15px] leading-relaxed text-muted">
              같은 편성 결과를 지원자, 면접팀, 실제 면접관, HR 간사가 필요한 범위만 보도록 나눴습니다.
              화면 상단의 ①~⑤ 는 실제 업무 순서입니다 — 팀이 면접관을 지정하는 데서 시작해 면접 진행으로 끝납니다.
            </p>

            {/* 역할로 들어가기 — 제품의 문. 심사용 전체 보기는 그대로 열려 있다 */}
            <div data-role-entry className="mt-6">
              <div className="text-[12px] font-semibold text-muted">역할로 들어가기</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROLES.map(({ role, desc }) => (
                  <button
                    key={role}
                    type="button"
                    data-role-pick={role}
                    onClick={() => onPickRole(role)}
                    className="group flex min-w-[150px] flex-1 flex-col rounded-md border border-line bg-white px-3 py-2.5 text-left transition-colors hover:border-crimson hover:bg-crimson-soft sm:flex-none"
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-bold group-hover:text-crimson">
                      {ROLE_LABEL[role]}
                      <ArrowRight aria-hidden="true" size={13} className="opacity-0 transition-opacity group-hover:opacity-100" />
                    </span>
                    <span className="portal-copy mt-0.5 text-[11px] text-muted">{desc}</span>
                  </button>
                ))}
              </div>
              <p className="portal-copy mt-2 text-[11px] text-muted">
                역할을 고르면 상단 이동줄이 그 역할이 보는 단계만 남습니다. 실제 배포에서는 이 자리가 사내
                SSO·지원자 본인 인증 뒤에 붙고, 심사용으로는 「전체 보기」로 언제든 모든 화면을 열 수 있습니다.
              </p>
            </div>
          </div>
          <div className="flex flex-col justify-between border-t border-line bg-surface px-5 py-6 lg:border-t-0 lg:border-l lg:px-8">
            <div>
              <div className="text-[12px] font-semibold text-muted">현재 데모 데이터</div>
              <div className="portal-copy mt-2 text-[18px] font-bold">{status}</div>
            </div>
            <p className="portal-copy mt-8 text-[12px] leading-relaxed text-muted">
              이 데이터도 이 브라우저에만 있습니다 — 새 지원자 엑셀을 넣는 순간부터 반출되는 것이 없습니다.
            </p>
          </div>
        </div>
      </section>

      <ImpactBoard {...measured} />

      {/* 왜 이 방식인가 — 채용 데이터는 보안이 먼저다 */}
      <section data-tour="home-trust" aria-labelledby="trust-heading">
        <div className="mb-3">
          <h2 id="trust-heading" className="portal-section-title">
            채용 데이터라서, 보안이 구조입니다
          </h2>
          <p className="portal-copy mt-1 text-[13px] text-muted">
            기능을 보태서 지킨 것이 아니라 <b>서버를 없애서</b> 지켰습니다 — 새어 나갈 경로 자체가 없습니다.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {TRUST.map(({ Icon, title, body }) => (
            <article key={title} className="portal-panel min-w-0 p-4">
              <span className="flex size-9 items-center justify-center rounded-md bg-crimson-soft text-crimson">
                <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
              </span>
              <h3 className="mt-3 text-[14px] font-bold leading-snug">{title}</h3>
              <p className="portal-copy mt-1.5 text-[12px] leading-relaxed text-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 업무 흐름 지도 — 현행 5단계 중 어디를 맡고, 그 구간이 어느 화면인가 */}
      <section data-tour="home-map" aria-labelledby="flow-heading">
        <div className="mb-3">
          <h2 id="flow-heading" className="portal-section-title">
            현행 5단계 중 어디를 맡습니까
          </h2>
          <p className="portal-copy mt-1 text-[13px] text-muted">
            지금은 다섯 단계가 모두 엑셀과 메일 수작업입니다. 두 갈래로 접근합니다.
          </p>
        </div>

        <ProcessMap />

        {/* 위 그림의 붉은 상자(현행 문제)를 어느 트랙이 맡는지 — 요구서 4쪽 문구 그대로 */}
        <div className="portal-panel mt-3 px-5 py-4">
          <p className="portal-copy text-[13px] leading-relaxed">
            <b className="text-crimson">A</b> 는 오늘 도입할 수 있고, <b className="text-crimson">B</b> 는 문제를
            애초에 없앱니다.
            <span className="text-muted">
              {' '}
              A는 업무 방식을 바꾸지 않아 장벽이 없고, B는 조직의 일하는 방식이 바뀌는 대신 앞의 네 단계가
              사라집니다. 둘은 같은 앱이며 지금 둘 다 동작합니다.
            </span>
          </p>
          <div className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
            {TRACKS.map(t => (
              <div key={t.badge} className="flex min-w-0 items-start gap-3 rounded-md bg-surface px-3 py-2">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-crimson text-[12px] font-bold text-white">
                  {t.badge}
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold">
                    {t.solves.join(' · ')} <span className="font-normal text-muted">를 없앱니다</span>
                  </div>
                  <div className="portal-copy mt-0.5 text-[11px] text-muted">
                    화면 <span className="font-semibold text-crimson">{t.screen}</span> · {t.note}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section data-tour="home-cards" aria-labelledby="role-heading">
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
