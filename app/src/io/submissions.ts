/* ④ 신청 데이터 읽기 — 두 경로를 모두 지원한다.

   같은 PC     : 포털이 같은 IndexedDB('requests')에 써 두었으므로 그대로 읽는다. 파일 주고받기 없음.
   PC 가 다를 때: 각 팀이 포털에서 .json 을 내보내고 HR 이 끌어다 놓으면 병합한다.
                 지금 엑셀을 주고받는 운영과 같은 흐름이다.

   ⚠ 여러 팀이 '동시에' 한 화면에 신청하는 것은 서버 없이는 불가능하다. 위 둘이 정적 환경의 최선이다. */
import {
  mergeCandidates, mergeSubmissions, normalizeSubmission, toPayload,
  type Candidate, type Request, type Submission,
} from '@/core/collect'
import type { Payload } from '@/core/schedule'
import { del, getAll, put } from './idb'

/** 포털 저장소의 한 행 — 포털(usePortal)이 key 를 붙여 넣는다 */
interface RequestRow extends Request {
  key: string
}

/** 팀이 보내온 제출 파일 한 개 (원본을 그대로 보관한다 — 다시 병합할 수 있게) */
interface SubmissionRow {
  name: string
  submission: Submission
  imported_at: string
}

/** 포털이 이 브라우저에 저장해 둔 신청 */
export async function localRequests(): Promise<Request[]> {
  const rows = await getAll<RequestRow>('requests')
  return rows.map(({ key: _k, ...r }) => r)
}

/** 취합된 제출 파일 목록 — 이름순 (같은 이름이면 나중 것이 이긴다) */
export async function listSubmissions(): Promise<SubmissionRow[]> {
  const rows = await getAll<SubmissionRow>('submissions')
  return rows.sort((a, b) => (a.imported_at < b.imported_at ? -1 : a.imported_at > b.imported_at ? 1 : 0))
}

export const deleteSubmission = (name: string) => del('submissions', name)

/** 팀이 보내온 .json 을 취합한다. 같은 파일명이면 덮어쓴다 */
export async function importSubmission(text: string, filename: string, now: string): Promise<number> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(`${filename}: JSON 형식이 아닙니다`)
  }
  const submission = normalizeSubmission(raw)
  if (!submission.requests?.length) throw new Error(`${filename}: 신청 내역이 없습니다`)

  await put<SubmissionRow>('submissions', { name: filename, submission, imported_at: now })
  return submission.requests.length
}

/** 지원자 명부.
    포털에서 엑셀로 올린 명부(IndexedDB 'candidates')가 있으면 그것을 쓰고,
    없으면 함께 배포하는 샘플 data/candidates.json 을 쓴다 — 포털 화면과 같은 규칙이다. */
export async function loadCandidates(): Promise<Candidate[]> {
  try {
    const uploaded = await getAll<Candidate>('candidates')
    if (uploaded.length) return uploaded
  } catch {
    /* 저장소를 못 열어도 샘플로 계속 간다 */
  }
  try {
    const res = await fetch('data/candidates.json')
    if (!res.ok) return []
    return (await res.json()) as Candidate[]
  } catch {
    return []
  }
}

/** 이 브라우저에 신청 데이터가 있는가 (포털 저장분 또는 취합한 제출 파일) */
export async function hasRequests(): Promise<boolean> {
  const [local, subs] = await Promise.all([localRequests(), listSubmissions()])
  return local.length > 0 || subs.length > 0
}

/**
 * 지금 신청 경로로 잡히는 규모 — ② 편성 1단계 카드가 「지원자 60명 · 신청 69건」으로 보여준다.
 * 편성까지 돌리지 않고도 "이 길로 가면 무엇이 잡히는가" 를 고르기 **전에** 알아야 하기 때문이다.
 * 병합 규칙은 buildFromRequests 와 같은 것(mergeSubmissions)을 쓴다 — 두 숫자가 어긋나면 안 된다.
 */
export async function requestScale(): Promise<{ apps: number; requests: number }> {
  const subs = (await listSubmissions()).map(s => s.submission)
  const requests = mergeSubmissions([{ schemaVersion: '1.0', requests: await localRequests() }, ...subs])
  return { apps: new Set(requests.map(r => r.candidateId)).size, requests: requests.length }
}

/**
 * 신청 경로로 Payload 를 만든다 — 엑셀 경로(ingest → resolve)와 같은 모양이라
 * 화면은 둘을 구분하지 않는다.
 *
 * 병합 순서: 포털 저장분 → 취합한 제출 파일(오래된 것부터).
 * 같은 (지원자, 팀) 은 뒤에 오는 것이 이긴다.
 */
export async function buildFromRequests(parsedAt: string): Promise<Payload> {
  const subs = (await listSubmissions()).map(s => s.submission)
  const requests = mergeSubmissions([{ schemaVersion: '1.0', requests: await localRequests() }, ...subs])
  const candidates = [...(await loadCandidates()), ...mergeCandidates(subs)]
  return toPayload(candidates, requests, parsedAt)
}
