/* ④ collect — 팀의 면접 신청을 모아 편성 입력으로 바꾼다.

   신청 화면 자체(검색·필터·신청 폼)는 ① 신청 포털(#/portal, components/views/PortalView)이 맡는다.
   이 폴더가 맡는 것은 **모으는 쪽** 이다:

     여러 팀의 제출 → 병합 → 편성 엔진이 먹는 Payload

   서버가 없으므로 팀별 PC 가 다르면 각 팀이 .json 을 내보내고 HR 이 끌어다 놓아 합친다.
   같은 PC 라면 신청이 같은 브라우저 저장소에 있으니 병합 없이 바로 읽힌다. */
import type { Applicant, Payload } from '@/core/schedule'

/** 포털이 저장하는 신청 한 건 */
export interface Request {
  candidateId: string
  candidateName?: string
  teamId: string
  teamName: string
  interviewers: string[]
  requestedAt?: string
}

/** 포털의 지원자 한 명 (data/candidates.json) */
export interface Candidate {
  id: string
  name: string
  educationLevel: string
  major?: string
  appliedRole?: string
  school?: string
  awards?: string[]
  attributes?: Record<string, unknown>
}

/** 포털이 내보내는 파일 (scheduler-input.json) */
export interface Submission {
  schemaVersion: string
  exportedAt?: string
  meta?: Record<string, unknown>
  requests?: Request[]
  candidates?: Candidate[]
}

const EDU_ORDER = ['학사', '석사', '박사']
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export const requestKey = (r: Pick<Request, 'candidateId' | 'teamId'>) => `${r.candidateId}::${r.teamId}`

/** 포털이 예전부터 내보내던 형식 (buildSchedulerExport) — 지원자별로 묶인 모양 */
interface LegacyApp {
  id: string
  name: string
  edu: string
  teams?: string[]
  iv?: { t: string; n: string }[]
  attrs?: Record<string, unknown>
}

/**
 * 제출 파일을 표준 모양으로 맞춘다.
 *
 * 포털은 `apps`(지원자별로 묶인 모양)를 내보내고, 병합에는 `requests`(신청 단위)가 편하다.
 * 둘 다 받아서 requests + candidates 로 편다 — 그래서 **포털 코드를 고치지 않아도 된다.**
 */
export function normalizeSubmission(raw: unknown): Submission {
  const s = (raw ?? {}) as Submission & { apps?: LegacyApp[] }
  if (s.requests?.length || !s.apps?.length)
    return { schemaVersion: s.schemaVersion ?? '1.0', exportedAt: s.exportedAt, requests: s.requests ?? [], candidates: s.candidates ?? [] }

  const requests: Request[] = []
  const candidates: Candidate[] = []
  for (const a of s.apps) {
    candidates.push({
      id: a.id,
      name: a.name,
      educationLevel: a.edu,
      major: a.attrs?.['최종학력_주전공'] as string | undefined,
      appliedRole: a.attrs?.['1지망_직무'] as string | undefined,
    })
    // iv 가 팀↔면접관 짝을 들고 있다 — 팀별로 갈라 신청 단위로 편다
    const byTeam = new Map<string, string[]>()
    for (const { t, n } of a.iv ?? []) byTeam.set(t, [...(byTeam.get(t) ?? []), n])
    for (const t of a.teams ?? [...byTeam.keys()])
      requests.push({ candidateId: a.id, candidateName: a.name, teamId: t, teamName: t, interviewers: byTeam.get(t) ?? [] })
  }
  return { schemaVersion: s.schemaVersion ?? '1.0', exportedAt: s.exportedAt, requests, candidates }
}

/**
 * 여러 팀의 제출을 하나로 합친다.
 * 같은 (지원자, 팀) 이 겹치면 **나중 것이 이긴다** — 팀이 수정본을 다시 보낸 경우다.
 * 순서는 인자 순서이므로, 호출자가 최신 파일을 뒤에 놓는다.
 */
export function mergeSubmissions(subs: Submission[]): Request[] {
  const by = new Map<string, Request>()
  for (const s of subs)
    for (const r of s.requests ?? []) {
      const interviewers = [...new Set((r.interviewers ?? []).map(n => n.trim()).filter(Boolean))]
      if (!interviewers.length) continue          // 면접관 없는 신청은 편성 대상이 아니다
      by.set(requestKey(r), { ...r, interviewers })
    }
  return [...by.values()]
}

/** 제출에 실린 지원자 명부를 합친다 (같은 id 는 나중 것이 이긴다) */
export function mergeCandidates(subs: Submission[]): Candidate[] {
  const by = new Map<string, Candidate>()
  for (const s of subs) for (const c of s.candidates ?? []) by.set(c.id, c)
  return [...by.values()]
}

/* 포털 지원자 번호는 'C-001' 같은 문자열이지만 편성 엔진과 화면은 숫자 id 를 전제한다.
   숫자만 뽑아 쓰고, 원본 문자열은 attrs 에 남겨 화면에서 되짚을 수 있게 한다. */
function numericId(raw: string, fallback: number): number {
  const digits = raw.replace(/\D/g, '')
  return digits ? Number(digits) : fallback
}

/**
 * 신청 목록 → 편성 엔진 입력.
 * 엑셀 경로(ingest → resolve)와 같은 모양의 Payload 를 낸다 — 그래서 화면이 둘을 구분하지 않는다.
 */
export function toPayload(candidates: Candidate[], requests: Request[], parsedAt = ''): Payload {
  const byId = new Map(candidates.map(c => [c.id, c]))

  // 지원자별로 신청을 모은다 — 한 명이 여러 팀에 걸릴 수 있다(합동면접)
  const grouped = new Map<string, Request[]>()
  for (const r of requests) {
    if (!byId.has(r.candidateId)) continue
    grouped.set(r.candidateId, [...(grouped.get(r.candidateId) ?? []), r])
  }

  const apps: Applicant[] = []
  const excluded: Payload['excluded'] = []
  let n = 0

  for (const r of requests)
    if (!byId.has(r.candidateId))
      excluded.push({ id: numericId(r.candidateId, ++n), name: null, reason: '지원자 명부 미존재', teams: [r.teamName] })

  const ids = [...grouped.keys()].sort(cmp)
  ids.forEach((cid, i) => {
    const c = byId.get(cid)!
    const rs = grouped.get(cid)!
    const edu = c.educationLevel
    if (!EDU_ORDER.includes(edu)) {
      excluded.push({
        id: numericId(cid, i + 1), name: c.name,
        reason: `학력 구분 불명(${edu})`, teams: [...new Set(rs.map(r => r.teamName))].sort(cmp),
      })
      return
    }
    apps.push({
      id: numericId(cid, i + 1),
      name: c.name,
      edu: edu as Applicant['edu'],
      teams: [...new Set(rs.map(r => r.teamName))].sort(cmp),
      interviewers: [...new Set(rs.flatMap(r => r.interviewers))].sort(cmp),
      iv: rs
        .flatMap(r => r.interviewers.map(nm => ({ t: r.teamName, n: nm })))
        .filter((x, j, a) => a.findIndex(y => y.t === x.t && y.n === x.n) === j)
        .sort((a, b) => cmp(a.t, b.t) || cmp(a.n, b.n)),
      attrs: {
        지원자번호: cid,                            // 원본 문자열 id
        한글성명: c.name,
        최종학력_주전공: c.major ?? null,
        '1지망_직무': c.appliedRole ?? null,
        최종학력_학교명: c.school ?? null,
      },
      dropped_teams: [],
    })
  })

  apps.sort((a, b) =>
    EDU_ORDER.indexOf(a.edu) - EDU_ORDER.indexOf(b.edu) || cmp(a.teams[0], b.teams[0]) || a.id - b.id)

  return {
    meta: {
      parsed_at: parsedAt,
      files: new Set(requests.map(r => r.teamId)).size,     // 여기서 '파일'은 신청한 팀 수다
      requests_total: requests.length,
      requests_matched: requests.filter(r => byId.has(r.candidateId)).length,
      applicants_total: grouped.size + excluded.filter(e => e.reason === '지원자 명부 미존재').length,
      warnings: [],
      failed_files: [],
    },
    apps,
    excluded,
  }
}
