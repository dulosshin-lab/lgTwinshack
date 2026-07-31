/* "이 사람은 그 날 안 됩니다" 를 지키는 자리.

   엔진은 이걸 모른다. cfg.pinned 만이 유일한 지렛대다 — 그래서 규칙을 엔진에 넣는 대신
   **편성 결과를 받아 금지 자리에 앉은 사람만 빈 자리로 옮긴 핀**을 만들고 다시 돌린다.
   sched.js 를 고치지 않고 A-4(지원자 불가)·A-5(팀 일자 불가)를 둘 다 처리하는 방법이다.

   핀을 박으면 다른 사람이 밀려 또 금지 자리로 갈 수 있으므로 몇 번 반복한다.
   그래도 안 되면 stuck 으로 돌려준다 — 조용히 포기하면 그 사람이 못 오는 날 면접을 보게 된다. */
import type { Placed, Result } from '@/core/schedule'
import type { Coord, Pin } from './pins'

export interface Ban {
  /** 지원자 한 명 — A-4 "그날 안 됩니다" */
  id?: number
  /** 팀 전체 — A-5 워크샵·출장 */
  team?: string
  day: number
  /** 없으면 그 날 전체 */
  slot?: number
  reason: string
  at: string
}

export function hits(p: Placed, b: Ban): boolean {
  if (p.day !== b.day) return false
  if (b.slot !== undefined && p.slot !== b.slot) return false
  if (b.id !== undefined) return p.app.id === b.id
  if (b.team !== undefined) return p.teams.includes(b.team)
  return false
}

export function banLabel(b: Ban): string {
  const who = b.id !== undefined ? `#${b.id}` : (b.team ?? '')
  const when = b.slot === undefined ? `${b.day + 1}일차 전체` : `${b.day + 1}일차 ${b.slot + 1}세션`
  return `${who} · ${when}`
}

/**
 * 이 사람을 옮길 수 있는 빈 자리.
 *
 * 이동 후 검증에 맡기지 않고 **② 하드 제약(팀·면접관 시간대 중복)을 미리 걸러서** 낸다.
 * A-4 의 "옮길 수 있는 자리 목록" 이 이 함수다 — 목록에 뜬 자리는 눌러도 위반이 안 난다.
 *
 * ① 학력 분리는 그 세션에 다른 학력이 이미 있으면 피하는 것으로 근사한다.
 * 학력 블록의 구간 계산까지는 하지 않는다 — 엔진의 몫이다.
 *
 * @param extraDays 마지막 날 뒤로 며칠까지 예비일로 볼 것인가.
 *   기존 날짜가 팀 중복(②)으로 꽉 차 있으면 옮길 곳이 정말로 없다 —
 *   그때는 하루 늘리는 것이 답이고, 핀을 그 날에 박으면 엔진이 날짜를 늘려 준다.
 */
export function feasibleSlots(
  result: Result,
  mover: Placed,
  bans: readonly Ban[] = [],
  extraDays = 0,
): Coord[] {
  const R = Math.max(1, result.cfg.rooms)
  const teamBusy = new Set<string>()
  const ivBusy = new Set<string>()
  const eduAt = new Map<string, Set<string>>()
  for (const p of result.placed) {
    if (p.app.id === mover.app.id) continue
    for (const t of p.teams) teamBusy.add(`${p.day}|${p.slot}|${t}`)
    for (const iv of p.interviewers) ivBusy.add(`${p.day}|${p.slot}|${iv}`)
    const k = `${p.day}|${p.slot}`
    ;(eduAt.get(k) ?? eduAt.set(k, new Set()).get(k)!).add(p.edu)
  }

  const out: Coord[] = []
  for (let day = 0; day < result.dates.length + extraDays; day++) {
    for (let slot = 0; slot < result.cfg.sessions; slot++) {
      const edus = eduAt.get(`${day}|${slot}`)
      if (edus && (edus.size > 1 || !edus.has(mover.edu))) continue
      if (mover.teams.some(t => teamBusy.has(`${day}|${slot}|${t}`))) continue
      if (mover.interviewers.some(iv => ivBusy.has(`${day}|${slot}|${iv}`))) continue
      if (bans.some(b => hits({ ...mover, day, slot }, b))) continue
      for (let room = 0; room < R; room++) {
        if (result.grid[`${day}|${slot}|${room}`]) continue
        out.push({ day, slot, room })
      }
    }
  }
  return out
}

export interface BanResult {
  result: Result | null
  pins: Pin[]
  /** 옮길 자리를 못 찾은 사람 — 날짜를 늘리거나 불가를 풀어야 한다 */
  stuck: Placed[]
}

export interface BanOptions {
  rounds?: number
  /**
   * 옮기면 안 되는 사람 — 확정 통보분이다.
   * base 전체를 그대로 쓰지 않는 이유는, '자리를 비워둔다' 정책이 확정과 무관한 사람까지
   * 핀으로 눌러 두기 때문이다. 그들은 불가를 피하려고 옮겨도 된다.
   */
  immovable?: ReadonlySet<number>
}

/**
 * 금지 자리를 피할 때까지 핀을 더해 가며 다시 편성한다.
 *
 * @param run  편성 한 번. rooms='auto' 인지 아닌지는 호출자가 안다 — core 가 그 판단을 복제하지 않는다
 * @param base 시작 핀 (확정 통보분 등)
 */
export function resolveBans(
  run: (pins: Pin[]) => Result | null,
  bans: readonly Ban[],
  base: readonly Pin[],
  { rounds = 3, immovable }: BanOptions = {},
): BanResult {
  let pins = [...base]
  let result = run(pins)
  if (!bans.length || !result) return { result, pins, stuck: [] }

  const locked = immovable ?? new Set(base.map(p => p.id))
  let stuck: Placed[] = []

  for (let round = 0; round < rounds; round++) {
    const bad = result.placed.filter(p => bans.some(b => hits(p, b)))
    if (!bad.length) return { result, pins, stuck: [] }

    stuck = []
    let changed = false
    for (const p of bad) {
      /* 확정 통보분은 못 옮긴다 — 옮기려면 간사가 먼저 그 사람의 확정을 풀어야 한다 */
      if (locked.has(p.app.id)) { stuck.push(p); continue }
      const spot = feasibleSlots(result, p, bans, 1).find(
        c => !pins.some(q => q.day === c.day && q.slot === c.slot && q.room === c.room),
      )
      if (!spot) { stuck.push(p); continue }
      pins = [...pins.filter(q => q.id !== p.app.id), { id: p.app.id, ...spot }]
      changed = true
    }
    if (!changed) break
    const next = run(pins)
    if (!next) break
    result = next
  }

  const left = result.placed.filter(p => bans.some(b => hits(p, b)))
  return { result, pins, stuck: left.length ? left : stuck }
}
