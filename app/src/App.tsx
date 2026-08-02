import { useCallback, useEffect, useMemo, useState } from 'react'
import { Sched, type Cfg, type Payload } from '@/core/schedule'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ParamPanel } from '@/components/ParamPanel'
import { ConstraintCards } from '@/components/ConstraintCards'
import { Uploader } from '@/components/Uploader'
import { AdminView } from '@/components/views/AdminView'
import { TeamView } from '@/components/views/TeamView'
import { ApplicantView } from '@/components/views/ApplicantView'
import { InterviewView } from '@/components/views/InterviewView'
import { HomeView } from '@/components/views/HomeView'
import { PortalShell } from '@/components/PortalShell'
import { useSchedule, type ScheduleState } from '@/lib/useSchedule'
import { useManual } from '@/lib/useManual'
import { useChange } from '@/lib/useChange'
import { diffOf } from '@/core/change'
import { ManualBar } from '@/components/ManualBar'
import { ChangeBar } from '@/components/ChangeBar'
import { NotifyPanel } from '@/components/NotifyPanel'
import { BackupBar } from '@/components/BackupBar'
import { Tour, TourButton, useTour } from '@/components/Tour'
import { PrintSheets } from '@/components/PrintSheets'
import { ROLE_HOME, getRole, setRole, type ViewRole } from '@/lib/role'
import { nameOf } from '@/lib/mask'
import { exportBlocks, exportSchedule } from '@/lib/csv'
import { getLinks, setLink } from '@/lib/webex'
import { useRoute } from '@/lib/route'
import { listFiles } from '@/io/files'
import { loadPayload } from '@/io/dataset'

/* 화면 기본값은 **현행 운영 그대로** 다 — 하루 8세션 · 4조.
   엔진 기본값(14세션·자동 산출)은 정원 기준이라 담당자가 처음 보는 표와 다르다.
   여기서 4조를 고정으로 두는 것은 실측 결과다: 8세션 4조 → 3일 · 미배정 0 · 하드 위반 0 으로
   자동 산출(6조)과 소요일이 같으면서 회의실을 둘 덜 쓴다. 조 수는 화면에서 언제든 바꾼다. */
const DEFAULTS: Cfg = { ...Sched.DEFAULT_CFG, rooms: 4, days: 0, sessions: 8, amSessions: 4 }

/* 「편성하기」를 누르기 전에는 엔진에 아무도 넘기지 않는다.
   참조가 매번 새로 만들어지면 useSchedule 이 헛도니 모듈 상수로 고정한다. */
const NO_APPS: never[] = []

/** 간사 화면에서 아직 데이터가 없을 때. 왼쪽 업로더는 그대로 보인다 */
function EmptyState() {
  return (
    <div className="portal-panel px-5 py-12 text-center">
      <div className="text-[15px] font-semibold">편성할 일정 데이터가 없습니다</div>
      <p className="portal-copy mt-2 text-[13px] text-muted">
        왼쪽에 취합파일과 희망지원자 엑셀을 끌어다 놓으세요.
        <br />
        신청 포털을 쓰신다면 포털에서 신청을 받거나 내보낸 .json 을 놓아도 됩니다.
      </p>
    </div>
  )
}

/** 데이터는 읽었고 아직 편성 전 — 운영 설정을 확인하고 「편성하기」를 누르는 자리 */
function ReadyState({ payload, onRun }: { payload: Payload; onRun: () => void }) {
  return (
    <div data-admin-ready className="portal-panel px-5 py-12 text-center">
      <div className="portal-eyebrow">편성 대기</div>
      <div className="mt-2 text-[17px] font-bold">
        지원자 {payload.apps.length}명 · 신청 {payload.meta.requests_matched}건을 읽었습니다
      </div>
      <p className="portal-copy mt-2 text-[13px] text-muted">
        왼쪽 <strong>운영 설정</strong>(시작일 · 표 크기 · 제약)을 확인한 뒤{' '}
        <strong>편성하기</strong>를 누르면 표가 만들어집니다.
      </p>
      <Button className="mt-5" size="lg" onClick={onRun}>
        편성하기
      </Button>
    </div>
  )
}

export default function App() {
  const { route, navigate } = useRoute()
  const [payload, setPayload] = useState<Payload | null>(null)
  const [files, setFiles] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [cfg, setCfg] = useState<Cfg>(DEFAULTS)
  /* 「편성하기」를 눌렀을 때의 설정 스냅샷. null 이면 아직 편성 전이다.
     엑셀을 올리면 null 로 돌아간다 — 담당자가 운영 설정을 확인하고 버튼을 눌러야 표가 생긴다.
     이미 데이터가 있던 브라우저에서는 처음 열 때 기본값으로 바로 편성한다 (아래 load). */
  const [applied, setApplied] = useState<Cfg | null>(null)
  const [masked, setMasked] = useState(false)
  const [links, setLinks] = useState(getLinks)
  /* 인쇄용 진행표 모드 — 격자 대신 A4 로 나갈 문서를 미리보기로 보여준다 */
  const [sheets, setSheets] = useState(false)
  /* 역할로 들어가기 — 고르면 이동줄이 그 역할의 단계만 남는다. 심사 기본값은 전체 보기(null) */
  const [role, setRoleState] = useState<ViewRole | null>(getRole)
  const pickRole = useCallback(
    (r: ViewRole | null) => {
      setRole(r)
      setRoleState(r)
      if (r) {
        const home = ROLE_HOME[r]
        if (home === 'portal') window.location.href = 'portal/index.html'
        else navigate(home)
      }
    },
    [navigate],
  )

  /* 서버 시절에는 /api/applicants · /api/files 를 불렀다.
     이제 같은 일을 브라우저 안에서 한다 — 엑셀 원본은 IndexedDB 에 있다.
     autoRun — 첫 진입에서 데이터가 이미 있으면 버튼 없이 바로 편성한다
     (새로고침할 때마다 편성하기를 다시 누르게 하지 않는다). */
  const load = useCallback(async (opts?: { autoRun?: boolean }) => {
    setLoading(true)
    setLoadError(null)
    try {
      const names = await listFiles()
      setFiles(names)
      /* 엑셀이 없어도 신청 포털 데이터가 있을 수 있다 — 항상 파이프라인에 물어본다.
         (전에는 파일 0개면 바로 null 이라, 같은 PC 의 포털 신청이 화면에 안 잡혔다) */
      let p: Payload | null = null
      try {
        p = await loadPayload()
      } catch (e) {
        if (names.length) throw e            // 파일이 있는데 못 읽었다 — 진짜 오류다
        p = null                             // 파일도 신청도 없다 — 빈 화면이 맞다
      }
      setPayload(p)
      if (opts?.autoRun && p) setApplied(a => a ?? { ...DEFAULTS })
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
      setPayload(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load({ autoRun: true })
  }, [load])

  /* 데이터가 바뀌었다(업로드·삭제·백업 복원) — 표를 접고 편성하기를 다시 거치게 한다 */
  const onDataChanged = useCallback(() => {
    setApplied(null)
    void load()
  }, [load])

  /** 지금 화면의 운영 설정으로 편성한다 — 왼쪽 하단 「편성하기」가 부른다 */
  const runSchedule = useCallback(() => {
    setApplied(structuredClone(cfg))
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
  const set = (patch: Partial<Cfg>) => setCfg(c => ({ ...c, ...patch }))
  const onLink = (room: number, url: string) => setLinks(setLink(room, url))

  if (route === 'home') {
    const status = loading
      ? '일정 데이터를 불러오는 중입니다'
      : payload
        ? `지원자 ${payload.apps.length}명 · 요청 ${payload.meta.requests_matched}건 · 파일 ${payload.meta.files}개`
        : '현재 연결된 일정 데이터가 없습니다'
    return (
      <PortalShell
        route={route}
        title="면접 일정 역할별 데모"
        description="하나의 편성 결과를 네 역할의 실제 업무 흐름에 맞춰 분리했습니다."
        context="Demo mode"
        role={role}
        onRoleChange={pickRole}
        onNavigate={navigate}
        help={<TourButton ctl={tour} />}
      >
        <HomeView
          onNavigate={navigate}
          onPickRole={pickRole}
          status={status}
          measured={{
            ms: state.result ? state.ms : null,
            applicants: state.result?.placed.length ?? null,
            days: state.result?.totalDays ?? null,
            hard: state.validation ? state.validation.r1.length + state.validation.r2.length : null,
            rooms: state.result?.cfg.rooms ?? null,
          }}
        />
        <Tour ctl={tour} />
      </PortalShell>
    )
  }

  const page = {
    applicant: {
      title: '나의 면접 일정',
      description: '지원자 본인의 면접 일시와 입장 정보만 확인하는 모바일 우선 화면입니다.',
    },
    team: {
      title: '면접관팀 일정',
      description: '선택한 팀이 참여하는 면접과 연속 입장 블록을 확인합니다.',
    },
    interview: {
      title: '면접 진행 워크스페이스',
      description: '면접 당일 지원자 정보, 질문 초안, 면접관 노트를 한 화면에서 사용합니다.',
    },
    admin: {
      title: '전체 면접 일정 운영',
      description: 'HR 간사가 운영 설정과 전체 면접 일정을 한 화면에서 관리합니다.',
    },
  }[route]

  const adminActions =
    route === 'admin' ? (
      <span data-tour="export" className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-3 text-[12px] font-semibold">
          <Switch checked={masked} onCheckedChange={setMasked} />
          개인정보 마스킹
        </label>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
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
    ) : undefined

  return (
    <PortalShell
      route={route}
      title={page.title}
      description={page.description}
      role={role}
      onRoleChange={pickRole}
      context={
        <span>
          {loading
            ? '불러오는 중…'
            : payload
              ? `파일 ${payload.meta.files}개 · 요청 ${payload.meta.requests_total}건 → 매칭 ${payload.meta.requests_matched}건 · 대상 ${payload.apps.length}명`
              : '데이터 없음'}
        </span>
      }
      actions={adminActions}
      onNavigate={navigate}
      help={<TourButton ctl={tour} />}
    >
      <Tour ctl={tour} />
      {loadError && (
        <div className="portal-panel mb-4 border-error bg-error-soft px-4 py-3 text-[13px]">
          <span className="font-semibold text-error">데이터를 읽지 못했습니다</span>
          <div className="portal-copy mt-1 text-[12px] text-muted">{loadError}</div>
        </div>
      )}

      {loading ? (
        <div className="portal-panel px-5 py-12 text-center text-[14px] text-muted" role="status">
          일정 데이터를 불러오는 중입니다.
        </div>
      ) : /* 간사 화면은 데이터가 없어도 사이드바(업로드·백업)를 띄운다 —
             엑셀이 서버 폴더가 아니라 여기서만 들어오므로, 비었다고 감추면 올릴 방법이 없어진다 */
      route === 'admin' && sheets && state.result ? (
        /* 진행표 모드 — 사이드바 없이 문서 전체 폭. 인쇄하면 이 미리보기가 그대로 나간다 */
        <PrintSheets result={state.result} links={links} masked={masked} onClose={() => setSheets(false)} />
      ) : route === 'admin' ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start">
          <aside
            data-admin-settings-sidebar
            aria-label="운영 설정"
            /* 헤더가 sticky 라 그 아래(88px)부터 붙는다 */
            className="portal-panel no-print flex max-h-[560px] flex-col overflow-hidden xl:sticky xl:top-[88px] xl:max-h-[calc(100dvh-6.5rem)]"
          >
            <div className="border-b border-line px-4 py-2.5">
              <h2 className="text-[15px] font-bold">운영 설정</h2>
              <p className="portal-copy mt-0.5 text-[11px] text-muted">
                {state.result
                  ? `${cfgRun.startDate} · ${cfgRun.sessions}세션 · ${state.result.cfg.rooms}조`
                  : payload
                    ? '설정을 확인한 뒤 아래 「편성하기」를 누르세요'
                    : '엑셀을 올리면 편성을 시작할 수 있습니다'}
              </p>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-surface p-2">
              <Uploader files={files} onDone={onDataChanged} />
              {payload && (
                <ParamPanel
                  cfg={cfg}
                  set={set}
                  min={minPreview}
                  rooms={state.result?.cfg.rooms ?? (typeof cfgRun.rooms === 'number' ? cfgRun.rooms : 4)}
                  links={links}
                  onLink={onLink}
                  onReset={() => setCfg(DEFAULTS)}
                />
              )}
              {state.result && payload && (
                <>
                  <ChangeBar ch={ch} result={state.result} payload={payload} masked={masked} />
                  <ManualBar m={m} movedNames={movedNames} />
                </>
              )}
              <BackupBar onDone={onDataChanged} />
            </div>
            {/* 왼쪽 하단 고정 — 엑셀 투입 → 설정 확인 → 편성하기. 표는 이 버튼이 만든다 */}
            <div className="border-t border-line bg-white p-3">
              {dirty && (
                <p className="portal-copy mb-2 rounded-md bg-warning-soft px-3 py-2 text-[11px] leading-snug text-warning">
                  설정이 바뀌었습니다 — 다시 편성해야 표에 반영됩니다.
                </p>
              )}
              <Button
                data-run-schedule
                className="w-full"
                size="lg"
                disabled={!payload}
                onClick={runSchedule}
              >
                {applied ? (dirty ? '변경한 설정으로 다시 편성' : '다시 편성하기') : '편성하기'}
              </Button>
            </div>
          </aside>
          <main className="min-w-0 space-y-3">
            {state.result && payload ? (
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
              !state.blocked && <EmptyState />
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
            <div className="text-[15px] font-semibold">
              {payload ? '아직 편성 전입니다' : '편성할 일정 데이터가 없습니다'}
            </div>
            <p className="portal-copy mt-2 text-[13px] text-muted">
              {payload
                ? 'HR 간사 화면에서 운영 설정을 확인하고 「편성하기」를 누르면 여기에 일정이 나타납니다.'
                : 'HR 간사 화면에서 엑셀을 올리거나 신청 포털에서 신청을 받으세요.'}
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
