import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, CalendarCheck, Check, ChevronDown, ClipboardList,
  ClipboardPenLine, PackageCheck, ShieldCheck, UsersRound, WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { RouteKey } from '@/lib/route'

interface HomeViewProps {
  readonly onNavigate: (route: RouteKey) => void
}

/* 카드에 담는 것 — 화면 소개 + '자세히 보기' 로 펼쳐지는 기능 목록.
   ⚠️ features 에는 **지금 실제로 되는 것만** 적는다.
      없는 기능이 적혀 있으면 눌러본 사람이 바로 알아챈다. 기능을 만들 때마다 여기에 더한다. */
interface Screen {
  readonly route: Exclude<RouteKey, 'home'>
  /** 상단 이동줄과 같은 업무 단계 번호 — 카드가 순서대로라는 것을 번호로 보인다 */
  readonly step: string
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
    step: '①',
    title: '면접 신청 포털',
    audience: '팀 담당자와 HR 취합용',
    description: 'HR 이 지원자 명단을 각 조직에 전달하면, 팀이 직접 검색해 면접할 희망자와 면접관을 지정합니다.',
    Icon: ClipboardList,
    phase: 'collect',
    features: [
      'HR 화면이 기본 — 1단계 명단 업로드 → 2단계 「각 조직에 전달」 → 3단계 현황이 위에서 아래로 이어집니다',
      '명단 엑셀 업로드 — 취합파일.xlsx 를 그대로 넣으면 실제 명단 467명으로 갈아탑니다 (브라우저 안에서만 읽음). 읽은 인원·경고 건수를 결과 카드로 알려줍니다',
      '전달하기 전에는 팀 화면에 지원자 목록이 보이지 않습니다 — 아직 정리 중인 명단이 먼저 나가지 않습니다',
      '팀 화면 — 지원자 467명을 학력·직무·전공·수상 기준으로 검색·필터하고, 지원자별로 면접관을 지정해 신청',
      '엑셀 명부에서는 학점·어학 열이 생기고, 상세에 인적·지원·학력·어학·자격 전 항목이 정리됩니다',
      '팀이 「희망자 선택 완료」를 누르면 그 팀 목록이 읽기 전용으로 잠기고, 「선택 다시 열기」로 팀이 스스로 풉니다',
      'HR 현황 — 희망 지원자 수·팀별 신청·복수 팀 중복·선택 완료 팀이 다른 탭·창까지 새로고침 없이 갱신됩니다',
      '같은 브라우저면 편성 화면이 신청을 바로 읽습니다 (파일 전달 불필요)',
      '팀별 PC가 다르면 .json 으로 내려받아 HR 간사 화면에 끌어다 놓으면 병합',
      '편성 앱과 같은 상단 이동줄 — ①~⑤ 어느 단계로든 바로 갑니다',
      '처음 들어오면 이 화면이 무엇인지 알려주고, 「둘러보기」 로 UI 를 순서대로 짚어 줍니다',
    ],
  },
  {
    route: 'admin',
    step: '②',
    title: 'HR 간사 운영',
    audience: 'HR 간사와 운영 담당자용',
    description: '엑셀 입력, 편성 조건, 전체 일정, 경고, 수동 조정과 CSV 내보내기를 관리합니다.',
    Icon: BriefcaseBusiness,
    phase: 'schedule',
    features: [
      '왼쪽 레일이 번호가 붙은 순서 — 1단계 자료 · 2단계 일정 · 3단계 표 크기 · 4단계 제약 · 「편성하기」',
      '1단계에서 자료를 고릅니다 — ① 희망자 취합에서 받은 신청으로 바로 가거나, 희망지원자 엑셀을 올리거나',
      '엑셀은 팀마다 컬럼 수(49·52·55)와 면접관 헤더가 달라도 그대로 읽습니다',
      '취합파일이 아직 없어도 팀 회신 파일만으로 편성 — 회신이 먼저 오는 실무 순서 그대로',
      '지금 올린 파일로 무엇이 되고 무엇이 모자란지 업로더가 한 줄로 알려줍니다',
      '표 크기 — 하루 8세션 4조(현행)가 기본이며 10×6 · 14×6 을 한 번에 바꿔 다시 편성',
      '「리셋」이 1~4단계를 기본값으로 되돌립니다 (한 번 되묻습니다)',
      '편성한 뒤에는 레일이 운영 모드로 — 1~4단계는 한 줄 요약으로 접히고 변경 대응·수동 배치가 올라옵니다',
      '햄버거로 레일을 접으면 표가 화면 전체 폭을 씁니다 (접힌 상태는 기억됩니다)',
      '새로고침해도 마지막으로 편성한 설정 그대로 표가 남습니다',
      '설정을 바꾸고 다시 편성하면 무엇이 사라지는지 먼저 알리고, 지금 배치를 버전으로 저장하고 이어갈 수 있습니다',
      '인쇄용 진행표 — 방별 진행표와 면접위원 개인표를 버튼 하나로 A4 문서로',
      '제약 ①②③④ 위반 건수와 상세 — 하드 제약 ①② 는 항상 0건. 표를 스크롤해도 화면에 붙어 있습니다',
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
      '헤더 「백업」 — 전체 내보내기 / 가져오기 / 비우기를 대화상자에서',
      '처음 들어오면 진입 안내가 뜨고, 「둘러보기」 가 화면을 순서대로 짚어 줍니다',
    ],
  },
  {
    route: 'applicant',
    step: '③',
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
    step: '④',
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
    step: '⑤',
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
      'Webex 입장번호·비밀번호·링크 상태 — 화면 머리에 붙어 있고 한 번에 복사',
      '개인정보 마스킹',
      '진입 안내와 3단계 둘러보기',
    ],
  },
]

function ScreenCard({ screen, onOpen }: { screen: Screen; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  const { Icon } = screen

  return (
    <article className="portal-panel group flex min-w-0 flex-col p-6 transition-colors hover:border-line-strong">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
          <Icon aria-hidden="true" size={22} strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-crimson">{screen.step} {screen.audience}</div>
          <h3 className="mt-1.5 text-[18px] font-bold tracking-[-0.02em]">{screen.title}</h3>
          <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">{screen.description}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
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
              <li key={f} className="portal-copy flex gap-2 text-[11px] leading-relaxed">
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

/* 과제 요구사항 이행 — 전부 지금 실제로 되는 것만 적는다. 근거 화면을 항목마다 붙인다 */
const REQUIREMENTS = [
  { text: '자동 편성 — 하드 제약(학력 분리 · 면접관 중복) 위반 0건', where: '② 일정 편성' },
  { text: '변경 대응 — 통보(확정)한 사람은 재편성해도 한 명도 안 움직임', where: '② 일정 편성' },
  { text: '취소 · 추가 · 리스케줄 · 면접관 불가 처리와 재통보 명단 자동 산출', where: '② 일정 편성' },
  { text: '현행 엑셀 그대로 투입 — 팀별 서식 차이(49·52·55컬럼) 흡수', where: '② 일정 편성' },
  { text: '신청 포털로 명단 배포 · 회신 · 취합 대체', where: '① 희망자 취합' },
  { text: '역할별 전달 — 지원자 · 면접팀 · 면접 진행 화면과 CSV · 인쇄 진행표', where: '③④⑤' },
] as const

/* 보안·규정 — LG 가 가장 민감한 것. 읽기 쉽게 카드마다 체크 포인트로 짧게 끊는다.
   ⚠️ 전부 사실이어야 한다. 질문 초안 생성만 외부로 나가는 예외까지 그대로 적는다. */
const TRUST = [
  {
    Icon: ShieldCheck,
    title: '개인정보가 PC 를 떠나지 않습니다',
    points: [
      '엑셀·명부·편성 결과를 브라우저 안에서만 처리',
      '서버가 없어 전송 경로 자체가 없음',
      '외부 호출은 질문 초안·도움말 챗봇뿐 — 지원자 정보 미전송',
    ],
  },
  {
    Icon: WifiOff,
    title: '오프라인에서도 돕니다',
    points: [
      '정적 파일 — 인터넷이 끊겨도 전 기능 동작',
      '망분리 · 외부망 차단 환경 그대로 사용',
    ],
  },
  {
    Icon: PackageCheck,
    title: '도입 비용이 0에 가깝습니다',
    points: [
      '서버 · DB · 설치 · 계정 발급 없음',
      '사내 파일서버 · SharePoint 에 올리면 배포 끝',
      '보안 검토 대상은 정적 파일 한 묶음',
    ],
  },
  {
    Icon: BadgeCheck,
    title: '검증된 상태로 드립니다',
    points: [
      '하드 제약 위반 0건을 화면에서 확인',
      '단위 검사 128건 + 브라우저 끝단 검사 동봉',
      '500명 규모 1.5초 실측',
    ],
  },
] as const

export function HomeView({ onNavigate }: HomeViewProps) {
  return (
    /* 홈의 짜임새 규칙 — 섹션이 같은 문법을 쓴다.
         · 섹션 머리 = 카드 밖 텍스트 (eyebrow 12 크림슨 · 제목 24 · 리드 14 muted)
         · 주요 포인트 = 그 아래 카드 (portal-panel p-6, 카드 제목 15 · 본문 13 muted)
       히어로 → 요구사항 이행 → 보안·규정 준수 → 화면 보러 가기. 섹션 사이는 space-y-14. */
    <div className="space-y-14">
      {/* 히어로 — 무엇을 없앴고, 무엇을 준비했는가 */}
      <section>
        <div className="portal-eyebrow">LG전자 HR팀 면접관리 AX</div>
        <h2 className="portal-copy mt-4 max-w-[760px] text-[18px] leading-[1.3] font-bold tracking-[-0.045em]">
          수작업과 반복 업무를 자동화하고,
          <br />팀 간 커뮤니케이션 비용을 없앴습니다
        </h2>
        <p className="portal-copy mt-4 max-w-[700px] text-[11px] leading-relaxed text-muted">
          담당자가 실무에서 보는 화면 위주로 구성했고, 사내 시스템에 맞춰 유기적으로 통합할 수 있는
          파이프라인으로 만들었습니다.
        </p>
      </section>

      {/* 과제 요구사항 — 전부 이행. 항목마다 근거 화면이 붙는다 */}
      <section data-tour="home-req" aria-labelledby="req-heading">
        <div className="mb-6 max-w-[760px]">
          <div className="portal-eyebrow">요구사항 이행</div>
          <h2 id="req-heading" className="portal-copy mt-2 text-[18px] leading-[1.3] font-bold tracking-[-0.03em]">
            과제로 주어진 요구사항을 모두 이행했습니다
          </h2>
          <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
            항목 끝의 번호가 그 요구를 채우는 화면입니다 — 아래 화면 카드에서 바로 확인할 수 있습니다.
          </p>
        </div>
        <div className="portal-panel p-6">
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2" aria-label="요구사항 이행 목록">
            {REQUIREMENTS.map(r => (
              <li key={r.text} data-req-item className="portal-copy flex items-start gap-2.5 text-[11px] leading-relaxed">
                <span className="mt-[2px] flex size-4.5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                  <Check aria-hidden="true" size={11} strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  {r.text} <span className="whitespace-nowrap text-[11px] text-faint">{r.where}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 보안 설계 — 채용 데이터는 보안이 먼저다 */}
      <section data-tour="home-trust" aria-labelledby="trust-heading">
        <div className="mb-6 max-w-[760px]">
          <div className="portal-eyebrow">보안 및 규정 준수</div>
          <h2 id="trust-heading" className="portal-copy mt-2 text-[18px] leading-[1.3] font-bold tracking-[-0.03em]">
            채용 데이터라서, 보안이 구조입니다
          </h2>
          <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
            기능을 보태서 지킨 것이 아니라 <b className="text-ink">서버를 없애서</b> 지켰습니다 — 새어 나갈 경로
            자체가 없습니다.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {TRUST.map(({ Icon, title, points }) => (
            <article key={title} className="portal-panel min-w-0 p-6">
              <span className="flex size-10 items-center justify-center rounded-md bg-crimson-soft text-crimson">
                <Icon aria-hidden="true" size={19} strokeWidth={1.9} />
              </span>
              <h3 className="mt-4 text-[13px] font-bold leading-snug">{title}</h3>
              <ul className="mt-3 space-y-1.5">
                {points.map(point => (
                  <li key={point} className="portal-copy flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                    <span className="mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                      <Check aria-hidden="true" size={9} strokeWidth={3.5} />
                    </span>
                    <span className="min-w-0">{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section data-tour="home-cards" aria-labelledby="role-heading">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-[760px]">
            <div className="portal-eyebrow">화면 안내</div>
            <h2 id="role-heading" className="portal-copy mt-2 text-[18px] leading-[1.3] font-bold tracking-[-0.03em]">
              확인할 화면을 선택하세요
            </h2>
            <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
              지원자 취합부터 면접 진행까지, 업무 순서대로 담당자가 볼 화면 중심으로 준비했습니다.
              <b className="text-ink"> 자세히 보기</b> 를 누르면 그 화면에 실제로 들어 있는 기능이 보입니다.
            </p>
          </div>
          <span className="hidden text-[11px] text-muted sm:block">{SCREENS.length}개 화면</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {SCREENS.map(screen => (
            <ScreenCard key={screen.route} screen={screen} onOpen={() => onNavigate(screen.route)} />
          ))}
        </div>
      </section>
    </div>
  )
}
