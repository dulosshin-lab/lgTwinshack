/* ① 신청 포털의 순수 로직 — 검색·신청 병합·scheduler-input.json 만들기·엑셀 명부 변환.
   ────────────────────────────────────────────────────────────────────────
   public/portal/core.js(빌드 없는 UMD)를 그대로 옮긴 것이다. 포털이 React 라우트(#/portal)로
   들어오면서 UMD 껍데기만 벗겼다 — **알고리즘은 한 줄도 바꾸지 않았다.**
   buildSchedulerExport 의 키 순서까지 그대로다: 내보낸 JSON 은 io/submissions.ts 가
   다시 읽는 파일 계약이라, 모양이 흔들리면 PC 간 취합이 깨진다. */

/** 포털 지원자 한 명 — data/candidates.json(샘플)과 엑셀 명부가 같은 모양을 쓴다 */
export interface PortalCandidate {
  id: string
  name: string
  educationLevel: string
  major: string
  appliedRole: string
  school: string
  awards: string[]
  attributes?: Record<string, unknown>
}

/** 포털이 저장하는 신청 한 건 — IndexedDB 'requests' 행은 여기에 key 가 붙은 것이다 */
export interface PortalRequest {
  candidateId: string
  teamId: string
  teamName: string
  interviewers: string[]
  updatedAt: string
}

export interface PortalFilters {
  query: string
  education: string
  role: string
  major: string
  awardStatus: 'all' | 'awarded' | 'none'
  status: 'all' | 'requested' | 'unrequested'
}

/**
 * 포털 업무 흐름의 상태 — HR 이 명단을 각 조직에 전달했는가, 어느 팀이 선택을 마쳤는가,
 * HR 이 취합을 마감했는가.
 *
 * ⚠ 잠금(locked)도 마감(closed)도 **협업 신호**일 뿐 파이프라인 게이트가 아니다.
 *   ② 편성(core/collect)은 둘과 무관하게 모든 신청을 읽는다 — "우리 팀은 다 골랐다",
 *   "이제 그만 고르셔도 됩니다" 를 서로 알아보라는 표시이지, 신청을 막는 장치가 아니다.
 *   팀이 스스로 다시 열 수 있는 것도 같은 이유다.
 */
export interface PortalFlow {
  /** HR 이 전달한 시각과 그때의 지원자 수. null 이면 아직 전달 전이다 */
  published: { at: string; count: number } | null
  /** 팀별 「희망자 선택 완료」 시각 (teamId → ISO). 키가 있으면 그 팀은 읽기 전용 */
  locked: Record<string, string>
  /** HR 이 희망자 취합을 마감한 시각. null 이면 아직 취합 중이다 */
  closed: { at: string } | null
}

/** 아직 아무 일도 일어나지 않은 흐름 — 새 명단을 올리면 여기로 돌아온다 */
export const emptyFlow = (): PortalFlow => ({ published: null, locked: {}, closed: null })

/** HR 이 각 조직에 전달한다. 이 순간부터 팀 화면에 지원자 목록이 보인다 */
export const publishFlow = (flow: PortalFlow, count: number, at: string): PortalFlow => ({
  ...flow,
  published: { at, count },
})

/** 팀이 희망자 선택을 마쳤다고 알린다 */
export const lockTeam = (flow: PortalFlow, teamId: string, at: string): PortalFlow => ({
  ...flow,
  locked: { ...flow.locked, [teamId]: at },
})

/** 팀이 스스로 다시 연다 — HR 이 풀어 주기를 기다리게 하면 흐름이 멈춘다 */
export function unlockTeam(flow: PortalFlow, teamId: string): PortalFlow {
  const locked = { ...flow.locked }
  delete locked[teamId]
  return { ...flow, locked }
}

/**
 * HR 이 희망자 취합을 마감한다 — 아직 고르는 중이던 팀까지 **한 번에 잠근다.**
 *
 * ⚠ 여기서도 마감은 게이트가 아니다. ② 편성은 같은 IndexedDB 를 실시간으로 읽으므로
 *   마감 전에도 신청은 이미 편성으로 넘어가 있다. 이 함수가 세우는 것은 업무 신호다 —
 *   "이제 그만 고르셔도 됩니다" 를 전 팀에 한 번에 알리고, HR 이 다음 단계로 넘어간다.
 *
 * 이미 잠긴 팀의 시각은 보존한다 — 그 팀이 **스스로 마친 시각**이 사실이고,
 * 마감 시각으로 덮어쓰면 "언제 다 골랐나" 가 통째로 사라진다.
 */
export function closeFlow(flow: PortalFlow, teamIds: string[], at: string): PortalFlow {
  const locked = { ...flow.locked }
  for (const teamId of teamIds) locked[teamId] ??= at
  return { ...flow, locked, closed: { at } }
}

/** 마감을 푼다 — **팀별 잠금은 그대로 둔다.** 다시 고칠 팀이 각자 「선택 다시 열기」로 풀면 된다 */
export const reopenFlow = (flow: PortalFlow): PortalFlow => ({ ...flow, closed: null })

/** 그 팀이 선택을 마친 시각 — 아직이면 null */
export const lockedAt = (flow: PortalFlow, teamId: string): string | null => flow.locked[teamId] ?? null

/**
 * 명단을 갈아탈 때 남길 신청과 정리할 신청을 가른다.
 * **새 명단에 없는 지원자를 가리키는 신청만** 정리한다 — 같은 명단을 다시 올리면 한 건도 지우지 않는다.
 */
export function pruneRequests(
  requests: PortalRequest[],
  candidates: PortalCandidate[],
): { kept: PortalRequest[]; dropped: PortalRequest[] } {
  const ids = new Set(candidates.map(({ id }) => id))
  const kept: PortalRequest[] = []
  const dropped: PortalRequest[] = []
  for (const request of requests) (ids.has(request.candidateId) ? kept : dropped).push(request)
  return { kept, dropped }
}

const collator = new Intl.Collator('en')

function normalize(value: unknown): string {
  return String(value ?? '').trim().toLocaleLowerCase('ko')
}

export const requestKey = (r: Pick<PortalRequest, 'candidateId' | 'teamId'>) =>
  `${r.candidateId}::${r.teamId}`

export function filterCandidates(
  candidates: PortalCandidate[],
  requests: PortalRequest[],
  filters: Partial<PortalFilters> & { teamId?: string } = {},
): PortalCandidate[] {
  const requested = new Set(
    requests
      .filter(({ teamId }) => !filters.teamId || teamId === filters.teamId)
      .map(({ candidateId }) => candidateId),
  )
  const query = normalize(filters.query)
  const major = normalize(filters.major)

  return candidates
    .filter(candidate => {
      const haystack = normalize(
        [
          candidate.id,
          candidate.name,
          candidate.school,
          candidate.educationLevel,
          candidate.major,
          candidate.appliedRole,
          ...(candidate.awards || []),
        ].join(' '),
      )
      const hasRequest = requested.has(candidate.id)

      return (
        (!query || haystack.includes(query)) &&
        (!filters.education || candidate.educationLevel === filters.education) &&
        (!filters.role || candidate.appliedRole === filters.role) &&
        (!major || normalize(candidate.major).includes(major)) &&
        (!filters.awardStatus ||
          filters.awardStatus === 'all' ||
          (filters.awardStatus === 'awarded' && candidate.awards?.length > 0) ||
          (filters.awardStatus === 'none' && !candidate.awards?.length)) &&
        (!filters.status ||
          filters.status === 'all' ||
          (filters.status === 'requested' && hasRequest) ||
          (filters.status === 'unrequested' && !hasRequest))
      )
    })
    .sort((a, b) => collator.compare(a.id, b.id))
}

/** 같은 (지원자, 팀) 신청을 덮어쓴다. 면접관이 비면 저장하지 않고 던진다 */
export function upsertRequest(requests: PortalRequest[], incoming: PortalRequest): PortalRequest[] {
  const interviewers = [
    ...new Set((incoming.interviewers || []).map(name => name.trim())),
  ].filter(Boolean)
  if (!interviewers.length) {
    throw new Error('면접관을 한 명 이상 입력해 주세요.')
  }

  const next = { ...incoming, interviewers }
  return [...requests.filter(request => requestKey(request) !== requestKey(next)), next]
}

export function removeRequest(
  requests: PortalRequest[],
  candidateId: string,
  teamId: string,
): PortalRequest[] {
  const key = `${candidateId}::${teamId}`
  return requests.filter(request => requestKey(request) !== key)
}

/** HR 화면이 내려주는 scheduler-input.json — io/submissions.ts(normalizeSubmission)가 읽는 계약 */
export function buildSchedulerExport(
  candidates: PortalCandidate[],
  requests: PortalRequest[],
  exportedAt: string,
) {
  const byId = new Map(candidates.map(candidate => [candidate.id, candidate]))
  const grouped = new Map<string, { candidate: PortalCandidate; requests: PortalRequest[] }>()

  for (const request of requests) {
    const candidate = byId.get(request.candidateId)
    if (!candidate) continue
    if (!grouped.has(candidate.id)) {
      grouped.set(candidate.id, { candidate, requests: [] })
    }
    grouped.get(candidate.id)!.requests.push(request)
  }

  const apps = [...grouped.values()]
    .sort((a, b) => collator.compare(a.candidate.id, b.candidate.id))
    .map(({ candidate, requests: candidateRequests }) => {
      const teams = [...new Set(candidateRequests.map(({ teamName }) => teamName))]
        .sort(collator.compare)
      const interviewers = [
        ...new Set(candidateRequests.flatMap(({ interviewers: names }) => names)),
      ].sort(collator.compare)
      const iv = candidateRequests
        .flatMap(({ teamName, interviewers: names }) =>
          names.map(name => ({ t: teamName, n: name })),
        )
        .sort((a, b) => collator.compare(a.t, b.t) || collator.compare(a.n, b.n))

      return {
        id: candidate.id,
        name: candidate.name,
        edu: candidate.educationLevel,
        teams,
        interviewers,
        iv,
        attrs: {
          최종학력_주전공: candidate.major,
          '1지망_직무': candidate.appliedRole,
        },
      }
    })

  return {
    schemaVersion: '1.0',
    exportedAt,
    meta: {
      candidateCount: apps.length,
      requestCount: requests.length,
      teamCount: new Set(requests.map(({ teamId }) => teamId)).size,
    },
    apps,
  }
}

// ---------- 엑셀 명부 → 지원자 목록 ----------
/* 취합파일.xlsx(또는 지원자 컬럼을 가진 회신 파일)를 포털 지원자 모양으로 바꾼다.
   규칙은 편성 앱의 ingest 와 같다 — '지원자 번호' 가 있는 가장 아래 헤더 행을 찾고,
   같은 컬럼명이 여러 번 나오면 첫 등장이 이긴다. */

export type GridValue = string | number | null
export interface Grid {
  rows: GridValue[][]
}

const KEY_COLUMN = '지원자 번호'
/** 최종학력_학교유형 코드 → 학력 (편성 앱 core/resolve 의 CRS 와 같다) */
const COURSE: Record<string, string> = { 과정1: '학사', 과정2: '석사', 과정3: '박사' }

/** '지원자 번호' 가 있는 행 중 가장 아래(0-indexed) — 위쪽 그룹 헤더를 피한다 */
export function findHeaderRow(rows: GridValue[][], maxRows = 8): number {
  let found = -1
  for (let r = 0; r < Math.min(maxRows, rows.length); r++) {
    if (rows[r].some(v => typeof v === 'string' && v.trim() === KEY_COLUMN)) found = r
  }
  return found
}

/** 엑셀 날짜 일련값(1900 기준) → 'YYYY-MM-DD'. 날짜로 볼 수 없으면 그대로 돌려준다 */
export function excelDate(value: unknown): unknown {
  if (typeof value !== 'number' || value < 10000 || value > 80000) return value
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}

/**
 * 값 격자(xlsxLite 의 readGrid 결과) → { candidates, warnings }.
 *
 * 지원자 필드 대응:
 *   id             ← 지원자 번호        name  ← 한글성명
 *   educationLevel ← 최종학력_학교유형 (과정1/2/3 → 학사/석사/박사)
 *   major·school   ← 최종학력_주전공 · 최종학력_학교명
 *   appliedRole    ← 1지망_직무         awards ← 자격증1~3_자격증명
 *   attributes     ← 그 행의 나머지 전 컬럼 (상세 화면이 그대로 보여준다)
 */
export function candidatesFromGrid(grid: Grid): { candidates: PortalCandidate[]; warnings: string[] } {
  const rows = grid.rows || []
  const hr = findHeaderRow(rows)
  if (hr < 0) throw new Error(`헤더 행('${KEY_COLUMN}')을 찾지 못했습니다. 취합파일 형식인지 확인해 주세요`)

  const cols = new Map<string, number>()      // 컬럼명 → 열 번호 (첫 등장이 이긴다)
  rows[hr].forEach((v, c) => {
    if (typeof v === 'string' && v.trim() !== '' && !cols.has(v.trim())) cols.set(v.trim(), c)
  })
  const at = (row: GridValue[], name: string): GridValue => {
    const c = cols.get(name)
    return c === undefined ? null : (row[c] ?? null)
  }

  const warnings: string[] = []
  const candidates: PortalCandidate[] = []
  const seen = new Set<string>()
  for (let r = hr + 1; r < rows.length; r++) {
    const row = rows[r]
    const rawId = at(row, KEY_COLUMN)
    if (rawId === null || String(rawId).trim() === '') continue
    const id = String(rawId).trim()
    if (seen.has(id)) { warnings.push(`지원자 번호 ${id} 가 중복입니다. 먼저 나온 행을 씁니다`); continue }
    seen.add(id)

    const attributes: Record<string, unknown> = {}
    for (const [name, c] of cols) {
      const v = row[c]
      if (v !== null && v !== undefined && String(v).trim() !== '') attributes[name] = v
    }
    const course = at(row, '최종학력_학교유형')
    const awards = ['자격증1_자격증명', '자격증2_자격증명', '자격증3_자격증명']
      .map(n => at(row, n))
      .filter(v => v !== null && String(v).trim() !== '')
      .map(String)

    candidates.push({
      id,
      name: String(at(row, '한글성명') ?? `지원자 ${id}`),
      educationLevel: COURSE[String(course)] || String(course ?? '미상'),
      major: at(row, '최종학력_주전공') ? String(at(row, '최종학력_주전공')) : '미상',
      appliedRole: at(row, '1지망_직무') ? String(at(row, '1지망_직무')) : '미상',
      school: at(row, '최종학력_학교명') ? String(at(row, '최종학력_학교명')) : '미상',
      awards,
      attributes,
    })
  }
  if (!candidates.length) throw new Error('지원자 행을 한 명도 읽지 못했습니다')
  return { candidates, warnings }
}
