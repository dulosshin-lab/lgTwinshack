/* 메모 · 질문지 · 이동로그 · 편성 버전 저장.
   server/store.py 의 sqlite 계층을 IndexedDB 로 옮긴 것이다.
   함수 이름과 인자를 store.py 와 맞춰 두었다 — 옮겨온 내력을 읽기 쉽게 하려는 것이다.

   ⚠ 서버 시절에는 memo.db 파일 하나로 백업이 됐지만 이제는 브라우저 안에 있다.
      브라우저 데이터를 지우면 사라진다 — backup.ts 의 내보내기/가져오기가 그 대비다. */
import { clear, del, get, getAll, put } from './idb'
import { emptyFlow, type PortalFlow } from '@/lib/portalCore'

export interface Memo {
  interviewer: string
  body: string
  updated_at: string
}

interface MemoRow extends Memo {
  key: string
  applicant_id: number
}

export interface Questions {
  body: string
  model: string
  created_at: string
}

interface QuestionsRow extends Questions {
  applicant_id: number
}

export interface Coord {
  day: number
  slot: number
  room: number
}

export interface Move {
  id: number
  applicant_id: number
  from_day: number; from_slot: number; from_room: number
  to_day: number; to_slot: number; to_room: number
  note: string
  created_at: string
}

export interface Version {
  id: number
  label: string
  note: string
  cfg: Record<string, unknown>
  pinned: { id: number; day: number; slot: number; room: number }[]
  created_at: string
}

/** 목록용 — pinned 를 싣지 않는다 (60명 좌표 × 버전 수가 화면에 필요 없다) */
export type VersionSummary = Omit<Version, 'cfg' | 'pinned'> & { n: number }

const memoKey = (applicantId: number, interviewer: string) => `${applicantId}::${interviewer}`
const byInterviewer = (a: Memo, b: Memo) => (a.interviewer < b.interviewer ? -1 : a.interviewer > b.interviewer ? 1 : 0)

// ---------- 메모 ----------

export async function getMemos(applicantId: number): Promise<Memo[]> {
  const rows = await getAll<MemoRow>('memo')
  return rows
    .filter(r => r.applicant_id === applicantId)
    .map(({ interviewer, body, updated_at }) => ({ interviewer, body, updated_at }))
    .sort(byInterviewer)
}

/** 빈 본문은 행을 지운다 — 지운 메모가 빈 껍데기로 남으면 목록이 지저분해진다 */
export async function putMemo(applicantId: number, interviewer: string, body: string, now: string): Promise<Memo[]> {
  const key = memoKey(applicantId, interviewer)
  if (body.trim()) await put<MemoRow>('memo', { key, applicant_id: applicantId, interviewer, body, updated_at: now })
  else await del('memo', key)
  return getMemos(applicantId)
}

/** CSV 내려받기용 — 지원자·심사위원 전체 */
export async function allMemos(): Promise<(Memo & { applicant_id: number })[]> {
  const rows = await getAll<MemoRow>('memo')
  return rows
    .map(({ applicant_id, interviewer, body, updated_at }) => ({ applicant_id, interviewer, body, updated_at }))
    .sort((a, b) => a.applicant_id - b.applicant_id || byInterviewer(a, b))
}

// ---------- 수동 이동 로그 ----------

export async function addMove(applicantId: number, frm: Coord, to: Coord, note: string, now: string): Promise<Move[]> {
  await put('move_log', {
    applicant_id: applicantId,
    from_day: frm.day, from_slot: frm.slot, from_room: frm.room,
    to_day: to.day, to_slot: to.slot, to_room: to.room,
    note, created_at: now,
  })
  return listMoves()
}

export async function listMoves(limit = 200): Promise<Move[]> {
  const rows = await getAll<Move>('move_log')
  return rows.sort((a, b) => b.id - a.id).slice(0, limit)
}

export const clearMoves = () => clear('move_log')

/** 한 줄만 지운다 — 자료가 바뀌어 대상이 사라진 기록을 정리할 때 쓴다 */
export const deleteMove = (id: number) => del('move_log', id)

// ---------- 편성 버전 ----------

export async function listVersions(): Promise<VersionSummary[]> {
  const rows = await getAll<Version>('version')
  return rows
    .sort((a, b) => b.id - a.id)
    .map(({ id, label, note, created_at, pinned }) => ({ id, label, note, created_at, n: pinned.length }))
}

export const getVersion = (id: number) => get<Version>('version', id).then(v => v ?? null)

export async function saveVersion(
  label: string, note: string, cfg: Record<string, unknown>, pinned: Version['pinned'], now: string
): Promise<Version> {
  const id = (await put('version', { label, note, cfg, pinned, created_at: now })) as number
  return (await getVersion(id))!
}

export const deleteVersion = (id: number) => del('version', id)

// ---------- 변경 대응 (A절) ----------

/* 확정 통보 이력은 새로고침을 넘겨야 한다. "언제 무엇을 통보했나" 가 사라지면
   확정이라는 말 자체가 뜻을 잃는다. 상태 전체를 행 하나로 넣고 통째로 읽는다 —
   조각내어 관리할 만큼 크지 않고, 부분만 남아 어긋나는 쪽이 더 나쁘다. */
const CHANGE_KEY = 'state'

export async function getChange<T>(): Promise<T | null> {
  const r = await get<{ key: string; state: T }>('change', CHANGE_KEY)
  return r ? r.state : null
}

export async function saveChange<T>(state: T): Promise<void> {
  await put('change', { key: CHANGE_KEY, state })
}

export const clearChange = () => del('change', CHANGE_KEY)

// ---------- ① 신청 포털의 업무 흐름 ----------

/* 「각 조직에 전달」과 팀별 「희망자 선택 완료」도 새로고침을 넘겨야 한다 —
   전달했는지 아닌지가 사라지면 팀 화면이 이유 없이 비어 보인다.

   ⚠ 저장소를 새로 만들지 않고 change 저장소에 **다른 키**로 넣는다.
      위 CHANGE_KEY 는 단일 키로만 get/put/del 하므로 변경 대응 상태와 완전히 격리되고,
      backup.ts 는 저장소 단위(getAll)라 백업·복원에 저절로 따라온다.
      저장소를 늘리면 DB_VERSION 을 올려야 하고, 그러면 이미 배포된 브라우저의
      옛 백업 복원 경로가 흔들린다 — 그 대가를 치를 만한 일이 아니다. */
const PORTAL_FLOW_KEY = 'portal-flow'

export async function loadPortalFlow(): Promise<PortalFlow> {
  const r = await get<{ key: string; state: PortalFlow }>('change', PORTAL_FLOW_KEY)
  return r?.state ? { ...emptyFlow(), ...r.state } : emptyFlow()
}

export async function savePortalFlow(state: PortalFlow): Promise<void> {
  await put('change', { key: PORTAL_FLOW_KEY, state })
}

// ---------- 질문지 ----------

export async function getQuestions(applicantId: number): Promise<Questions | null> {
  const r = await get<QuestionsRow>('questions', applicantId)
  return r ? { body: r.body, model: r.model, created_at: r.created_at } : null
}

export async function saveQuestions(applicantId: number, q: Questions): Promise<Questions> {
  await put<QuestionsRow>('questions', { applicant_id: applicantId, ...q })
  return q
}
