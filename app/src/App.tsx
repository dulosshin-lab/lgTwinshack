import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { Sched, type Cfg, type Payload } from '@/core/schedule'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { ParamPanel, StepCard } from '@/components/ParamPanel'
import { ConstraintCards } from '@/components/ConstraintCards'
import { Uploader } from '@/components/Uploader'
import { AdminView } from '@/components/views/AdminView'
import { TeamView } from '@/components/views/TeamView'
import { ApplicantView } from '@/components/views/ApplicantView'
import { InterviewView } from '@/components/views/InterviewView'
import { HomeView } from '@/components/views/HomeView'
import { PortalView } from '@/components/views/PortalView'
import { PortalShell } from '@/components/PortalShell'
import { useSchedule, type ScheduleState } from '@/lib/useSchedule'
import { useManual } from '@/lib/useManual'
import { useChange } from '@/lib/useChange'
import { diffOf } from '@/core/change'
import { ManualBar } from '@/components/ManualBar'
import { ChangeBar } from '@/components/ChangeBar'
import { NotifyPanel } from '@/components/NotifyPanel'
import { BackupDialog } from '@/components/BackupBar'
import { Tour, TourButton, useTour } from '@/components/Tour'
import { VideoGuide, VideoGuideButton } from '@/components/VideoGuide'
import { VIDEOS } from '@/lib/video'
import { PrintSheets } from '@/components/PrintSheets'
import { ROLE_HOME, getRole, setRole, type ViewRole } from '@/lib/role'
import { nameOf } from '@/lib/mask'
import { cn } from '@/lib/utils'
import { exportBlocks, exportSchedule } from '@/lib/csv'
import { getLinks, setLink } from '@/lib/webex'
import { useRoute } from '@/lib/route'
import { listFiles } from '@/io/files'
import { loadPayload, setSource as setDataSource, type Source } from '@/io/dataset'
import { requestScale } from '@/io/submissions'

/* 화면 기본값은 **현행 운영 그대로** 다 — 하루 8세션 · 4조.
   엔진 기본값(14세션·자동 산출)은 정원 기준이라 담당자가 처음 보는 표와 다르다.
   여기서 4조를 고정으로 두는 것은 실측 결과다: 8세션 4조 → 3일 · 미배정 0 · 하드 위반 0 으로
   자동 산출(6조)과 소요일이 같으면서 회의실을 둘 덜 쓴다. 조 수는 화면에서 언제든 바꾼다. */
const DEFAULTS: Cfg = { ...Sched.DEFAULT_CFG, rooms: 4, days: 0, sessions: 8, amSessions: 4 }

/* 「편성하기」를 누르기 전에는 엔진에 아무도 넘기지 않는다.
   참조가 매번 새로 만들어지면 useSchedule 이 헛도니 모듈 상수로 고정한다. */
const NO_APPS: never[] = []

/* ② 편성 화면이 브라우저에 남기는 것 —
     자료   1단계에서 고른 경로
     설정   마지막으로 「편성하기」를 누른 그 설정
     레일   왼쪽 레일을 접어 두었는가

   설정을 남기는 이유가 핵심이다. 예전에는 첫 로드에서 데이터가 있으면 **자동으로** 편성했는데,
   그러면 아직 아무것도 고르지 않은 사람에게도 표가 먼저 나와 1단계가 무의미해졌다.
   지금은 자동 편성을 없애되, 한 번 편성해 본 브라우저는 그 설정을 그대로 되살려
   새로고침해도 같은 표를 본다. 「리셋」은 이 기억까지 지운다. */
const SOURCE_KEY = 'iv-admin-source'
const APPLIED_KEY = 'iv-admin-applied'
const RAIL_KEY = 'iv-admin-rail-open'

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null                                  // 사생활 보호 모드 등 — 기억만 못 할 뿐 화면은 돈다
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 위와 같다 */
  }
}

function drop(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 위와 같다 */
  }
}

const readSource = (): Source | null => {
  const v = readJson<string>(SOURCE_KEY)
  return v === 'portal' || v === 'excel' ? v : null
}

/* 다섯 작업 화면(①~⑤)의 머리글은 같은 문장으로 끝난다 —
   막혔을 때 갈 곳이 화면마다 다르면 그것은 안내가 아니라 미로다. */
const HELP_LINE =
  '화면 사용법은 상단 「안내」에서 순서대로 볼 수 있고, 궁금한 점은 우측 하단 도움말 챗봇에 물어보시면 됩니다.'

/** 페이지 머리 설명 — 앞 덩어리는 누가 무엇을 하는 화면인가, 뒷 덩어리는 막혔을 때 갈 곳 */
function PageIntro({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <span className="mt-1 block">{HELP_LINE}</span>
    </>
  )
}

/** 간사 화면에서 아직 자료가 없을 때 — 왼쪽 1단계에서 무엇을 고를지부터 말한다 */
function EmptyState({ source }: { source: Source }) {
  return (
    <div className="portal-panel px-5 py-12 text-center">
      <div className="text-[13px] font-bold">아직 편성할 자료가 없습니다</div>
      <p className="portal-copy mt-2 text-[11px] text-muted">
        {source === 'portal' ? (
          <>
            ① 희망자 취합에서 각 팀이 희망자를 고르면 여기에 바로 잡힙니다.
            <br />
            엑셀로 진행하시려면 왼쪽 1단계에서 「희망지원자 엑셀 업로드」를 고르시면 됩니다.
          </>
        ) : (
          <>
            왼쪽 1단계에 취합파일과 희망지원자 엑셀을 끌어다 놓으시면 됩니다.
            <br />
            신청 포털에서 내보낸 .json 을 놓아도 됩니다.
          </>
        )}
      </p>
    </div>
  )
}

/** 자료는 읽었고 아직 편성 전 — 2~4단계를 확인하고 「편성하기」를 누르는 자리 */
function ReadyState({ payload, onRun }: { payload: Payload; onRun: () => void }) {
  return (
    <div data-admin-ready className="portal-panel px-5 py-12 text-center">
      <div className="portal-eyebrow">편성 대기</div>
      <div className="mt-2 text-[18px] font-bold">
        지원자 {payload.apps.length}명 · 신청 {payload.meta.requests_matched}건을 읽었습니다
      </div>
      <p className="portal-copy mt-2 text-[11px] text-muted">
        왼쪽 2~4단계(일정 · 표 크기 · 제약)를 확인한 뒤 「편성하기」를 누르면 표가 만들어집니다.
      </p>
      <Button className="mt-5" size="lg" onClick={onRun}>
        편성하기
      </Button>
    </div>
  )
}

/**
 * 재편성 경고.
 *
 * 여기서 거짓말을 하면 안 된다 — A절이 보장하는 것은 **확정 통보분은 재편성해도 움직이지
 * 않는다** 는 것이고, 실제로 사라지는 것은 손으로 옮긴 배치와 아직 확정하지 않은 자리다.
 * "전부 다시 짜집니다" 라고 겁을 주면 확정이 무엇을 지켜 주는지 화면이 스스로 부정하게 된다.
 */
function RerunDialog({ busy, onSave, onGo, onCancel }: {
  busy: boolean
  onSave: () => void
  onGo: () => void
  onCancel: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div className="fixed inset-0 z-[68] flex items-center justify-center p-4" data-rerun-dialog>
      <div className="absolute inset-0 bg-ink/45" onClick={onCancel} aria-hidden="true" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rerun-title"
        onKeyDown={e => { if (e.key === 'Escape') onCancel() }}
        className="portal-panel relative w-full max-w-[520px] overflow-hidden bg-white shadow-xl outline-none"
      >
        <div className="border-b border-line px-5 py-3">
          <h2 id="rerun-title" className="text-[13px] font-bold">바꾼 설정으로 다시 편성</h2>
        </div>
        <div className="px-5 py-4">
          <ul className="space-y-2">
            <li className="portal-copy flex gap-2 text-[11px] leading-relaxed">
              <span aria-hidden="true" className="mt-[3px] shrink-0 text-crimson">✓</span>
              <span>
                <strong>확정 통보분은 움직이지 않습니다.</strong> 자물쇠가 붙은 자리는 다시 편성해도
                같은 날 같은 세션 같은 조에 그대로 있습니다.
              </span>
            </li>
            <li className="portal-copy flex gap-2 text-[11px] leading-relaxed">
              <span aria-hidden="true" className="mt-[3px] shrink-0 text-warning">!</span>
              <span>
                사라지는 것은 손으로 옮긴 배치와 아직 확정하지 않은 자리입니다.
                새 설정으로 자동 편성이 다시 돌기 때문입니다.
              </span>
            </li>
          </ul>
          <p className="portal-copy mt-3 rounded-md bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted">
            지금 표를 남겨 두려면 「저장하고 계속」을 누릅니다. 수동 재배치의 「버전 저장」과
            같은 자리에 버전으로 남아 언제든 복원할 수 있습니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <Button variant="outline" size="sm" data-rerun-cancel onClick={onCancel}>
            취소
          </Button>
          <Button variant="outline" size="sm" data-rerun-go onClick={onGo}>
            그냥 계속
          </Button>
          <Button size="sm" disabled={busy} data-rerun-save onClick={onSave}>
            {busy ? <><Spinner className="size-3" />저장 중…</> : '저장하고 계속'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* 로딩 표시는 200ms 를 넘길 때만 보인다 — IndexedDB 읽기는 대개 수십 ms 라
   "불러오는 중" 이 스치듯 떴다 사라지는 깜빡임이 됐다. 짧은 로딩은 아무것도 안 보여준다 */
function useSlowLoading(loading: boolean): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!loading) { setSlow(false); return }
    const t = setTimeout(() => setSlow(true), 200)
    return () => clearTimeout(t)
  }, [loading])
  return slow
}

export default function App() {
  const { route, navigate } = useRoute()
  const [payload, setPayload] = useState<Payload | null>(null)
  const [files, setFiles] = useState<string[]>([])
  /** ① 신청 경로로 지금 잡히는 규모 — 1단계 카드가 고르기 전에 보여준다 */
  const [portal, setPortal] = useState({ apps: 0, requests: 0 })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [cfg, setCfg] = useState<Cfg>(() => readJson<Cfg>(APPLIED_KEY) ?? DEFAULTS)
  /* 「편성하기」를 눌렀을 때의 설정 스냅샷. null 이면 아직 편성 전 — 표를 그리지 않는다.
     이미 한 번 눌러 본 브라우저는 그 설정이 localStorage 에 남아 새로고침해도 표가 살아난다. */
  const [applied, setApplied] = useState<Cfg | null>(() => readJson<Cfg>(APPLIED_KEY))
  /** 1단계에서 고른 자료. 고른 적이 없으면 ① 신청이 기본이다 */
  const [source, setSourceState] = useState<Source>(() => readSource() ?? 'portal')
  const sourcePicked = useRef(readSource() !== null)
  const [masked, setMasked] = useState(false)
  const [links, setLinks] = useState(getLinks)
  /** 화면별 사용법 영상 — 누르기 전에는 YouTube 에 연결하지 않는다 */
  const [videoOpen, setVideoOpen] = useState(false)
  /* 화면을 옮기면 닫는다 — 「지원자 안내」로 넘어갔는데 앞 화면의 영상이 떠 있으면 안 된다 */
  useEffect(() => setVideoOpen(false), [route])
  /** 왼쪽 레일 — 햄버거로 접으면 표가 문서 전체 폭을 쓴다 */
  const [railOpen, setRailOpen] = useState(() => readJson<boolean>(RAIL_KEY) !== false)
  /** 편성 뒤 레일은 운영 모드다 — 1~4단계는 한 줄 요약으로 접히고 이 값이 다시 편다 */
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  const [rerunAsk, setRerunAsk] = useState(false)
  /* 인쇄용 진행표 모드 — 격자 대신 A4 로 나갈 문서를 미리보기로 보여준다 */
  const [sheets, setSheets] = useState(false)
  /* 역할로 들어가기 — 고르면 이동줄이 그 역할의 단계만 남는다. 심사 기본값은 전체 보기(null) */
  const [role, setRoleState] = useState<ViewRole | null>(getRole)
  const pickRole = useCallback(
    (r: ViewRole | null) => {
      setRole(r)
      setRoleState(r)
      if (r) navigate(ROLE_HOME[r])
    },
    [navigate],
  )
  /* ① 포털 안의 HR/팀 화면 전환 — 페이지 제목(PortalShell)이 화면 따라 바뀌어야 해서 여기 둔다.
     저장 키는 정적 포털 시절 그대로다 — 이미 고른 담당자의 화면이 유지된다.
     기본은 **HR 화면**이다: 흐름이 HR 의 명단 업로드·전달에서 시작하므로,
     아무것도 고르지 않은 사람에게 팀 화면을 먼저 보이면 빈 목록부터 마주하게 된다. */
  const [portalRole, setPortalRole] = useState<'team' | 'hr'>(() =>
    localStorage.getItem('candidate-portal-role') === 'team' ? 'team' : 'hr')
  const pickPortalRole = useCallback((r: 'team' | 'hr') => {
    localStorage.setItem('candidate-portal-role', r)
    setPortalRole(r)
  }, [])

  /* 서버 시절에는 /api/applicants · /api/files 를 불렀다.
     이제 같은 일을 브라우저 안에서 한다 — 엑셀 원본은 IndexedDB 에 있다.
     자동 편성은 없다: 표는 오직 「편성하기」와 저장된 설정 복원으로만 생긴다. */
  /* 읽기가 겹칠 수 있다 — 자료를 고르자마자 엑셀을 올리면 두 번이 나란히 돈다.
     늦게 시작한 쪽만 화면에 쓴다: 먼저 시작한 쪽은 업로드 중간의 파일 목록을 읽고 있을 수 있다. */
  const loadSeq = useRef(0)
  const load = useCallback(async (src: Source) => {
    const mine = ++loadSeq.current
    const fresh = () => mine === loadSeq.current
    setLoading(true)
    setLoadError(null)
    try {
      const names = await listFiles()
      if (!fresh()) return
      setFiles(names)
      const scale = await requestScale().catch(() => ({ apps: 0, requests: 0 }))
      if (!fresh()) return
      setPortal(scale)
      setDataSource(src)
      let p: Payload | null = null
      try {
        p = await loadPayload()
      } catch (e) {
        /* 고른 자료가 아직 비어 있다 — 빈 화면이 맞다. 엑셀이 있는데 못 읽은 것만 진짜 오류다 */
        if (src === 'excel' && names.length) throw e
        p = null
      }
      if (!fresh()) return
      /* 아직 자료를 고른 적이 없는데 신청은 없고 엑셀만 있다(백업 복원 등) —
         고르지 않은 사람에게 빈 화면을 내미느니 있는 쪽으로 맞춰 준다.
         남겨 두는 이유는 다음 로드에서 같은 왕복을 되풀이하지 않기 위해서다. */
      if (!p && !sourcePicked.current && src === 'portal' && names.length) {
        writeJson(SOURCE_KEY, 'excel')
        setSourceState('excel')
        return
      }
      setPayload(p)
    } catch (e) {
      if (!fresh()) return
      setLoadError(e instanceof Error ? e.message : String(e))
      setPayload(null)
    } finally {
      if (fresh()) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(source)
  }, [load, source])

  /* ① 포털이 같은 문서 안의 라우트가 되면서, 포털에서 신청하고 ②로 넘어와도 문서가 다시
     로드되지 않는다(별도 페이지 시절에는 전체 네비게이션이 곧 재로딩이었다).
     그래서 포털을 **떠날 때** 파이프라인을 다시 읽는다 — 방금 한 신청이 바로 편성에 잡힌다. */
  const prevRoute = useRef(route)
  useEffect(() => {
    if (prevRoute.current === 'portal' && route !== 'portal') void load(source)
    prevRoute.current = route
  }, [route, load, source])

  /* 자료가 바뀌었다(업로드·삭제·백업 복원) — 표를 접고 편성하기를 다시 거치게 한다 */
  const onDataChanged = useCallback(() => {
    setApplied(null)
    drop(APPLIED_KEY)
    void load(source)
  }, [load, source])

  /** 1단계에서 자료를 고른다 — 경로가 바뀌면 지금 표는 근거를 잃으므로 함께 접는다 */
  const pickSource = useCallback((next: Source) => {
    sourcePicked.current = true
    writeJson(SOURCE_KEY, next)
    setApplied(null)
    drop(APPLIED_KEY)
    setSettingsOpen(false)
    setSourceState(next)
  }, [])

  /** 지금 화면의 설정으로 편성한다 — 레일 아래 「편성하기」가 부른다 */
  const runSchedule = useCallback(() => {
    const next = structuredClone(cfg)
    setApplied(next)
    writeJson(APPLIED_KEY, next)
    setSettingsOpen(false)
  }, [cfg])

  /* 편성에 실제로 쓰는 설정 — 편성 전에는 화면 편집값을 그대로 미리보기(하한 계산 등)에 쓴다 */
  const cfgRun = applied ?? cfg
  /* 편성하기를 누른 뒤 설정을 바꾸면 표와 어긋난다 — 버튼이 「다시 편성」으로 바뀐다 */
  const dirty = useMemo(
    () => applied !== null && JSON.stringify(applied) !== JSON.stringify(cfg),
    [applied, cfg],
  )

  /* A절 변경 대응 — 확정 통보분과 취소·추가·교체를 여기서 정하고,
     그 결과(대상 명단 · 고정 좌표)를 그대로 편성에 넘긴다. 엔진은 손대지 않는다. */
  const ch = useChange(payload, cfgRun)
  const cfgPinned = useMemo<Cfg>(
    () => ({ ...cfgRun, pinned: ch.pins.length ? ch.pins : null }),
    [cfgRun, ch.pins],
  )
  /* 편성 전에는 엔진에 빈 명단을 넘긴다 — 표도 검증도 만들지 않는다 */
  const auto = useSchedule(applied ? ch.apps : NO_APPS, cfgPinned)
  const m = useManual(ch.apps, cfgPinned, auto.result)
  /* 소요일 하한은 편성 전에도 보여준다 — 설정을 확인하는 단계에서 필요한 숫자다 */
  const minPreview = useMemo(() => Sched.minDays(ch.apps, cfgRun), [ch.apps, cfgRun])

  /* 수동 편집 중이면 그 격자를 기준으로 검증·블록을 다시 계산한다.
     뷰는 자동/수동을 구분하지 않는다 — state.result 하나만 본다. */
  const state = useMemo<ScheduleState>(
    () =>
      m.edited
        ? { ...auto, result: m.edited, validation: Sched.validate(m.edited), blocks: Sched.blocksOf(m.edited.placed) }
        : auto,
    [auto, m.edited]
  )
  /* 통보 기준 대비 무엇이 바뀌었나 — A-6. 확정을 한 번도 안 눌렀으면 기준이 없어 비어 있다 */
  const diff = useMemo(
    () => diffOf(ch.baseline, state.result, ch.names),
    [ch.baseline, ch.names, state.result],
  )
  const movedNames = useMemo(() => {
    const by = new Map(state.result?.placed.map(p => [p.app.id, p]) ?? [])
    return m.movedIds.map(id => nameOf(by.get(id)?.app.name, masked))
  }, [m.movedIds, state.result, masked])
  const tour = useTour(route)
  const slowLoading = useSlowLoading(loading)
  const set = (patch: Partial<Cfg>) => setCfg(c => ({ ...c, ...patch }))
  const onLink = (room: number, url: string) => setLinks(setLink(room, url))

  const toggleRail = useCallback(() => {
    setRailOpen(v => {
      writeJson(RAIL_KEY, !v)
      return !v
    })
  }, [])

  /** 1~4단계를 전부 기본값으로 — 고른 자료와 지금 표까지 함께 되돌린다 */
  const resetAll = useCallback(() => {
    if (!confirm(
      '1~4단계를 모두 기본값으로 되돌립니다.\n' +
      '고른 자료와 지금 만든 표도 함께 사라집니다 (올린 엑셀은 지우지 않습니다).\n\n되돌릴까요?',
    )) return
    setCfg(DEFAULTS)
    setApplied(null)
    drop(APPLIED_KEY)
    m.revert()
    sourcePicked.current = false
    drop(SOURCE_KEY)
    setSettingsOpen(false)
    setSourceState('portal')
  }, [m])

  /** 사람이 알아볼 이름으로 자동 작명 — 「재편성 전 · 8세션 4조 · 8월 3일 14:30」 */
  const rerunLabel = useCallback(() => {
    const d = new Date()
    const p2 = (n: number) => String(n).padStart(2, '0')
    const rooms = state.result?.cfg.rooms ?? 0
    return `재편성 전 · ${cfgRun.sessions}세션 ${rooms}조 · ${d.getMonth() + 1}월 ${d.getDate()}일 ${p2(d.getHours())}:${p2(d.getMinutes())}`
  }, [cfgRun.sessions, state.result])

  /* 설정을 바꾼 뒤 다시 편성하는 것만 되묻는다 — 처음 편성은 잃을 것이 없다 */
  const onRunClick = useCallback(() => {
    if (dirty) setRerunAsk(true)
    else runSchedule()
  }, [dirty, runSchedule])

  /* 상단 안내 두 짝 — 글(Tour)과 영상. 화면이 셋으로 갈려 그려지므로(홈 · ① 포털 · 나머지)
     여기서 한 번 만들어 세 곳에 같은 것을 넘긴다. 영상이 없는 화면은 버튼이 안 뜬다. */
  const video = VIDEOS[route]
  const helpSlot = (
    <span className="flex items-center gap-2">
      <TourButton ctl={tour} />
      {video && <VideoGuideButton onOpen={() => setVideoOpen(true)} />}
    </span>
  )
  const videoModal =
    video && videoOpen ? <VideoGuide video={video} onClose={() => setVideoOpen(false)} /> : null

  if (route === 'home') {
    return (
      <PortalShell
        route={route}
        title="면접 AX"
        description="면접 전 과정의 이해관계자별 화면"
        context="Demo mode"
        role={role}
        onRoleChange={pickRole}
        onNavigate={navigate}
        help={helpSlot}
      >
        <HomeView onNavigate={navigate} />
        <Tour ctl={tour} />
        {videoModal}
      </PortalShell>
    )
  }

  /* ① 신청 포털 — 편성 파이프라인(payload·엔진)과 무관하게 자기 데이터(usePortal)로 돈다.
     제목은 HR/팀 화면을 따라간다 — 두 화면이 하는 일이 아예 다르기 때문이다. */
  if (route === 'portal') {
    return (
      <PortalShell
        route={route}
        title={portalRole === 'hr' ? '면접 희망자 취합 · 각 조직 전달' : '면접 희망 지원자 찾기'}
        description={
          portalRole === 'hr' ? (
            <PageIntro>
              HR 담당자가 보는 화면입니다. 지원자 명단 엑셀을 올려 각 조직에 전달하고, 팀별 희망자
              선택 현황을 실시간으로 확인한 뒤 「희망자 취합 마감」으로 전 팀의 선택을 잠급니다.
              올린 명단은 이 브라우저 안에서만 읽습니다.
            </PageIntro>
          ) : (
            <PageIntro>
              팀 담당자가 보는 화면입니다. HR 이 전달한 지원자 목록에서 우리 팀이 면접할 희망자를
              고르고 면접관을 지정합니다. 다 고른 뒤 「희망자 선택 완료」를 누르면 HR 화면의 팀별
              현황에 곧바로 반영됩니다.
            </PageIntro>
          )
        }
        role={role}
        onRoleChange={pickRole}
        onNavigate={navigate}
        help={helpSlot}
      >
        <PortalView role={portalRole} onRoleChange={pickPortalRole} onNavigate={navigate} />
        <Tour ctl={tour} />
        {videoModal}
      </PortalShell>
    )
  }

  /* 설명은 **누가 · 무엇을 · 막히면 어디를** 세 가지가 드러나야 한다 — 역할별로 화면이 갈리므로
     처음 들어온 담당자가 "여기가 내 화면인가" 를 이 자리에서 판단한다.
     되는 것만 적는다(HomeView 의 features 와 같은 규칙). */
  const page = {
    applicant: {
      title: '나의 면접 일정',
      description: (
        <PageIntro>
          지원자가 보는 화면입니다. 본인 면접의 날짜·시간·조와 참여 팀을 확인하고, 온라인 면접방에
          바로 입장합니다. 다른 지원자의 정보는 보이지 않습니다.
        </PageIntro>
      ),
    },
    team: {
      title: '면접관팀 일정',
      description: (
        <PageIntro>
          팀 담당자와 면접관이 보는 화면입니다. 우리 팀이 참여하는 면접 건수와 연속 입장 블록을
          확인하고, 블록마다 Webex 면접방으로 입장합니다. 아래 시간표는 우리 팀 일정만 진하게
          보여 줍니다.
        </PageIntro>
      ),
    },
    interview: {
      title: '면접 진행 워크스페이스',
      description: (
        <PageIntro>
          면접 당일 면접관이 보는 화면입니다. 오늘 맡은 면접을 고르면 지원자 정보와 접속 정보가 한
          화면에 열리고, 질문 초안을 만들고 면접 노트를 기록합니다. 생년월일·성별·국적·병역·학점과
          어학 정보는 이 화면에 표시하지 않습니다.
        </PageIntro>
      ),
    },
    admin: {
      title: '전체 면접 일정 운영',
      description: (
        <PageIntro>
          HR 간사가 보는 화면입니다. 왼쪽 1~4단계에서 자료·일정·표 크기·제약을 정해 편성표를 만들고,
          제약 위반과 미배정을 확인한 뒤 필요한 자리는 손으로 옮깁니다. 통보 뒤 생기는 취소·추가·면접관
          교체도 이 화면에서 처리합니다.
        </PageIntro>
      ),
    },
  }[route]

  /* 편성한 뒤 레일 맨 위는 **결과를 말하는 줄**이다.
     「8세션 · 4조 · 3일」 은 결과가 아니라 설정이라, 그것만 회색으로 깔아 두니 무엇이 끝났는지가
     눈에 안 들어왔다. 위에 편성 결과를 크림슨으로 세우고 설정 요약은 그 아래 잔글씨로 내린다.
     숫자는 전부 실제 결과에서 뽑는다 — 지어낸 수는 한 줄도 없다. */
  const runDays = state.result ? new Set(state.result.placed.map(p => p.day)).size : 0
  const railSummary = state.result
    ? `${cfgRun.sessions}세션 · ${state.result.cfg.rooms}조 · ${runDays}일`
    : ''
  /* 미배정이 남았으면 「완료」라고 하지 않는다 — 그것이 곧 거짓말이다 */
  const railResult = state.result
    ? state.result.unplaced.length
      ? `편성 ${state.result.placed.length}명 · ${runDays}일 · 미배정 ${state.result.unplaced.length}명`
      : `편성 완료 · ${state.result.placed.length}명 · ${runDays}일`
    : ''
  /* 1단계만은 상태가 진짜로 있다 — 엑셀도 신청도 없으면 여기서부터 시작해야 한다.
     읽는 중에는 아직 모르는 일이라 말하지 않는다(깜빡임이 곧 거짓말이 된다) */
  const noData = !payload && !loading
  /* 편성 결과가 있으면 1~4단계는 접힌다 — 그 자리의 주인공은 변경 대응과 수동 배치다 */
  const showSteps = !state.result || settingsOpen

  const adminActions =
    route === 'admin' ? (
      <>
        <Button
          variant="outline"
          size="sm"
          data-admin-rail-toggle
          aria-pressed={railOpen}
          aria-label={railOpen ? '설정 레일 접기' : '설정 레일 펼치기'}
          onClick={toggleRail}
        >
          <Menu aria-hidden="true" size={15} />
          {railOpen ? '설정 접기' : '설정 펼치기'}
        </Button>
        <span data-tour="export" className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-3 text-[11px] font-bold">
            <Switch checked={masked} onCheckedChange={setMasked} />
            개인정보 마스킹
          </label>
          <Button variant="outline" size="sm" onClick={() => void load(source)} disabled={loading}>
            재파싱
          </Button>
          <Button
            variant="outline"
            size="sm"
            data-print-sheets-open
            disabled={!state.result}
            onClick={() => setSheets(v => !v)}
          >
            진행표 인쇄
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!state.result}
            onClick={() => state.result && exportSchedule(state.result, state.blocks, links, masked)}
          >
            일정 CSV
          </Button>
          <Button
            size="sm"
            disabled={!state.result}
            onClick={() => state.result && exportBlocks(state.result, state.blocks, links, masked)}
          >
            블록 CSV
          </Button>
        </span>
        {/* 백업은 단계가 아니다 — 레일의 1~4단계 순서에 섞이지 않게 헤더에서 대화상자로 연다 */}
        <Button variant="outline" size="sm" data-tour="backup" data-backup-open onClick={() => setBackupOpen(true)}>
          백업
        </Button>
      </>
    ) : undefined

  return (
    <PortalShell
      route={route}
      title={page.title}
      description={page.description}
      role={role}
      onRoleChange={pickRole}
      context={
        <span className={loading ? 'inline-flex items-center gap-1.5' : undefined}>
          {loading
            ? slowLoading && <><Spinner className="size-3" />불러오는 중…</>
            : payload
              ? `파일 ${payload.meta.files}개 · 요청 ${payload.meta.requests_total}건 → 매칭 ${payload.meta.requests_matched}건 · 대상 ${payload.apps.length}명`
              : '데이터 없음'}
        </span>
      }
      actions={adminActions}
      onNavigate={navigate}
      help={helpSlot}
    >
      <Tour ctl={tour} />
      {videoModal}
      {route === 'admin' && backupOpen && (
        <BackupDialog onClose={() => setBackupOpen(false)} onDone={onDataChanged} />
      )}
      {route === 'admin' && rerunAsk && (
        <RerunDialog
          busy={m.busy}
          onCancel={() => setRerunAsk(false)}
          onGo={() => { setRerunAsk(false); runSchedule() }}
          onSave={() => {
            void m.save(rerunLabel()).then(() => {
              setRerunAsk(false)
              runSchedule()
            })
          }}
        />
      )}
      {loadError && (
        <div className="portal-panel mb-4 border-error bg-error-soft px-4 py-3 text-[11px]">
          <span className="font-bold text-error">데이터를 읽지 못했습니다</span>
          <div className="portal-copy mt-1 text-[11px] text-muted">{loadError}</div>
        </div>
      )}

      {/* ⚠ 간사 화면은 **읽는 동안에도 레일을 내리지 않는다.**
          예전에는 loading 이면 화면 전체를 로딩 표시로 갈아끼웠는데, 그러면 파일을 올릴 때마다
          업로더가 통째로 사라졌다 다시 생긴다 — 새로 생긴 `<input>` 은 방금 고른 파일을 모른다.
          실제로 "올렸는데 목록에 안 뜨는" 일이 났다. 로딩은 오른쪽 본문에서만 말한다. */}
      {loading && route !== 'admin' ? (
        /* 200ms 안에 끝나는 로딩은 빈 자리만 잡는다 — 문구가 스치면 그것이 곧 깜빡임이다 */
        slowLoading && (
          <div className="portal-panel flex items-center justify-center gap-2.5 px-5 py-12 text-[11px] text-muted" role="status">
            <Spinner />
            일정 데이터를 불러오는 중입니다.
          </div>
        )
      ) : /* 간사 화면은 자료가 없어도 레일을 띄운다 —
             엑셀이 서버 폴더가 아니라 여기서만 들어오므로, 비었다고 감추면 올릴 방법이 없어진다 */
      route === 'admin' && sheets && state.result ? (
        /* 진행표 모드 — 레일 없이 문서 전체 폭. 인쇄하면 이 미리보기가 그대로 나간다 */
        <PrintSheets result={state.result} links={links} masked={masked} onClose={() => setSheets(false)} />
      ) : route === 'admin' ? (
        <div
          className={cn(
            'grid min-w-0 gap-4 xl:items-start',
            railOpen && 'xl:grid-cols-[340px_minmax(0,1fr)]',
          )}
        >
          {railOpen && (
            <aside
              data-admin-settings-sidebar
              aria-label="편성 단계"
              /* 헤더가 sticky 라 그 아래(88px)부터 붙는다.
                 높이는 **레일이 처음부터 한 화면에 들어오도록** 잡았다. 이 화면의 주 버튼
                 (편성하기)이 레일 맨 아래에 있어서, 스크롤해야 보이면 순서의 끝이 사라진다.
                 단계 카드가 넘치면 레일 안쪽이 스크롤된다 — 그쪽이 낫다.

                 덜어 내는 값은 **레일이 시작하는 y 좌표보다 커야 한다** (bottom = top + (vh - 덜어낸값)).
                 페이지 머리에 「안내·챗봇」 한 줄이 붙으면서 시작점이 185px → 225px 로 내려갔다.
                 12.5rem(200px)으로는 아래가 넘쳐 끝단 검사가 잡았다. 15rem(240px)이면
                 어떤 화면 높이에서도 bottom = vh - 15px 로 들어온다. */
              className="portal-panel no-print flex max-h-[560px] flex-col overflow-hidden xl:sticky xl:top-[88px] xl:max-h-[calc(100dvh-15rem)]"
            >
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-surface p-2">
                {/* 편성 뒤에는 1~4단계가 이 한 장으로 접힌다 — 누르면 다시 펴진다.
                    맨 윗줄이 결과(편성 완료 · N명 · N일), 아랫줄이 그 표를 만든 설정이다 */}
                {state.result && (
                  <button
                    type="button"
                    data-admin-settings-toggle
                    aria-expanded={settingsOpen}
                    onClick={() => setSettingsOpen(v => !v)}
                    className="portal-panel flex w-full items-center gap-2 px-3 py-2 text-left hover:border-line-strong"
                  >
                    <span className="min-w-0">
                      <span data-admin-result-banner className="tnum block truncate text-[13px] font-bold text-crimson">
                        {railResult}
                      </span>
                      <span className="tnum mt-0.5 block truncate text-[10px] text-muted">{railSummary}</span>
                    </span>
                    <span className="ml-auto shrink-0 text-[10px] font-bold text-crimson">
                      {settingsOpen ? '설정 접기' : '설정 열기'}
                    </span>
                  </button>
                )}

                {showSteps && (
                  <>
                    {/* 1단계 — 무엇으로 편성할 것인가. 여기서 고른 것이 곧 파이프라인이 읽는 자료다 */}
                    <StepCard
                      data-admin-step="1"
                      n={1}
                      title="자료"
                      note={source === 'portal' ? '① 신청' : '엑셀'}
                      warn={noData && '편성할 자료가 아직 없습니다. 이 단계에서 시작합니다'}
                    >
                      <div role="radiogroup" aria-label="편성에 쓸 자료" className="grid gap-1.5">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={source === 'portal'}
                          disabled={portal.requests === 0}
                          data-admin-source="portal"
                          onClick={() => pickSource('portal')}
                          className={cn(
                            'flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
                            source === 'portal' ? 'border-crimson bg-crimson-soft' : 'border-line hover:border-line-strong',
                            portal.requests === 0 && 'opacity-50',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'mt-0.5 flex size-3.5 flex-none items-center justify-center rounded-full border',
                              source === 'portal' ? 'border-crimson' : 'border-line-strong',
                            )}
                          >
                            {source === 'portal' && <span className="size-1.5 rounded-full bg-crimson" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[11px] font-bold">① 희망자 취합에서 받은 신청으로 진행</span>
                            <span className="tnum mt-0.5 block text-[10px] text-muted">
                              {portal.requests > 0
                                ? `지원자 ${portal.apps}명 · 신청 ${portal.requests}건`
                                : '아직 받은 신청이 없습니다'}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={source === 'excel'}
                          data-admin-source="excel"
                          onClick={() => pickSource('excel')}
                          className={cn(
                            'flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
                            source === 'excel' ? 'border-crimson bg-crimson-soft' : 'border-line hover:border-line-strong',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'mt-0.5 flex size-3.5 flex-none items-center justify-center rounded-full border',
                              source === 'excel' ? 'border-crimson' : 'border-line-strong',
                            )}
                          >
                            {source === 'excel' && <span className="size-1.5 rounded-full bg-crimson" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[11px] font-bold">희망지원자 엑셀 업로드</span>
                            <span className="tnum mt-0.5 block text-[10px] text-muted">
                              {files.length > 0 ? `파일 ${files.length}개` : '취합파일 없이 회신 파일만으로도 됩니다'}
                            </span>
                          </span>
                        </button>
                      </div>

                      {/* 왜 못 고르는지 한 줄 — 비활성만 해 두면 고장으로 읽힌다 */}
                      {portal.requests === 0 && (
                        <p
                          data-admin-source-note
                          className="portal-copy mt-2 rounded-md bg-surface px-2.5 py-2 text-[10px] leading-relaxed text-muted"
                        >
                          ① 희망자 취합에서 각 팀이 희망자와 면접관을 지정하면 여기에 잡힙니다.
                          {/* 이미 엑셀로 가고 있는 사람에게 엑셀을 다시 권하지 않는다 */}
                          {source === 'portal' && ' 지금은 「희망지원자 엑셀 업로드」로 진행합니다.'}
                        </p>
                      )}

                      {source === 'excel' && (
                        <div className="mt-2">
                          <Uploader files={files} onDone={onDataChanged} />
                        </div>
                      )}
                    </StepCard>

                    <ParamPanel
                      cfg={cfg}
                      set={set}
                      min={minPreview}
                      rooms={state.result?.cfg.rooms ?? (typeof cfgRun.rooms === 'number' ? cfgRun.rooms : 4)}
                      links={links}
                      onLink={onLink}
                    />
                  </>
                )}

                {/* 편성 뒤 레일의 주인공 — 통보 확정·취소·추가·면접관 교체와 수동 재배치 */}
                {state.result && payload && (
                  <>
                    <ChangeBar ch={ch} result={state.result} payload={payload} masked={masked} />
                    <ManualBar m={m} movedNames={movedNames} />
                  </>
                )}
              </div>
              {/* 레일 아래 고정 — 1~4단계를 확인했으면 여기서 표가 만들어진다 */}
              <div className="border-t border-line bg-white p-3">
                {dirty && (
                  <p className="portal-copy mb-2 rounded-md bg-warning-soft px-3 py-2 text-[11px] leading-snug text-warning">
                    설정이 바뀌었습니다. 다시 편성해야 표에 반영됩니다.
                  </p>
                )}
                <div className="flex gap-2">
                  {/* 운영 모드에서는 「다시 편성하기」를 보조로 낮춘다 — 이미 표가 있는데 가장 진한
                      버튼이 그 표를 다시 짜는 동작이면 시선이 잘못된 곳으로 간다. 설정을 바꾼
                      뒤(dirty)에만 주 버튼으로 돌아온다: 그때는 표와 설정이 어긋나 있어 다시
                      편성하는 것이 진짜 다음 할 일이다. */}
                  <Button
                    data-run-schedule
                    variant={state.result && !dirty ? 'outline' : 'default'}
                    className="min-w-0 flex-1"
                    size="lg"
                    disabled={!payload}
                    onClick={onRunClick}
                  >
                    {applied ? (dirty ? '바꾼 설정으로 편성' : '다시 편성') : '편성하기'}
                  </Button>
                  <Button data-admin-reset variant="outline" size="lg" className="shrink-0" onClick={resetAll}>
                    리셋
                  </Button>
                </div>
              </div>
            </aside>
          )}
          <main className="min-w-0 space-y-3">
            {/* 읽는 동안의 표시는 여기서만 한다 — 레일(업로더)은 그대로 서 있어야 한다 */}
            {loading && slowLoading ? (
              <div className="portal-panel flex items-center justify-center gap-2.5 px-5 py-12 text-[11px] text-muted" role="status">
                <Spinner />
                일정 데이터를 불러오는 중입니다.
              </div>
            ) : state.result && payload ? (
              <>
                {state.validation && <ConstraintCards validation={state.validation} />}
                {/* 변경이 실제로 생겼을 때만 뜬다 — 확정 전에는 화면이 지금 그대로다 */}
                {ch.baseline && (diff.changes.length > 0 || ch.stuck.length > 0) && (
                  <NotifyPanel
                    result={state.result}
                    diff={diff}
                    baselineAt={ch.baseline.at}
                    stuck={ch.stuck}
                    links={links}
                    masked={masked}
                    onNotified={() => state.result && ch.markNotified(state.result)}
                  />
                )}
                <AdminView
                  result={state.result}
                  links={links}
                  masked={masked}
                  locked={ch.locked}
                  onMove={m.move}
                  hintsFor={m.hintsFor}
                />
              </>
            ) : payload && !applied ? (
              <ReadyState payload={payload} onRun={runSchedule} />
            ) : (
              !state.blocked && <EmptyState source={source} />
            )}
          </main>
        </div>
      ) : state.result && payload ? (
        route === 'team' ? (
          <TeamView state={state} result={state.result} links={links} masked={masked} />
        ) : route === 'applicant' ? (
          <ApplicantView result={state.result} blocks={state.blocks} links={links} masked={masked} />
        ) : (
          <InterviewView result={state.result} links={links} masked={masked} />
        )
      ) : (
        !state.blocked && (
          <div className="portal-panel px-5 py-12 text-center">
            <div className="text-[13px] font-bold">
              {payload ? '아직 편성 전입니다' : '편성할 일정 데이터가 없습니다'}
            </div>
            <p className="portal-copy mt-2 text-[11px] text-muted">
              {payload
                ? 'HR 간사 화면에서 1~4단계를 확인하고 「편성하기」를 누르면 여기에 일정이 나타납니다.'
                : 'HR 간사 화면에서 자료를 고르거나 ① 희망자 취합에서 신청을 받으면 편성을 시작할 수 있습니다.'}
            </p>
            <Button className="mt-4" onClick={() => navigate('admin')}>
              HR 간사 화면 열기
            </Button>
          </div>
        )
      )}
    </PortalShell>
  )
}
