/* ① 신청 포털 「지원자 목록」 표의 열 — 값 읽기 · 정렬 · 기본 너비.
   ────────────────────────────────────────────────────────────────────────
   표는 한 쪽에 100명을 그린다. 그래서 정렬을 **보이는 100명에만** 걸면 틀린다 —
   필터를 통과한 전체 목록에 걸고 그 뒤에 쪽을 나눠야 "이름 순 첫 사람" 이 진짜 첫 사람이다.
   그 순서 계산을 화면에서 떼어 여기 순수 함수로 두었다: 브라우저 없이도 검사할 수 있다.

   명부가 둘이라(샘플 candidates.json · 취합파일 54컬럼) 학점·어학은 있을 때만 열이 선다.
   그 값을 꺼내는 길도 여기 하나로 모은다 — 화면과 정렬이 서로 다른 값을 보면 순서가 거짓말이 된다. */
import type { PortalCandidate } from './portalCore'

/** 정렬할 수 있는 열 — 「작업」은 값이 아니라 단추라서 빠진다 */
export type PortalSortKey = 'name' | 'education' | 'role' | 'gpa' | 'lang' | 'awards' | 'status'
export type PortalColumnKey = PortalSortKey | 'action'
export type SortDir = 'asc' | 'desc'

export interface PortalSort {
  key: PortalSortKey
  dir: SortDir
}

/**
 * 열 기본 너비(px). 열 성격에 맞춰 잡았다 — 이름·수상은 두 줄이 들어가야 하고,
 * 학점·상태·작업은 짧은 값 하나뿐이라 좁다. 합이 1440 화면의 표 칸을 조금 밑돌게 두어
 * 기본 상태에서는 가로 스크롤이 생기지 않는다.
 */
export const DEFAULT_COL_WIDTH: Record<PortalColumnKey, number> = {
  name: 190,
  education: 170,
  role: 128,
  gpa: 84,
  lang: 150,
  awards: 180,
  status: 104,
  action: 76,
}

/** 이보다 좁히면 머리글자도 안 보인다 — 손잡이가 여기서 멈춘다 */
export const MIN_COL_WIDTH = 56

/** 조절한 너비가 남는 자리. 이웃(candidate-portal-team · candidate-portal-roster)과 같은 관습이다 */
export const COL_WIDTH_KEY = 'candidate-portal-col-widths'

// ---------- 지원자 속성 읽기 ----------

/** attributes 에서 빈 값을 null 로 걸러 꺼낸다 — 그 컬럼이 없는 명부에서는 열 자체를 접는다 */
export function attrOf(candidate: PortalCandidate, name: string): unknown {
  const value = candidate.attributes?.[name]
  return value === null || value === undefined || String(value).trim() === '' ? null : value
}

/** 환산학점 — "3.97 / 전공 3.41" */
export function gpaOf(candidate: PortalCandidate): { total: string; major: string | null } | null {
  const total = attrOf(candidate, '최종학력_환산학점')
  if (total === null) return null
  const major = attrOf(candidate, '최종학력_전공환산학점')
  return { total: String(total), major: major === null ? null : String(major) }
}

/** 공인어학성적 n — "시험S 급수4(140p)" */
export function langOf(candidate: PortalCandidate, n: number): string | null {
  const exam = attrOf(candidate, `공인어학성적${n}_시험명`)
  const score = attrOf(candidate, `공인어학성적${n}_점수/등급`)
  if (exam === null && score === null) return null
  return [exam, score].filter(Boolean).join(' ')
}

// ---------- 정렬 ----------

/** 비교 눈금 하나. null 은 "값이 없다" 는 뜻이고, 방향과 무관하게 뒤로 간다 */
type Cell = string | number | null

const collator = new Intl.Collator('ko')

/**
 * 그 열이 보는 값들. 앞이 같으면 뒤로 넘어간다 —
 * 학력이 같으면 전공으로, 수상 건수가 같으면 첫 수상명으로 가른다.
 */
export function cellsOf(
  candidate: PortalCandidate,
  key: PortalSortKey,
  requested: ReadonlySet<string>,
): Cell[] {
  switch (key) {
    case 'name':
      return [candidate.name]
    case 'education':
      return [candidate.educationLevel, candidate.major]
    case 'role':
      return [candidate.appliedRole]
    case 'gpa': {
      /* 학점은 **숫자로** 본다 — 문자열로 재면 "10" 이 "9" 앞에 선다 */
      const raw = attrOf(candidate, '최종학력_환산학점')
      const num = Number(raw)
      return [raw === null || Number.isNaN(num) ? null : num]
    }
    case 'lang':
      return [langOf(candidate, 1)]
    case 'awards':
      return [candidate.awards.length, candidate.awards[0] ?? null]
    case 'status':
      /* 신청함이 앞이다 — 오름차순에서 내 팀이 이미 고른 사람이 먼저 온다 */
      return [requested.has(candidate.id) ? 0 : 1]
  }
}

/** 값이 없는 쪽은 **방향을 뒤집어도** 뒤에 남는다 — 빈칸이 목록 첫머리를 차지하면 아무도 못 읽는다 */
export function compareCells(a: Cell[], b: Cell[], dir: SortDir): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? null
    const y = b[i] ?? null
    if (x === null && y === null) continue
    if (x === null) return 1
    if (y === null) return -1
    const c =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : collator.compare(String(x), String(y))
    if (c !== 0) return dir === 'asc' ? c : -c
  }
  return 0
}

/**
 * 필터를 통과한 전체 목록을 그 열 기준으로 세운다.
 * **안정 정렬**이다 — 값이 같으면 원래 색인으로 갈음해 들어온 순서(지원자 번호 순)를 지킨다.
 * sort 가 null 이면 원래 순서 그대로 돌려준다(정렬 해제).
 */
export function sortCandidates(
  candidates: PortalCandidate[],
  sort: PortalSort | null,
  requested: ReadonlySet<string> = new Set(),
): PortalCandidate[] {
  if (!sort) return candidates
  /* 눈금을 미리 뽑아 둔다 — 비교마다 attributes 를 다시 헤집으면 467명에서 눈에 띄게 느려진다 */
  const rows = candidates.map((candidate, index) => ({
    candidate,
    index,
    cells: cellsOf(candidate, sort.key, requested),
  }))
  rows.sort((a, b) => compareCells(a.cells, b.cells, sort.dir) || a.index - b.index)
  return rows.map(({ candidate }) => candidate)
}

/** 머리를 누를 때마다 오름차순 → 내림차순 → 해제. 다른 열을 누르면 그 열의 오름차순부터 */
export function nextSort(current: PortalSort | null, key: PortalSortKey): PortalSort | null {
  if (current?.key !== key) return { key, dir: 'asc' }
  return current.dir === 'asc' ? { key, dir: 'desc' } : null
}

// ---------- 너비 기억 ----------

const COLUMN_KEYS = Object.keys(DEFAULT_COL_WIDTH) as PortalColumnKey[]

/** 저장해 둔 너비. 모르는 열·너무 좁은 값은 버린다 — 손으로 고친 저장분도 화면을 깨뜨리지 못한다 */
export function readColWidths(): Partial<Record<PortalColumnKey, number>> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = JSON.parse(localStorage.getItem(COL_WIDTH_KEY) ?? '') as Record<string, unknown>
    const out: Partial<Record<PortalColumnKey, number>> = {}
    for (const key of COLUMN_KEYS) {
      const value = Number(raw?.[key])
      if (Number.isFinite(value)) out[key] = Math.max(MIN_COL_WIDTH, Math.round(value))
    }
    return out
  } catch {
    return {}                                 // 못 읽어도 기본 너비로 그리면 된다
  }
}

/** 그대로 돌려준다 — setState 안에서 저장까지 한 번에 끝내려는 것이다 */
export function saveColWidths(
  widths: Partial<Record<PortalColumnKey, number>>,
): Partial<Record<PortalColumnKey, number>> {
  try {
    localStorage.setItem(COL_WIDTH_KEY, JSON.stringify(widths))
  } catch {
    /* 저장을 못 해도 이번 화면의 너비는 이미 바뀌어 있다 */
  }
  return widths
}
