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

/** 간사 화면에서 아직 데이터가 없을 때. 왼쪽 업로더는 그대로 보인다 */
function EmptyState() {
  return (
    <div className="portal-panel px-5 py-12 text-center">
      <div className="text-[15px] font-semibold">편성할 일정 데이터가 없습니다</div>
      <p className="portal-copy mt-2 text-[13px] text-muted">
        왼쪽에 취합파일과 희망지원자 엑셀을 끌어다 놓으세요.
        <br />
        신청 포털을 쓰신다면 포털에서 받은 .json 을 놓아도 됩니다.
      </p>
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
  const [masked, setMasked] = useState(false)
  const [links, setLinks] = useState(getLinks)

  /* 서버 시절에는 /api/applicants · /api/files 를 불렀다.
     이제 같은 일을 브라우저 안에서 한다 — 엑셀 원본은 IndexedDB 에 있다. */
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const names = await listFiles()
      setFiles(names)
      setPayload(names.length ? await loadPayload() : null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
      setPayload(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /* A절 변경 대응 — 확정 통보분과 취소·추가·교체를 여기서 정하고,
     그 결과(대상 명단 · 고정 좌표)를 그대로 편성에 넘긴다. 엔진은 손대지 않는다. */
  const ch = useChange(payload, cfg)
  const cfgPinned = useMemo<Cfg>(
    () => ({ ...cfg, pinned: ch.pins.length ? ch.pins : null }),
    [cfg, ch.pins],
  )
  const auto = useSchedule(ch.apps, cfgPinned)
  const m = useManual(ch.apps, cfgPinned, auto.result)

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
        onNavigate={navigate}
        help={<TourButton ctl={tour} />}
      >
        <HomeView
          onNavigate={navigate}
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
      route === 'admin' ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start">
          <aside
            data-admin-settings-sidebar
            aria-label="운영 설정"
            className="portal-panel no-print max-h-[420px] overflow-hidden xl:sticky xl:top-4 xl:max-h-[calc(100dvh-9.5rem)]"
          >
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[15px] font-bold">운영 설정</h2>
              <p className="portal-copy mt-1 text-[11px] text-muted">
                {state.result
                  ? `${cfg.startDate} · ${cfg.sessions}세션 · ${state.result.cfg.rooms}조`
                  : '엑셀을 올리면 편성이 시작됩니다'}
              </p>
            </div>
            <div className="max-h-[352px] space-y-3 overflow-y-auto bg-surface p-3 xl:max-h-[calc(100dvh-13.75rem)]">
              <Uploader files={files} onDone={() => void load()} />
              {state.result && payload && (
                <>
                  <ParamPanel
                    cfg={cfg}
                    set={set}
                    min={state.min}
                    rooms={state.result.cfg.rooms}
                    links={links}
                    onLink={onLink}
                    onReset={() => setCfg(DEFAULTS)}
                  />
                  <ChangeBar ch={ch} result={state.result} payload={payload} masked={masked} />
                  <ManualBar m={m} movedNames={movedNames} />
                </>
              )}
              <BackupBar onDone={() => void load()} />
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
            <div className="text-[15px] font-semibold">편성할 일정 데이터가 없습니다</div>
            <p className="portal-copy mt-2 text-[13px] text-muted">
              HR 간사 화면에서 엑셀을 올리거나 신청 포털에서 신청을 받으세요.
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
