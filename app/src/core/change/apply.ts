/* 대상 명단을 바꾸는 자리 — 취소(A-2)와 추가(A-3).

   엔진에 넘기는 것은 결국 `apps` 와 `cfg.pinned` 둘뿐이다.
   확정 고정이 pinned 를 정한다면, 여기는 apps 를 정한다. */
import type { Applicant, Edu, Payload } from '@/core/schedule'
import { applySwaps, type Swap } from './roster'

export const CANCEL_REASONS = ['본인 취소', '불합격', '중복 신청', '기타'] as const
export type CancelReason = (typeof CANCEL_REASONS)[number]

export interface Cancel {
  id: number
  name: string
  reason: CancelReason
  at: string
  /** 합동면접이었다면 이 팀들의 면접이 하나 줄어든다 */
  teams: string[]
}

/**
 * 뒤늦게 편입하는 사람.
 *
 * 실제 후보는 `payload.excluded` 의 **면접관 미매칭** 23명이다 — 팀이 면접관을 안 적어서
 * 대상에서 빠진 사람들이고, 요구서가 말하는 "누락자" 가 바로 이들이다.
 * 제외 명단은 학력을 싣지 않으므로(골든 대조를 깨지 않으려고 그대로 둔다)
 * 학력과 면접관은 간사가 지정한다 — 실무에서도 그 둘을 확인하고 넣는다.
 */
export interface Added {
  id: number
  name: string
  edu: Edu
  teams: string[]
  interviewers: string[]
  at: string
}

export interface ChangeSet {
  cancels: readonly Cancel[]
  adds: readonly Added[]
  swaps: readonly Swap[]
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const EDU_RANK: Record<Edu, number> = { 학사: 0, 석사: 1, 박사: 2 }

/** 편입 대상 후보 — 제외 사유가 '면접관 미매칭' 인 사람만 (마스터에 없는 사람은 넣을 근거가 없다) */
export function addableFrom(payload: Payload, taken: ReadonlySet<number>): Payload['excluded'] {
  return payload.excluded
    .filter(e => e.reason === '면접관 미매칭' && e.name !== null && !taken.has(e.id))
    .sort((a, b) => a.id - b.id)
}

function toApplicant(a: Added): Applicant {
  const teams = [...new Set(a.teams)].sort(cmp)
  const interviewers = [...new Set(a.interviewers)].sort(cmp)
  return {
    id: a.id,
    name: a.name,
    edu: a.edu,
    teams,
    /* 팀 하나에 면접관 하나로 짝을 짓는다 — 편입 화면이 팀마다 한 명씩 고르게 되어 있다 */
    interviewers,
    iv: teams.map((t, i) => ({ t, n: interviewers[Math.min(i, interviewers.length - 1)] })).filter(v => v.n),
  }
}

/**
 * 취소·추가·면접관 교체를 반영한 대상 명단.
 *
 * 정렬은 resolve 와 같게 맞춘다(학력 → 첫 팀 → 번호). 그리디 배치가 명단 순서를 그대로 쓰므로
 * 순서가 흔들리면 "바꾼 적 없는 사람" 까지 자리가 움직인다 — 그게 이 절이 없애려는 재작업이다.
 */
export function applyChanges(apps: readonly Applicant[], set: ChangeSet): Applicant[] {
  const gone = new Set(set.cancels.map(c => c.id))
  const kept = apps.filter(a => !gone.has(a.id))
  const here = new Set(kept.map(a => a.id))
  const added = set.adds.filter(a => !gone.has(a.id) && !here.has(a.id)).map(toApplicant)

  const merged = [...kept, ...added].sort(
    (a, b) => EDU_RANK[a.edu] - EDU_RANK[b.edu] || cmp(a.teams[0] ?? '', b.teams[0] ?? '') || a.id - b.id,
  )
  return applySwaps(merged, set.swaps)
}

/** 취소자 이름표 — diff 가 after 에서 못 찾는 이름을 여기서 받는다 */
export function cancelledNames(set: ChangeSet): Map<number, string> {
  return new Map(set.cancels.map(c => [c.id, c.name]))
}
