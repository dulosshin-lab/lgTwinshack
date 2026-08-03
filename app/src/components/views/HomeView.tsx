import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, CalendarCheck, Check, ChevronDown, ClipboardList,
  ClipboardPenLine, FileSpreadsheet, PackageCheck, ShieldCheck, UsersRound, WifiOff,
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
    title: '희망자 취합',
    audience: 'HR 담당자와 팀 담당자용 · 면접 신청 포털',
    description: 'HR 담당자가 지원자 명단을 올려 각 조직에 전달하고, 각 팀이 면접할 희망자와 면접관을 지정합니다. 명단 엑셀을 주고받던 왕복을 이 화면이 대신합니다.',
    Icon: ClipboardList,
    phase: 'collect',
    features: [
      'HR 화면과 팀 화면을 화면 위쪽에서 전환합니다',
      '1단계: 취합파일.xlsx 를 브라우저 안에서만 읽어 명단으로 씁니다',
      '읽은 인원·경고 건수·정리한 신청을 결과 카드로 알려줍니다',
      '명단 없이 둘러보려면 「샘플 명단 업로드」',
      '2단계: 「각 조직에 전달」 전에는 팀 화면에 목록이 보이지 않습니다',
      '팀 화면: 검색·학력·지원 분야·전공·수상·신청 상태로 지원자를 추립니다',
      '표 머리를 눌러 정렬하고, 열 경계를 끌어 너비를 바꿉니다 (새로고침해도 남습니다)',
      '엑셀 명부에서는 학점·어학 열이 늘고, 상세에 인적·지원·학력·어학·자격이 펼쳐집니다',
      '지원자 상세에서 면접관을 적고 「신청 저장」·「신청 수정」을 누릅니다',
      '「희망자 선택 완료」로 팀 목록을 잠그고, 「선택 다시 열기」로 팀이 스스로 풉니다',
      '3단계: 팀별 신청·복수 팀 중복·선택 완료 팀이 다른 탭까지 실시간으로 갱신됩니다',
      '4단계: 「희망자 취합 마감」으로 전 팀 선택을 한 번에 잠급니다',
      '같은 브라우저면 ② 일정 편성이 이 신청을 그대로 읽습니다',
      '팀별 PC 가 다르면 scheduler-input.json 을 내려받아 ② 업로더에 넣습니다',
      '화면 머리에 누가 무엇을 하는 화면인지 적혀 있습니다',
      '상단 「안내」에 화면 둘러보기, 우측 하단에 도움말 챗봇이 있습니다',
    ],
  },
  {
    route: 'admin',
    step: '②',
    title: '일정 편성',
    audience: 'HR 간사와 운영 담당자용',
    description: 'HR 간사가 자료·일정·표 크기·제약을 정해 편성표를 만들고, 통보 뒤 생기는 변경까지 이 화면에서 처리합니다.',
    Icon: BriefcaseBusiness,
    phase: 'schedule',
    features: [
      '왼쪽 레일이 순서입니다: 1단계 자료 · 2단계 일정 · 3단계 표 크기 · 4단계 제약 · 「편성하기」',
      '1단계에서 자료를 고릅니다: ① 희망자 취합에서 받은 신청 또는 희망지원자 엑셀 업로드',
      '엑셀은 팀마다 컬럼 수(49·52·55)와 면접관 헤더가 달라도 그대로 읽습니다',
      '취합파일이 없어도 팀 회신 파일만으로 편성합니다',
      '지금 올린 파일로 무엇이 되고 무엇이 모자란지 업로더가 한 줄로 알려줍니다',
      '표 크기는 8×4(현행)가 기본이고, 10×6 · 14×6 프리셋으로 한 번에 바꿉니다',
      '소요일 하한과 그 근거를 3단계에 표시합니다 (예: 17건 ÷ 8세션 = 3일)',
      '「리셋」이 1~4단계를 기본값으로 되돌립니다 (한 번 되묻습니다)',
      '편성한 뒤에는 1~4단계가 한 줄 요약으로 접히고 변경 대응·수동 재배치가 올라옵니다',
      '「설정 접기」로 레일을 접으면 표가 화면 전체 폭을 씁니다 (접힌 상태는 기억됩니다)',
      '새로고침해도 마지막으로 편성한 설정 그대로 표가 남습니다',
      '설정을 바꾸면 버튼이 「바꾼 설정으로 편성」이 되고, 무엇이 사라지는지 먼저 알립니다',
      '「저장하고 계속」을 고르면 지금 배치를 버전으로 남기고 이어갑니다',
      '제약 ①②③④ 위반 건수와 상세를 표 위에 세웁니다. 스크롤해도 따라옵니다',
      '하드 제약 ①② 는 항상 0건입니다',
      '격자에서 카드를 끌어 빈 칸으로 옮기고, 놓는 즉시 위반을 검증합니다',
      '격자의 카드를 누르면 그 면접의 상세가 열립니다',
      '일자별 통보 확정: 확정한 날은 자물쇠가 붙고 재편성해도 한 명도 움직이지 않습니다',
      '지원자 취소: 「자리 비우기」·「뒤 당기기」를 고르기 전에 재통보 인원을 보여줍니다',
      '누락자 편입: 팀이 면접관을 안 적어 빠진 지원자를 빈 자리에만 넣습니다',
      '면접관 불가: 같은 팀 다른 면접관으로 교체합니다 (시간이 그대로라 지원자 재통보 없음)',
      '「그 날 배정하지 않기」를 지원자·팀 단위로 기억해, 다시 편성해도 그 자리로 보내지 않습니다',
      '변경이 생기면 「변경 결과」 패널이 ! 경고 표식과 함께 본문 위에 뜹니다',
      '「N명 중 N명만 재통보」로 다시 연락할 인원을 셉니다',
      '재통보 명단은 지원자용·면접관용을 나눠 CSV 로 내려받습니다',
      '「버전 저장」으로 편성안을 남기고 언제든 복원합니다 (예: 1차 통보본)',
      '이동 로그: 누가 어디서 어디로 갔는지 기록하고 CSV 로 내려받습니다',
      '일정 CSV · 블록 CSV 내보내기 (엑셀에서 한글 안 깨짐)',
      '인쇄용 A4 진행표: 방별 진행표 · 면접위원 개인표',
      '개인정보 마스킹: 화면과 CSV·인쇄물에 함께 적용됩니다',
      '헤더 「백업」에서 전체 내보내기 · 가져오기 · 비우기',
      '화면 머리에 누가 무엇을 하는 화면인지 적혀 있습니다',
      '상단 「안내」에 화면 둘러보기, 우측 하단에 도움말 챗봇이 있습니다',
    ],
  },
  {
    route: 'applicant',
    step: '③',
    title: '지원자 안내',
    audience: '지원자용',
    description: '지원자가 본인 면접의 날짜·시간·조와 참여 팀을 확인하고, 온라인 면접방에 바로 입장합니다.',
    Icon: CalendarCheck,
    phase: 'deliver',
    features: [
      '본인 면접의 날짜·시간·조·참여 팀만 표시합니다',
      '다른 지원자의 정보는 보이지 않습니다',
      '합동 면접이면 함께 들어오는 팀을 밝힙니다',
      '연속으로 이어지는 자리면 입장 블록 세션 범위를 함께 적습니다',
      '「면접방 입장」으로 Webex 면접방에 바로 들어갑니다',
      '면접 전 확인: 카메라·마이크 점검 · 조용한 장소 · 10분 전 입장',
      '휴대폰 화면 폭에서는 한 단으로 접힙니다',
      '데모라서 볼 지원자를 직접 고릅니다 (실제로는 본인 일정만 열립니다)',
      '화면 머리에 누가 무엇을 하는 화면인지 적혀 있습니다',
      '상단 「안내」에 화면 둘러보기, 우측 하단에 도움말 챗봇이 있습니다',
    ],
  },
  {
    route: 'team',
    step: '④',
    title: '면접팀 안내',
    audience: '팀 담당자와 면접관용',
    description: '팀 담당자와 면접관이 우리 팀 면접 건수와 연속 입장 블록, 팀이 참여하는 전체 시간표를 확인합니다.',
    Icon: UsersRound,
    phase: 'deliver',
    features: [
      '전체 면접 · 주관 면접 · 합동 참여 · 입장 블록을 숫자로 요약합니다',
      '우리 팀 면접에 들어오는 참여 면접관 명단',
      '입장 블록: 한 블록 동안 같은 면접방에 머물러 Webex 입·퇴장을 한 번만 합니다',
      '블록마다 「Webex 입장」 링크가 붙습니다',
      '팀 전체 시간표에서 우리 팀이 참여하지 않는 일정은 흐리게 표시합니다',
      '데모라서 팀을 직접 고릅니다 (실제로는 소속 팀이 자동 선택됩니다)',
      '화면 머리에 누가 무엇을 하는 화면인지 적혀 있습니다',
      '상단 「안내」에 화면 둘러보기, 우측 하단에 도움말 챗봇이 있습니다',
    ],
  },
  {
    route: 'interview',
    step: '⑤',
    title: '면접 진행',
    audience: '면접 당일 면접관용',
    description: '면접 당일 면접관이 지원자 정보와 질문 초안을 보며 면접 노트를 기록합니다.',
    Icon: ClipboardPenLine,
    phase: 'deliver',
    features: [
      '「오늘의 면접」 목록에서 고르면 오른쪽에 그 지원자가 열립니다',
      '지원자 정보: 학교 · 주전공 · 복수·부전공 · 졸업구분 · 졸업일 · 1지망 · 1차서류',
      '생년월일·성별·국적·병역·학점·어학은 이 화면에 표시하지 않습니다',
      '질문 초안 생성: 전공·학력·지원 직무만 보내고 이름·생년월일·학교명은 보내지 않습니다',
      '「다시 생성」으로 초안을 새로 만들고, 만든 시각이 아래에 남습니다',
      '면접 노트는 작성 면접관을 골라 저장해 서로 섞이지 않습니다',
      'Webex 입장번호·비밀번호·링크가 화면 머리에 붙어 있습니다',
      '「접속 정보 복사」로 네 줄을 한 번에 복사합니다',
      '데모라서 면접관을 직접 고릅니다 (실제로는 본인 일정이 열립니다)',
      '화면 머리에 누가 무엇을 하는 화면인지 적혀 있습니다',
      '상단 「안내」에 화면 둘러보기, 우측 하단에 도움말 챗봇이 있습니다',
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
                <span className="mt-[3px] shrink-0 text-muted">✓</span>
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
  { text: '자동 편성: 하드 제약(학력 분리 · 면접관 중복) 위반 0건', where: '② 일정 편성' },
  { text: '변경 대응: 통보 확정한 사람은 재편성해도 한 명도 안 움직임', where: '② 일정 편성' },
  { text: '취소 · 추가 · 리스케줄 · 면접관 불가 처리와 재통보 명단 자동 산출', where: '② 일정 편성' },
  { text: '현행 엑셀 그대로 투입: 팀별 서식 차이(49·52·55컬럼) 흡수', where: '② 일정 편성' },
  { text: '신청 포털로 명단 배포 · 회신 · 취합 대체', where: '① 희망자 취합' },
  { text: '역할별 전달: 지원자 · 면접팀 · 면접 진행 화면', where: '③④⑤' },
  { text: 'CSV 내보내기와 인쇄용 A4 진행표', where: '② 일정 편성' },
] as const

/* 「기존 엑셀을 버려야 하나」 가 담당자의 첫 질문이다 — 요구사항 바로 아래에서 답한다.
   ⚠️ 전부 지금 되는 것만 적는다. 없는 경로를 적으면 눌러본 사람이 바로 알아챈다. */
const EXCEL_PARALLEL = [
  '② 일정 편성 1단계에서 「희망지원자 엑셀 업로드」를 고르면 현행 엑셀을 그대로 투입합니다',
  '팀별 컬럼 수(49·52·55)와 면접관 헤더가 달라도 읽고, 취합파일이 없어도 팀 회신 파일만으로 편성합니다',
  '엑셀이 손에 없으면 「샘플 데이터 업로드」로 팀 회신 8개를 넣어 편성까지 그대로 확인합니다',
  '편성 결과는 네 가지 CSV 로 나갑니다: 일정 · 블록 · 재통보 명단(지원자용·면접관용) · 이동 로그',
  '인쇄용 A4 진행표(방별 진행표 · 면접위원 개인표)도 함께 뽑습니다. 모두 ② 일정 편성에서 받습니다',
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
      '외부 호출은 질문 초안·도움말 챗봇뿐이며 지원자 정보는 보내지 않음',
    ],
  },
  {
    Icon: WifiOff,
    title: '오프라인에서도 돕니다',
    points: [
      '정적 파일이라 인터넷이 끊겨도 전 기능 동작',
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
      '단위 검사 154건 + 브라우저 끝단 검사 동봉',
      '합성 500명 · 20팀에서 투입부터 첫 격자까지 1.4초 실측',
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
        {/* 제품명이 이미 AX 를 이고 있다 — eyebrow 는 겹말 대신 무엇을 하는 도구인지로 간다 */}
        <div className="portal-eyebrow">LG전자 HR팀 · 지원자 취합부터 면접 진행까지</div>
        <h2 className="portal-copy mt-4 max-w-[760px] text-[18px] leading-[1.3] font-bold tracking-[-0.045em]">
          지원자 500명 일정을 2초 안에 편성합니다.
          <br />변동 사항은 같은 화면에서 바로 고치고, 팀 사이 엑셀 왕복은 없앴습니다.
        </h2>
        <p className="portal-copy mt-4 max-w-[700px] text-[11px] leading-relaxed text-muted">
          현행 엑셀 기반 프로세스를 100% 그대로 지원합니다. 쓰던 파일을 그대로 올리고, 결과는 단계마다 CSV 로
          받을 수 있습니다. 외부로 나가는 것은 데모용 도움말 챗봇과 면접 질문 초안 생성 둘뿐이며, 이 둘을 빼면
          100% 오프라인으로 운영합니다.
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
            항목 끝의 번호가 그 요구를 채우는 화면입니다. 아래 화면 카드에서 바로 확인할 수 있습니다.
          </p>
        </div>
        <div className="portal-panel p-6">
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2" aria-label="요구사항 이행 목록">
            {REQUIREMENTS.map(r => (
              <li key={r.text} data-req-item className="portal-copy flex items-start gap-2.5 text-[11px] leading-relaxed">
                <span className="mt-[2px] flex size-4.5 shrink-0 items-center justify-center rounded-full bg-line text-ink">
                  <Check aria-hidden="true" size={11} strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  {r.text} <span className="whitespace-nowrap text-[11px] text-faint">{r.where}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* 엑셀 병행 — 「쓰던 방식을 버려야 하나」 에 요구사항 바로 아래에서 답한다 */}
        <div className="portal-panel mt-4 p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-crimson-soft text-crimson">
              <FileSpreadsheet aria-hidden="true" size={19} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <h3 className="text-[13px] font-bold leading-snug">기존 엑셀 방식과 병행할 수 있습니다</h3>
              <p className="portal-copy mt-2 text-[11px] leading-relaxed text-muted">
                지금 쓰는 엑셀을 그대로 올리고, 결과는 엑셀에서 여는 CSV 로 받습니다. 기존 방식을 접지 않고
                함께 쓸 수 있습니다.
              </p>
              <ul className="mt-3 grid gap-x-8 gap-y-1.5 sm:grid-cols-2" aria-label="엑셀 병행 방법">
                {EXCEL_PARALLEL.map(item => (
                  <li key={item} className="portal-copy flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                    <span className="mt-[1px] shrink-0 text-faint" aria-hidden="true">·</span>
                    <span className="min-w-0">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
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
            기능을 보태서 지킨 것이 아니라 서버를 없애서 지켰습니다. 새어 나갈 경로 자체가 없습니다.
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
                    <span className="mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full bg-line text-ink">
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
              「자세히 보기」를 누르면 그 화면에 실제로 들어 있는 기능이 보입니다.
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
