/* 팀별 면접관 풀과 교체.

   회신 엑셀은 "이 지원자는 이 사람이 본다" 만 알려준다. 그래서 면접관 한 명이 못 오게 됐을 때
   **같은 팀 다른 누구로 바꿀 수 있는지**를 회신만으로는 알 수 없다.

   여기서는 면접관 명부가 플랫폼에 등록돼 있다고 본다. 명부는 두 갈래로 만든다:

     data   — 회신 엑셀에 실제로 적혀 있던 사람 (지금도 면접에 들어가 있다)
     roster — 팀이 등록해 둔 예비 면접관 (아직 배정된 면접이 없다)

   예비 면접관은 팀 이름을 씨앗으로 **결정적으로** 만든다. 화면을 다시 열 때마다
   다른 사람이 나오면 시연도 인수인계도 안 된다. 실제 명부 연동이 붙으면
   rosterOf 의 이 부분만 갈아끼우면 된다 — 다른 어디에도 이 판단이 없다. */
import type { Applicant, Placed, Result } from '@/core/schedule'

/* 코드포인트 비교 — resolve 와 같은 정렬을 쓴다. 정렬이 어긋나면 배치가 통째로 달라진다 */
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export interface Member {
  name: string
  /** data = 회신 엑셀에 있던 사람 · roster = 팀이 등록한 예비 면접관 */
  source: 'data' | 'roster'
}

/** 팀 이름 → 면접관 목록 */
export type Roster = Map<string, Member[]>

const SURNAME = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황']
const GIVEN = [
  '서준', '도윤', '하준', '지호', '예준', '시우', '민준', '주원',
  '지후', '건우', '현우', '수아', '지아', '서연', '하윤', '채원',
]

/** 팀 이름을 32비트 정수로 — 같은 팀이면 언제나 같은 예비 면접관이 나온다 */
function seedOf(s: string): number {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0
  return h
}

/**
 * 팀별 면접관 풀을 만든다.
 *
 * @param reserve 팀마다 등록해 둘 예비 면접관 수. 0 이면 회신에 적힌 사람만 쓴다.
 *
 * 이름 충돌은 피한다 — 엔진의 ② 면접관 중복 검사는 **이름 문자열**로 돌기 때문에
 * 다른 팀에 같은 이름이 있으면 없던 충돌이 생긴다.
 */
export function rosterOf(apps: readonly Applicant[], reserve = 2): Roster {
  const byTeam = new Map<string, Map<string, Member>>()
  const seen = new Set<string>()

  const put = (team: string, m: Member) => {
    const t = byTeam.get(team) ?? new Map<string, Member>()
    if (!t.has(m.name)) t.set(m.name, m)
    byTeam.set(team, t)
    seen.add(m.name)
  }

  for (const a of apps) {
    for (const t of a.teams) if (!byTeam.has(t)) byTeam.set(t, new Map())
    const pairs = a.iv?.length ? a.iv : a.teams.flatMap(t => a.interviewers.map(n => ({ t, n })))
    for (const { t, n } of pairs) put(t, { name: n, source: 'data' })
  }

  for (const team of [...byTeam.keys()].sort(cmp)) {
    let h = seedOf(team)
    for (let i = 0; i < reserve; i++) {
      /* 충돌하면 씨앗을 굴려 다시 뽑는다. 후보가 16×16 이라 몇 번이면 빈자리를 찾는다 */
      let name = ''
      for (let tries = 0; tries < 64; tries++) {
        h = (Math.imul(h, 1103515245) + 12345) >>> 0
        const cand = SURNAME[h % SURNAME.length] + GIVEN[(h >>> 8) % GIVEN.length]
        if (!seen.has(cand)) { name = cand; break }
      }
      if (name) put(team, { name, source: 'roster' })
    }
  }

  const out: Roster = new Map()
  for (const team of [...byTeam.keys()].sort(cmp)) {
    out.set(team, [...byTeam.get(team)!.values()].sort((a, b) => cmp(a.name, b.name)))
  }
  return out
}

// ---------- 면접관 불가 ----------

export interface IvBlock {
  interviewer: string
  team: string
  /** null = 전 일자 불가 (퇴사·장기 출장) */
  day: number | null
  reason: string
  at: string
}

/** 한 팀이 특정 일자에 통째로 못 들어오는 경우 (워크샵·출장) */
export interface TeamBlock {
  team: string
  day: number
  reason: string
  at: string
}

/** 이 면접에서 그 면접관이 그 팀 몫으로 들어가 있는가 */
function servesAs(p: Placed, team: string, name: string): boolean {
  if (p.app.iv?.length) return p.app.iv.some(v => v.t === team && v.n === name)
  return p.teams.includes(team) && p.interviewers.includes(name)
}

/** 불가 등록에 걸리는 면접 */
export function affected(result: Result, block: IvBlock): Placed[] {
  return result.placed
    .filter(p => (block.day === null || p.day === block.day) && servesAs(p, block.team, block.interviewer))
    .sort((a, b) => a.day - b.day || a.slot - b.slot || a.room - b.room)
}

// ---------- 교체 ----------

export interface Swap {
  team: string
  from: string
  to: string
  /** 이 지원자들의 면접만 바꾼다 — 전 일자를 통째로 바꾸지 않으려는 것이다 */
  ids: number[]
  reason: string
  at: string
}

export interface SwapPlan {
  swaps: Swap[]
  /** 대체할 사람이 없어 시간을 옮겨야 하는 면접 */
  stuck: Placed[]
}

/** `day|slot|면접관` — ② 제약이 보는 것과 같은 키다 */
function busyKeys(result: Result): Set<string> {
  const out = new Set<string>()
  for (const p of result.placed) for (const iv of p.interviewers) out.add(`${p.day}|${p.slot}|${iv}`)
  return out
}

/**
 * 불가 등록 하나를 "같은 팀 다른 면접관" 으로 푸는 계획을 세운다.
 *
 * 지원자의 시간·조는 건드리지 않는다 — 사람만 바뀌면 **지원자에게는 재통보가 불필요**하고,
 * 그것이 이 경로를 따로 만든 이유다.
 *
 * @param blocked 이미 불가로 걸린 사람들 — 대체자로 고르면 안 된다
 */
export function planSwaps(
  result: Result,
  roster: Roster,
  block: IvBlock,
  blocked: ReadonlySet<string> = new Set(),
): SwapPlan {
  const pool = (roster.get(block.team) ?? []).map(m => m.name)
  const busy = busyKeys(result)
  const byTo = new Map<string, number[]>()
  const stuck: Placed[] = []

  for (const p of affected(result, block)) {
    const pick = pool.find(
      n =>
        n !== block.interviewer &&
        !blocked.has(n) &&
        !p.interviewers.includes(n) &&
        !busy.has(`${p.day}|${p.slot}|${n}`),
    )
    if (!pick) { stuck.push(p); continue }
    /* 고른 사람은 그 시간대에 바쁜 것으로 친다 — 같은 세션 두 면접에 같은 사람을 넣으면 ② 위반이다 */
    busy.add(`${p.day}|${p.slot}|${pick}`)
    busy.delete(`${p.day}|${p.slot}|${block.interviewer}`)
    byTo.set(pick, [...(byTo.get(pick) ?? []), p.app.id])
  }

  const swaps = [...byTo.entries()]
    .sort((a, b) => cmp(a[0], b[0]))
    .map(([to, ids]) => ({
      team: block.team, from: block.interviewer, to, ids: ids.slice(),
      reason: block.reason, at: block.at,
    }))
  return { swaps, stuck }
}

/** 교체를 대상 명단에 반영한다. 좌표는 건드리지 않는다 — 여기는 사람만 바꾸는 자리다 */
export function applySwaps(apps: readonly Applicant[], swaps: readonly Swap[]): Applicant[] {
  if (!swaps.length) return apps as Applicant[]
  const byId = new Map<number, Swap[]>()
  for (const s of swaps) for (const id of s.ids) byId.set(id, [...(byId.get(id) ?? []), s])

  return apps.map(a => {
    const mine = byId.get(a.id)
    if (!mine) return a
    let iv = (a.iv?.length ? a.iv : a.teams.flatMap(t => a.interviewers.map(n => ({ t, n })))).map(v => ({ ...v }))
    for (const s of mine) {
      if (!a.teams.includes(s.team)) continue
      iv = iv.map(v => (v.t === s.team && v.n === s.from ? { t: v.t, n: s.to } : v))
    }
    iv = iv
      .filter((x, i, arr) => arr.findIndex(y => y.t === x.t && y.n === x.n) === i)
      .sort((x, y) => cmp(x.t, y.t) || cmp(x.n, y.n))
    return { ...a, iv, interviewers: [...new Set(iv.map(v => v.n))].sort(cmp) }
  })
}
