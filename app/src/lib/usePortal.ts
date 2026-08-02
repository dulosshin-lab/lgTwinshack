/* ① 신청 포털의 데이터 훅 — 명부·신청·흐름(전달·선택 완료)·필터·페이지와 그 위의 동작.
   ────────────────────────────────────────────────────────────────────────
   저장소는 편성 앱과 **같은 IndexedDB**(io/idb.ts) 다. 그래서 여기서 신청하면
   ② 편성(io/submissions.ts → core/collect)이 파일을 주고받지 않고 바로 읽는다.

   업무 순서는 HR → 팀 → HR 이다.
     HR 이 명단을 올리고 「각 조직에 전달」 → 팀 화면에 목록이 보인다 → 팀이 희망자를 고르고
     「희망자 선택 완료」 → 그 팀은 읽기 전용이 되고 HR 현황에 완료로 뜬다 → 팀이 스스로 다시 연다
     → HR 이 「희망자 취합 마감」으로 전 팀을 한 번에 잠그고 ② 편성으로 넘어간다.

   ⚠ 저장하는 행 모양은 정적 포털 시절(public/portal/storage.js)과 **똑같이** 유지한다 —
     requests   행: { candidateId, teamId, teamName, interviewers, updatedAt, key }
     candidates 행: PortalCandidate 그대로 (keyPath 'id')
   이미 그 모양으로 쌓인 브라우저가 있고, 읽는 쪽(collect)도 그 모양을 전제한다.
   흐름 상태만 io/db.ts 의 loadPortalFlow/savePortalFlow 로 따로 둔다 — 신청 행에 섞지 않는다. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { del, getAll, put, replaceAll } from '@/io/idb'
import { loadPortalFlow, savePortalFlow } from '@/io/db'
import {
  candidatesFromGrid, closeFlow, emptyFlow, filterCandidates, lockTeam, pruneRequests, publishFlow,
  removeRequest, reopenFlow, requestKey, unlockTeam, upsertRequest,
  type PortalCandidate, type PortalFilters, type PortalFlow, type PortalRequest,
} from './portalCore'
import { nextSort, sortCandidates, type PortalSort, type PortalSortKey } from './portalColumns'
import { readGrid } from './xlsxLite'

export const TEAMS = [
  { id: 'ai', name: 'AI솔루션팀' },
  { id: 'robot', name: '로봇응용기술팀' },
  { id: 'future', name: '미래혁신팀' },
  { id: 'art', name: '미술팀' },
  { id: 'battery', name: '배터리기술팀' },
  { id: 'production', name: '생산기술팀' },
  { id: 'electrode', name: '전극기술팀' },
  { id: 'process', name: '프로세스개선팀' },
] as const

/** 한 쪽에 100명. 담당자는 명단을 훑으며 고른다 — 25명씩 끊으면 쪽 넘기기가 일이 된다 */
export const PAGE_SIZE = 100

/** 지금 쓰는 명부의 출처 표시 — 엑셀 파일명 또는 「샘플 명단」 */
const ROSTER_META_KEY = 'candidate-portal-roster'
const TEAM_KEY = 'candidate-portal-team'

/** 샘플 명단(data/candidates.json)을 올렸을 때 배지에 적히는 출처 이름 */
const SAMPLE_FILE = '샘플 명단'

export interface RosterMeta {
  file: string
  count: number
  at?: string
}

const EMPTY_FILTERS: PortalFilters = {
  query: '',
  education: '',
  role: '',
  major: '',
  awardStatus: 'all',
  status: 'all',
}

/** IndexedDB 'requests' 행 — 신청에 keyPath 용 key 가 붙은 것 */
type RequestRow = PortalRequest & { key: string }

const rowOf = (r: PortalRequest): RequestRow => ({ ...r, key: requestKey(r) })

// ---------- 다른 탭·창까지 실시간 ----------

/* HR 이 현황을 열어 둔 채 팀이 다른 창에서 신청한다 — 그 사이를 새로고침으로 메우게 하면
   "실시간 현황" 이라는 말이 무색해진다. 그래서 **변경했다는 알림만** 쏘고, 받은 탭은
   IndexedDB 를 다시 읽는다. 알림에 데이터를 싣지 않는 이유는 저장소가 언제나 사실이기 때문이다.

   채널 객체를 하나로 돌려쓴다 — BroadcastChannel 은 **보낸 객체 자신에게는** 알림을 주지 않으므로,
   방금 저장한 이 탭이 자기 알림을 받아 헛되이 다시 읽는 일이 없어진다.
   BroadcastChannel 이 없는 브라우저에서는 이 탭만 갱신된다 — 기능은 그대로 돈다. */
const CHANNEL = 'interview-portal'

let bus: BroadcastChannel | null = null

function portalBus(): BroadcastChannel | null {
  if (bus) return bus
  if (typeof BroadcastChannel === 'undefined') return null
  try {
    bus = new BroadcastChannel(CHANNEL)
  } catch {
    bus = null                          // 채널을 못 열어도 화면은 그대로 돈다
  }
  return bus
}

function announce(): void {
  try {
    portalBus()?.postMessage('changed')
  } catch {
    /* 알림을 못 보내도 이 탭의 저장은 이미 끝났다 — 다른 탭이 늦게 볼 뿐이다 */
  }
}

// ---------- 샘플 명단 ----------

/* 샘플은 **버튼을 눌렀을 때만** 받는다. 첫 진입에 자동으로 채우면 담당자가 1단계를
   건너뛴 화면을 먼저 보게 되고, 그 명단이 진짜인지 예시인지도 흐려진다.
   한 번 받아 두고 돌려쓴다 — 눌러 볼 때마다 다시 받아 오면 헛일이다 */
let samplePromise: Promise<PortalCandidate[]> | null = null

function sampleCandidates(): Promise<PortalCandidate[]> {
  samplePromise ??= fetch('data/candidates.json')
    .then(response => {
      if (!response.ok) throw new Error('지원자 데이터를 불러오지 못했습니다.')
      return response.json() as Promise<PortalCandidate[]>
    })
    .catch(e => {
      samplePromise = null              // 실패를 캐시에 남기면 다시 시도할 길이 없어진다
      throw e
    })
  return samplePromise
}

function readRosterMeta(count: number): RosterMeta {
  try {
    return (JSON.parse(localStorage.getItem(ROSTER_META_KEY) ?? '') as RosterMeta) || { file: '엑셀 명부', count }
  } catch {
    return { file: '엑셀 명부', count }
  }
}

interface Snapshot {
  candidates: PortalCandidate[]
  requests: PortalRequest[]
  roster: RosterMeta | null
  flow: PortalFlow
}

/** 저장소에 있는 그대로 읽는다 — 시작할 때와 다른 탭의 알림을 받았을 때 같은 길을 쓴다.
    저장소가 비어 있으면 **비어 있는 채로** 시작한다: 명단 0명 · 신청 0건 · 미전달.
    HR 이 1단계부터 밟는 것이 이 화면의 이야기이고, 화면은 그 이야기를 그대로 말해야 한다 */
async function readAll(): Promise<Snapshot> {
  const [stored, rows, flow] = await Promise.all([
    getAll<PortalCandidate>('candidates').catch(() => [] as PortalCandidate[]),
    getAll<RequestRow>('requests'),
    loadPortalFlow(),
  ])
  return {
    candidates: stored,
    requests: rows.map(({ key: _k, ...r }) => r),
    roster: stored.length ? readRosterMeta(stored.length) : null,
    flow,
  }
}

export function usePortal() {
  const [candidates, setCandidates] = useState<PortalCandidate[]>([])
  const [requests, setRequests] = useState<PortalRequest[]>([])
  /** 지금 쓰는 명부의 출처(엑셀 파일명 · 샘플 명단). null 이면 아직 명단이 없다 */
  const [roster, setRoster] = useState<RosterMeta | null>(null)
  /** 전달·선택 완료 — 화면 셋(HR 전달 카드 · 팀 잠금 · HR 현황)이 이것 하나를 본다 */
  const [flow, setFlow] = useState<PortalFlow>(emptyFlow)
  const [teamId, setTeamIdState] = useState(() => localStorage.getItem(TEAM_KEY) || TEAMS[0].id)
  const [filters, setFiltersState] = useState<PortalFilters>(EMPTY_FILTERS)
  /** 표 머리를 눌러 세운 순서. null 이면 원래 순서(지원자 번호 순)다 */
  const [sort, setSortState] = useState<PortalSort | null>(null)
  const [page, setPage] = useState(1)
  /** 엑셀 명부를 읽는 중 — 업로드 버튼이 스피너로 바뀐다 */
  const [importing, setImporting] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const apply = useCallback((snap: Snapshot) => {
    setCandidates(snap.candidates)
    setRequests(snap.requests)
    setRoster(snap.roster)
    setFlow(snap.flow)
  }, [])

  /* 시작 — 저장소에 있는 것만 쓴다. 아무것도 없으면 빈 화면으로 시작한다.
     이미 명단·신청·전달 상태가 쌓인 브라우저는 그대로 이어서 쓴다 */
  useEffect(() => {
    let alive = true
    readAll()
      .then(snap => {
        if (!alive) return
        apply(snap)
        setReady(true)
      })
      .catch(e => {
        if (alive) { setLoadError(e instanceof Error ? e.message : String(e)); setReady(true) }
      })
    return () => { alive = false }
  }, [apply])

  /* 다른 탭·창이 무언가 바꿨다 — 저장소를 다시 읽어 화면을 맞춘다 */
  useEffect(() => {
    const ch = portalBus()
    if (!ch) return
    let alive = true
    const onMessage = () => {
      void readAll()
        .then(snap => { if (alive) apply(snap) })
        .catch(() => { /* 한 번 못 읽어도 다음 알림에 다시 맞춘다 */ })
    }
    ch.addEventListener('message', onMessage)
    return () => { alive = false; ch.removeEventListener('message', onMessage) }
  }, [apply])

  const team = TEAMS.find(({ id }) => id === teamId) ?? TEAMS[0]

  const setTeamId = useCallback((id: string) => {
    setTeamIdState(id)
    setPage(1)
    localStorage.setItem(TEAM_KEY, id)
  }, [])

  const setFilter = useCallback((patch: Partial<PortalFilters>) => {
    setFiltersState(f => ({ ...f, ...patch }))
    setPage(1)
  }, [])

  const resetFilters = useCallback(() => {
    setFiltersState(EMPTY_FILTERS)
    setPage(1)
  }, [])

  /** 표 머리를 눌렀다 — 오름차순 → 내림차순 → 해제. 순서가 바뀌면 1쪽으로 돌아간다 */
  const toggleSort = useCallback((key: PortalSortKey) => {
    setSortState(current => nextSort(current, key))
    setPage(1)
  }, [])

  /* 필터 결과와 페이지 조각 — 화면은 이 셋만 그린다.
     ⚠ 정렬은 **필터된 전체 목록**에 걸고 그 뒤에 쪽을 나눈다 —
        보이는 100명만 세우면 "이름 순 첫 사람" 이 첫 쪽 안에서만 첫 사람이 된다 */
  const filtered = useMemo(
    () => filterCandidates(candidates, requests, { ...filters, teamId: team.id }),
    [candidates, requests, filters, team.id],
  )
  /** 「신청 상태」 열로 세울 때 쓰는 내 팀 신청 지원자 — 화면이 배지로 보이는 것과 같은 사실이다 */
  const requestedIds = useMemo(
    () => new Set(requests.filter(({ teamId }) => teamId === team.id).map(r => r.candidateId)),
    [requests, team.id],
  )
  const ordered = useMemo(
    () => sortCandidates(filtered, sort, requestedIds),
    [filtered, sort, requestedIds],
  )
  const totalPages = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * PAGE_SIZE
  const visible = ordered.slice(start, start + PAGE_SIZE)

  /** 흐름 상태를 저장하고 다른 탭에 알린다 — 전달·잠금·해제가 모두 이 길을 쓴다 */
  const commitFlow = useCallback(async (next: PortalFlow): Promise<void> => {
    await savePortalFlow(next)
    setFlow(next)
    announce()
  }, [])

  /** HR — 각 조직에 전달한다. 이 순간부터 팀 화면에 지원자 목록이 보인다 */
  const publish = useCallback(
    () => commitFlow(publishFlow(flow, candidates.length, new Date().toISOString())),
    [commitFlow, flow, candidates.length],
  )

  /** 팀 — 희망자 선택을 마쳤다. 목록이 읽기 전용이 되고 HR 현황에 완료로 뜬다 */
  const finishTeam = useCallback(
    () => commitFlow(lockTeam(flow, team.id, new Date().toISOString())),
    [commitFlow, flow, team.id],
  )

  /** 팀 — 스스로 다시 연다 (HR 이 풀어 주기를 기다리게 하면 흐름이 멈춘다) */
  const reopenTeam = useCallback(
    () => commitFlow(unlockTeam(flow, team.id)),
    [commitFlow, flow, team.id],
  )

  /** HR — 희망자 취합을 마감한다. 아직 고르는 중이던 팀까지 모두 잠긴다.
      ② 편성은 마감과 무관하게 이미 이 신청들을 읽고 있다 — 마감은 업무 신호다 */
  const closeCollection = useCallback(
    () => commitFlow(closeFlow(flow, TEAMS.map(({ id }) => id), new Date().toISOString())),
    [commitFlow, flow],
  )

  /** HR — 마감을 푼다. 팀별 잠금은 남겨 둔다 — 고칠 팀이 각자 「선택 다시 열기」로 푼다 */
  const reopenCollection = useCallback(() => commitFlow(reopenFlow(flow)), [commitFlow, flow])

  /** 신청 저장(또는 수정). 면접관이 비면 던진다 — 화면이 받아 폼 오류로 보인다 */
  const saveRequest = useCallback(
    async (candidate: PortalCandidate, interviewersText: string): Promise<PortalRequest> => {
      const incoming: PortalRequest = {
        candidateId: candidate.id,
        teamId: team.id,
        teamName: team.name,
        interviewers: interviewersText.split(','),
        updatedAt: new Date().toISOString(),
      }
      const next = upsertRequest(requests, incoming)
      const saved = next.find(r => requestKey(r) === requestKey(incoming))!
      await put<RequestRow>('requests', rowOf(saved))
      setRequests(next)
      announce()
      return saved
    },
    [requests, team.id, team.name],
  )

  const cancelRequest = useCallback(
    async (candidateId: string): Promise<void> => {
      await del('requests', `${candidateId}::${team.id}`)
      setRequests(rs => removeRequest(rs, candidateId, team.id))
      announce()
    },
    [team.id],
  )

  /**
   * 명단을 갈아탄다. 흐름은 처음으로 돌아가고(미전달 · 잠금 없음),
   * **새 명단에 없는 지원자를 가리키는 신청만** 정리한다 —
   * 같은 명단을 다시 올리면 팀들이 골라 둔 것이 그대로 살아남아야 한다.
   */
  const switchRoster = useCallback(async (next: PortalCandidate[]): Promise<number> => {
    const { kept, dropped } = pruneRequests(requests, next)
    await Promise.all(dropped.map(r => del('requests', requestKey(r))))
    const fresh = emptyFlow()
    await savePortalFlow(fresh)
    setCandidates(next)
    setRequests(kept)
    setFlow(fresh)
    resetFilters()
    announce()
    return dropped.length
  }, [requests, resetFilters])

  /** 취합파일.xlsx 를 그대로 놓으면 그 명부로 갈아탄다. 브라우저 저장소에 남아
      새로고침해도 유지되고, ② 편성의 신청 경로가 같은 저장소를 읽는다. */
  const importRoster = useCallback(
    async (file: File): Promise<{ count: number; warnings: string[]; dropped: number }> => {
      setImporting(true)
      try {
        const grid = await readGrid(await file.arrayBuffer())
        const { candidates: next, warnings } = candidatesFromGrid(grid)
        await replaceAll('candidates', next)
        const meta: RosterMeta = { file: file.name, count: next.length, at: new Date().toISOString() }
        localStorage.setItem(ROSTER_META_KEY, JSON.stringify(meta))
        setRoster(meta)
        const dropped = await switchRoster(next)
        return { count: next.length, warnings, dropped }
      } finally {
        setImporting(false)
      }
    },
    [switchRoster],
  )

  /** 「샘플 명단 업로드」 — 익명 지원자 명단을 엑셀과 **똑같은 길로** 올린다.
      저장소에 남기고 출처도 적는다: 그래야 새로고침해도, 다른 탭이 열려 있어도,
      ② 편성이 같은 저장소를 읽을 때도 이 명단이 그대로 있다. */
  const loadSample = useCallback(async (): Promise<{ count: number; dropped: number }> => {
    setImporting(true)
    try {
      const sample = await sampleCandidates()
      await replaceAll('candidates', sample)
      const meta: RosterMeta = { file: SAMPLE_FILE, count: sample.length, at: new Date().toISOString() }
      localStorage.setItem(ROSTER_META_KEY, JSON.stringify(meta))
      setRoster(meta)
      const dropped = await switchRoster(sample)
      return { count: sample.length, dropped }
    } finally {
      setImporting(false)
    }
  }, [switchRoster])

  return {
    ready,
    loadError,
    candidates,
    requests,
    roster,
    importing,
    flow,
    /** HR 이 전달했는가 — 팀 화면이 목록을 보일지 정하는 하나의 조건 */
    published: flow.published,
    /** 이 팀이 선택을 마친 시각. null 이면 아직 고르는 중 */
    lockedAt: flow.locked[team.id] ?? null,
    /** HR 이 취합을 마감했는가 — 팀은 스스로 다시 열 수 없고, HR 은 ② 편성으로 넘어간다 */
    closed: flow.closed,
    team,
    teamId,
    setTeamId,
    filters,
    setFilter,
    resetFilters,
    /** 지금 세워 둔 열과 방향. null 이면 정렬 해제 */
    sort,
    toggleSort,
    page: safePage,
    setPage,
    totalPages,
    start,
    /** 필터·정렬을 모두 거친 전체 목록 — 쪽 나누기 전의 그것이다 */
    filtered: ordered,
    visible,
    publish,
    finishTeam,
    reopenTeam,
    closeCollection,
    reopenCollection,
    saveRequest,
    cancelRequest,
    importRoster,
    loadSample,
  }
}

export type PortalCtl = ReturnType<typeof usePortal>
